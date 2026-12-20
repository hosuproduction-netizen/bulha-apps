-- 렌더 알리미 카톡(나에게 보내기) 연결.
-- 처음 한 번 카카오 로그인으로 받은 열쇠(토큰)를 이 컴퓨터의 RenderNotifier/kakao-token.lua 에만 저장한다.
-- 로그인 후 카카오가 돌려보내는 주소는 이 컴퓨터(localhost)라서 연결 코드가 밖으로 나가지 않는다.
-- 받는 권한은 talk_message(카카오톡 메시지 전송) 하나뿐이고, 내 카톡으로만 보낼 수 있다.

return function(core)
  local K = {}

  K.REST_KEY = "dfbbc96cb8d59aaaa2c476d928219a3f"
  K.CLIENT_SECRET = "3ReijLqd5IE24R5rsRDhkkwIqgGQPaeY" -- 카카오 앱의 클라이언트 시크릿 (설치형 도구라 숨길 수 없는 값)
  K.PORT = 47821
  K.REDIRECT = "http://localhost:47821/kakao"
  -- 메시지 버튼: 블하티비 채널 구독 (카카오 앱의 제품 링크 관리에 youtube.com 이 등록돼 있어야 한다)
  K.LINK = "https://www.youtube.com/@blehaTV?sub_confirmation=1"
  K.BUTTON = "블하티비 구독하기"

  local quote, run, writeFile = core.quote, core.run, core.writeFile
  local curl = core.isWin and "curl.exe" or "/usr/bin/curl"
  local tokenFile = core.path("kakao-token.lua")

  local function readFile(path)
    local f = io.open(path, "rb")
    if not f then return nil end
    local text = f:read("*a")
    f:close()
    return text
  end

  local function temp(name)
    return core.path(string.format("tmp-%d-%d-%s", os.time(), math.random(100000, 999999), name))
  end

  local function sleep(seconds)
    if bmd and bmd.wait then bmd.wait(seconds)
    elseif core.isWin then os.execute("ping -n 2 127.0.0.1 >NUL")
    else os.execute("sleep " .. seconds) end
  end

  --- JSON 응답에서 값 하나를 꺼낸다 (문자열 또는 정수만).
  local function field(json, name)
    if type(json) ~= "string" then return nil end
    local s = json:match('"' .. name .. '"%s*:%s*"([^"]*)"')
    if s then return s end
    local n = json:match('"' .. name .. '"%s*:%s*(%-?%d+)')
    return n and tonumber(n) or nil
  end
  K.field = field

  local function urlencode(s)
    return (tostring(s):gsub("[^%w%-_%.~]", function(c) return string.format("%%%02X", c:byte()) end))
  end

  --- curl 로 POST 하고 응답 본문을 돌려준다. form: { {이름, 값}, ... } (값은 URL 인코딩된다)
  local function post(url, form, bearer)
    local out = temp("out.json")
    local parts = { curl, "-sS", "-m", "20", "-o", quote(out), "-X", "POST",
      "-H", quote("Content-Type: application/x-www-form-urlencoded;charset=utf-8") }
    if bearer then parts[#parts + 1] = "-H"; parts[#parts + 1] = quote("Authorization: Bearer " .. bearer) end
    local files = {}
    for _, pair in ipairs(form or {}) do
      local file = temp("field.txt")
      writeFile(file, pair[2])
      files[#files + 1] = file
      parts[#parts + 1] = "--data-urlencode"
      parts[#parts + 1] = quote(pair[1] .. "@" .. file)
    end
    parts[#parts + 1] = quote(url)
    run(table.concat(parts, " "))
    local body = readFile(out) or ""
    os.remove(out)
    for _, file in ipairs(files) do os.remove(file) end
    return body
  end

  -- ── 열쇠(토큰) 저장 ─────────────────────────────────

  function K.load()
    local text = readFile(tokenFile)
    if not text then return nil end
    local chunk = (loadstring or load)(text)
    if not chunk then return nil end
    if setfenv then setfenv(chunk, {}) end
    local ok, t = pcall(chunk)
    if ok and type(t) == "table" and type(t.access_token) == "string" then return t end
    return nil
  end

  local function save(t)
    writeFile(tokenFile, "return " .. core.serialize(t) .. "\n")
    if not core.isWin then run("/bin/chmod 600 " .. quote(tokenFile)) end
  end

  function K.connected() return K.load() ~= nil end

  local function fromResponse(body, old)
    local access = field(body, "access_token")
    if not access then return nil end
    local t = old or {}
    t.access_token = access
    t.expires_at = os.time() + (field(body, "expires_in") or 21599)
    local refresh = field(body, "refresh_token")
    if refresh then
      t.refresh_token = refresh
      t.refresh_expires_at = os.time() + (field(body, "refresh_token_expires_in") or 5183999)
    end
    return t
  end

  local function withSecret(form)
    if K.CLIENT_SECRET ~= "" then form[#form + 1] = { "client_secret", K.CLIENT_SECRET } end
    return form
  end

  --- 만료가 가까우면 열쇠를 새로 받는다. 실패하면 nil 과 이유.
  local function fresh()
    local t = K.load()
    if not t then return nil, "not_connected" end
    if os.time() < (t.expires_at or 0) - 300 then return t end
    if not t.refresh_token then return nil, "expired" end
    local body = post("https://kauth.kakao.com/oauth/token", withSecret({
      { "grant_type", "refresh_token" }, { "client_id", K.REST_KEY }, { "refresh_token", t.refresh_token },
    }))
    local updated = fromResponse(body, t)
    if not updated then
      core.log("카톡 열쇠 갱신 실패: " .. body:sub(1, 200))
      if field(body, "error") == "invalid_grant" then os.remove(tokenFile) return nil, "expired" end
      return nil, "network"
    end
    save(updated)
    return updated
  end

  -- ── 보내기 ──────────────────────────────────────────

  --- 글자 수(UTF-8 기준)를 넘으면 자른다. 카톡 텍스트 템플릿은 200자까지.
  local function clip(text, limit)
    local count, keep = 0, #text
    for pos in text:gmatch("()[^\128-\191]") do
      count = count + 1
      if count == limit then keep = pos - 1 end -- 앞의 limit-1 글자 끝
      if count > limit then return text:sub(1, keep) .. "…" end
    end
    return text
  end
  K.clip = clip

  --- 내 카톡으로 보낸다. 성공하면 true, 실패하면 false 와 이유("not_connected" | "expired" | "quota" | "network" | 카카오 오류).
  function K.send(text)
    local t, why = fresh()
    if not t then return false, why end
    local template = '{"object_type":"text","text":' .. core.jsonString(clip(text, 200))
      .. ',"link":{"web_url":' .. core.jsonString(K.LINK) .. ',"mobile_web_url":' .. core.jsonString(K.LINK) .. '}'
      .. ',"button_title":' .. core.jsonString(K.BUTTON) .. '}'
    local body = post("https://kapi.kakao.com/v2/api/talk/memo/default/send", { { "template_object", template } }, t.access_token)
    if field(body, "result_code") == 0 then return true end
    local code = field(body, "code")
    core.log("카톡 보내기 실패: " .. body:sub(1, 200))
    if code == -401 then os.remove(tokenFile) return false, "expired" end
    if code == -402 then return false, "no_consent" end
    if code == -10 or code == -9798 then return false, "quota" end
    return false, tostring(code or "network")
  end

  -- ── 처음 연결 ───────────────────────────────────────

  local DONE_PAGE = [[<!doctype html><html lang="ko"><meta charset="utf-8"><title>렌더 알리미</title>
<body style="font-family:-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;background:#17181b;color:#eee;display:grid;place-items:center;height:90vh">
<div style="text-align:center"><h2>카톡 연결을 받았습니다</h2><p>이 창은 닫고 다빈치로 돌아가면 됩니다.</p></div></body></html>]]

  --- 이 컴퓨터(localhost)에서 카카오가 돌려보내는 요청 한 번을 기다린다. 요청 첫 줄이 담길 파일과 멈추는 함수를 돌려준다.
  local function listen()
    local req, resp = temp("request.txt"), temp("response.http")
    writeFile(resp, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: " .. #DONE_PAGE
      .. "\r\nConnection: close\r\n\r\n" .. DONE_PAGE)
    if core.isWin then
      local ps = temp("listen.ps1")
      local function lit(s) return "'" .. s:gsub("'", "''") .. "'" end
      writeFile(ps, "\239\187\191" .. table.concat({
        "$l = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, " .. K.PORT .. ")",
        "$l.Start()",
        "$t = $l.AcceptTcpClientAsync()",
        "if (-not $t.Wait(180000)) { $l.Stop(); exit }",
        "$c = $t.Result; $s = $c.GetStream()",
        "$r = New-Object System.IO.StreamReader($s)",
        "[System.IO.File]::WriteAllText(" .. lit(req) .. ", $r.ReadLine())",
        "$b = [System.IO.File]::ReadAllBytes(" .. lit(resp) .. ")",
        "$s.Write($b, 0, $b.Length); $s.Flush(); Start-Sleep -Milliseconds 300",
        "$c.Close(); $l.Stop()",
      }, "\r\n"))
      run('start "" /b powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ' .. quote(ps))
      return req, function() os.remove(ps) os.remove(resp) os.remove(req) end
    end
    local pid = temp("pid")
    run("/bin/sh -c " .. quote(string.format("/usr/bin/nc -l 127.0.0.1 %d < %s > %s 2>/dev/null & echo $! > %s",
      K.PORT, quote(resp), quote(req), quote(pid))))
    return req, function()
      local p = (readFile(pid) or ""):match("%d+")
      if p then run("/bin/kill " .. p .. " 2>/dev/null") end
      os.remove(pid) os.remove(resp) os.remove(req)
    end
  end

  local function openBrowser(url)
    if core.isWin then return run('start "" ' .. quote(url)) end
    return run("/usr/bin/open " .. quote(url))
  end

  --- 브라우저로 카카오 로그인을 열고, 돌아온 코드로 열쇠를 받아 저장한다. 성공하면 true, 실패하면 false 와 안내 문구.
  function K.connect(onWaiting)
    math.randomseed(os.time())
    local state = string.format("%08x%08x", math.random(0, 0x7fffffff), math.random(0, 0x7fffffff))
    local reqFile, stop = listen()
    local url = "https://kauth.kakao.com/oauth/authorize?response_type=code&client_id=" .. K.REST_KEY
      .. "&redirect_uri=" .. urlencode(K.REDIRECT) .. "&scope=talk_message&state=" .. state
    openBrowser(url)
    if onWaiting then onWaiting() end

    local line
    for _ = 1, 360 do -- 0.5초마다, 3분
      local text = readFile(reqFile)
      if text and text:match("GET /kakao") then line = text:match("[^\r\n]+") break end
      sleep(0.5)
    end
    stop()
    if not line then return false, "3분 안에 로그인을 마치지 않아 연결을 멈췄습니다. 다시 눌러 주십시오." end

    local query = line:match("GET /kakao%?(%S*)") or ""
    local params = {}
    for k, v in query:gmatch("([^&=]+)=([^&]*)") do params[k] = v end
    if params.state ~= state then return false, "연결 요청이 맞지 않습니다. 다시 눌러 주십시오." end
    if params.error then
      if params.error == "access_denied" then return false, "카카오 동의를 취소했습니다." end
      return false, "카카오 로그인 오류: " .. params.error
    end
    if not params.code then return false, "카카오가 연결 코드를 보내지 않았습니다." end

    local body = post("https://kauth.kakao.com/oauth/token", withSecret({
      { "grant_type", "authorization_code" }, { "client_id", K.REST_KEY },
      { "redirect_uri", K.REDIRECT }, { "code", params.code },
    }))
    local t = fromResponse(body)
    if not t then
      core.log("카톡 연결 실패: " .. body:sub(1, 300))
      if (field(body, "error_code") or "") == "KOE010" then
        return false, "카카오 앱의 클라이언트 시크릿이 켜져 있습니다. 개발자에게 알려 주십시오."
      end
      return false, "카카오에서 열쇠를 받지 못했습니다. (" .. tostring(field(body, "error_description") or field(body, "error") or "응답 없음") .. ")"
    end
    -- 동의 화면에서 ‘카카오톡 메시지 전송’을 체크하지 않으면 열쇠는 나와도 카톡을 보낼 수 없다.
    -- 연결을 되돌려 두면 다음에 누를 때 동의 화면이 다시 나온다.
    local scope = field(body, "scope")
    if scope and not scope:find("talk_message", 1, true) then
      post("https://kapi.kakao.com/v1/user/unlink", {}, t.access_token)
      os.remove(tokenFile)
      return false, "‘카카오톡 메시지 전송’에 동의해야 카톡으로 알림을 받을 수 있습니다. 다시 눌러서 동의 화면에서 체크해 주십시오."
    end
    save(t)
    return true
  end

  --- 연결을 끊는다: 카카오에 연결 해제를 알리고 이 컴퓨터의 열쇠를 지운다.
  function K.disconnect()
    local t = K.load()
    if t then post("https://kapi.kakao.com/v1/user/unlink", {}, t.access_token) end
    os.remove(tokenFile)
  end

  return K
end
