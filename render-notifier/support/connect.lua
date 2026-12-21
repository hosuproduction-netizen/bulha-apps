-- 렌더 알리미 연결하기 (카톡·슬랙·디스코드 공통).
-- 브라우저에서 로그인하면 서비스가 이 컴퓨터(localhost)로 돌려보내고, 여기서 잠깐 받을 준비를 한다.
-- 슬랙은 돌아오는 주소가 https 여야 해서 bulha-apps 의 중계 페이지(connect/index.html)를 거쳐 이 컴퓨터로 온다.
-- 받은 코드는 이 컴퓨터에서만 교환하고, 결과(웹훅 주소)는 설정 파일에만 저장한다.

return function(core)
  local C = {}

  C.PORT = 47821        -- 서비스가 돌려보내는 곳: http://localhost:47821/<서비스>
  C.RESULT_PORT = 47822 -- 연결 결과를 브라우저 화면에 알려 주는 곳
  C.ICON = "https://hosuproduction-netizen.github.io/bulha-apps/render-notifier/connect/icon.png"

  -- 슬랙 앱 (Render Notifier). 설치형 도구라 시크릿을 숨길 수 없는 값.
  C.SLACK_CLIENT_ID = "12959670940419.12967850943633"
  C.SLACK_CLIENT_SECRET = "c1877ef08ac3785e24dba28fa0af1190"
  C.SLACK_REDIRECT = "https://hosuproduction-netizen.github.io/bulha-apps/render-notifier/connect/"

  -- 디스코드 앱. 돌아오는 주소는 이 컴퓨터로 바로.
  C.DISCORD_CLIENT_ID = "1584430593939087475"
  C.DISCORD_CLIENT_SECRET = "tQ-11Z45Dfxjrth4rpjtgo8XI62wJ4_E" -- 설치형 도구라 숨길 수 없는 값
  C.DISCORD_REDIRECT = "http://localhost:47821/discord"

  local quote, run, writeFile = core.quote, core.run, core.writeFile
  local curl = core.isWin and "curl.exe" or "/usr/bin/curl"

  local function readFile(path)
    local f = io.open(path, "rb")
    if not f then return nil end
    local text = f:read("*a")
    f:close()
    return text
  end
  C.readFile = readFile

  local function temp(name)
    return core.path(string.format("tmp-%d-%d-%s", os.time(), math.random(100000, 999999), name))
  end
  C.temp = temp

  local function sleep(seconds)
    if bmd and bmd.wait then bmd.wait(seconds)
    elseif core.isWin then os.execute("ping -n 2 127.0.0.1 >NUL")
    else os.execute("sleep " .. seconds) end
  end
  C.sleep = sleep

  --- JSON 응답에서 값 하나를 꺼낸다 (문자열 또는 정수만). 문자열의 \/ 는 / 로 되돌린다.
  local function field(json, name)
    if type(json) ~= "string" then return nil end
    local s = json:match('"' .. name .. '"%s*:%s*"([^"]*)"')
    if s then return (s:gsub("\\/", "/")) end
    local n = json:match('"' .. name .. '"%s*:%s*(%-?%d+)')
    return n and tonumber(n) or nil
  end
  C.field = field

  local function urlencode(s)
    return (tostring(s):gsub("[^%w%-_%.~]", function(c) return string.format("%%%02X", c:byte()) end))
  end
  C.urlencode = urlencode

  --- JSON 문자열의 \uXXXX 와 \/ 를 글자로 되돌린다 (한글 채널 이름).
  local function unescape(s)
    s = s:gsub("\\u(%x%x%x%x)", function(h)
      local n = tonumber(h, 16)
      if n < 0x80 then return string.char(n) end
      if n < 0x800 then return string.char(0xC0 + math.floor(n / 64), 0x80 + n % 64) end
      return string.char(0xE0 + math.floor(n / 4096), 0x80 + math.floor(n / 64) % 64, 0x80 + n % 64)
    end)
    return (s:gsub("\\/", "/"))
  end
  C.unescape = unescape

  local function urldecode(s)
    return (tostring(s):gsub("%+", " "):gsub("%%(%x%x)", function(h) return string.char(tonumber(h, 16)) end))
  end

  --- curl 로 폼을 POST 하고 응답 본문을 돌려준다. form: { {이름, 값}, ... } (값은 파일로 넘겨 인코딩한다)
  function C.post(url, form, bearer)
    local out = temp("out.json")
    local parts = { curl, "-sS", "-m", "20", "-o", quote(out), "-X", "POST",
      "-H", quote("Content-Type: application/x-www-form-urlencoded;charset=utf-8") }
    if bearer then parts[#parts + 1] = "-H"; parts[#parts + 1] = quote("Authorization: Bearer " .. bearer) end
    local files = {}
    for _, pair in ipairs(form or {}) do
      local f = temp("form-" .. #files)
      writeFile(f, pair[2])
      files[#files + 1] = f
      parts[#parts + 1] = "--data-urlencode"
      parts[#parts + 1] = quote(pair[1] .. "@" .. f)
    end
    parts[#parts + 1] = quote(url)
    run(table.concat(parts, " "))
    for _, f in ipairs(files) do os.remove(f) end
    local body = readFile(out) or ""
    os.remove(out)
    return body
  end

  -- ── 브라우저에 보이는 화면 ─────────────────────────────

  local function html(s)
    return (tostring(s):gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;"):gsub('"', "&quot;"))
  end

  --- 로그인 뒤 이 컴퓨터로 돌아왔을 때의 화면. 결과는 잠시 뒤 RESULT_PORT 에서 받아 바꿔 보여 준다.
  function C.page(service)
    service = html(service)
    return [[<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer"><title>렌더 알리미 연결</title><link rel="icon" href="data:,">
<style>
:root{color-scheme:light dark;--bg:#f2f4f6;--card:#fff;--text:#191f28;--sub:#6b7684;--line:#e5e8eb;--blue:#3182f6;--red:#f04452;--green:#00b06b}
@media (prefers-color-scheme:dark){:root{--bg:#17171c;--card:#202027;--text:#f2f4f6;--sub:#9ea6b1;--line:#2c2c35}}
*{box-sizing:border-box;margin:0}
body{word-break:keep-all;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--text);font:16px/1.6 "Pretendard",-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;padding:24px}
.card{width:100%;max-width:400px;background:var(--card);border-radius:24px;padding:40px 32px 32px;text-align:center;box-shadow:0 8px 32px rgba(0,0,0,.06)}
.mark{display:inline-block;position:relative}.icon{width:72px;height:72px;border-radius:18px;background:#202124}
.badge,.spinner{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;margin:-22px auto 0 46px;position:relative}
.badge{color:#fff;font-weight:700;font-size:16px;border:3px solid var(--card)}.ok{background:var(--green)}.no{background:var(--red)}
.spinner{background:var(--card)}.spinner::after{content:"";width:18px;height:18px;border-radius:50%;border:3px solid var(--line);border-top-color:var(--blue);animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
h1{font-size:22px;font-weight:700;margin-top:20px;letter-spacing:-.02em}p{color:var(--sub);margin-top:8px;font-size:15px}
.channel{display:inline-flex;margin-top:20px;padding:8px 14px;border-radius:12px;background:var(--bg);font-size:15px;font-weight:600}
.hint{margin-top:16px;font-size:13px;white-space:pre-line}footer{margin-top:28px;padding-top:20px;border-top:1px solid var(--line);font-size:13px;color:var(--sub)}footer a{color:var(--sub)}
[hidden]{display:none!important}
</style></head><body><main class="card">
<span class="mark"><img class="icon" src="]] .. C.ICON .. [[" alt="" onerror="this.style.visibility='hidden'"><span id="state" class="spinner"></span></span>
<h1 id="title">연결을 마무리하는 중입니다</h1>
<p id="text">]] .. service .. [[ 연결 정보를 저장하고 있습니다.</p>
<div id="channel" class="channel" hidden></div>
<p id="hint" class="hint" hidden></p>
<footer>렌더 알리미 · 다빈치 리졸브 렌더 알림 · <a href="https://www.youtube.com/@blehaTV">블하티비</a></footer>
</main><script>
const service = "]] .. service .. [[";
const $ = id => document.getElementById(id);
function show(ok, title, text, channel, hint) {
  $("state").className = "badge " + (ok ? "ok" : "no"); $("state").textContent = ok ? "✓" : "!";
  $("title").textContent = title; $("text").textContent = text;
  if (channel) { $("channel").textContent = channel; $("channel").hidden = false; }
  if (hint) { $("hint").textContent = hint; $("hint").hidden = false; }
}
const query = new URLSearchParams(location.search);
history.replaceState(null, "", location.pathname);
if (query.get("error")) {
  show(false, "연결되지 않았습니다", service + "에서 허용하지 않았거나 연결이 취소되었습니다.", "", "렌더 알리미 설정에서 다시 연결할 수 있습니다.");
} else {
  let tries = 0;
  const ask = () => fetch("http://localhost:]] .. C.RESULT_PORT .. [[/result?" + Date.now()).then(r => r.json()).then(r => {
    if (r.ok) show(true, service + "에 연결되었습니다", "렌더가 끝나면 " + (r.channel ? "이 채널로" : "여기로") + " 알려 드립니다.", r.channel || "", "이 창은 닫아도 됩니다.\n다빈치에서 시험 알림 보내기로 확인할 수 있습니다.");
    else show(false, "연결되지 않았습니다", r.message || "연결하지 못했습니다.", "", "렌더 알리미 설정에서 다시 연결할 수 있습니다.");
  }).catch(() => {
    if (++tries < 40) setTimeout(ask, 500);
    else show(false, "결과를 확인하지 못했습니다", "다빈치의 렌더 알리미 설정 창에서 결과를 확인해 주십시오.");
  });
  setTimeout(ask, 400);
}
</script></body></html>]]
  end

  -- ── 이 컴퓨터에서 한 번 받기 ───────────────────────────

  local function httpResponse(body, contentType, extra)
    return "HTTP/1.1 200 OK\r\nContent-Type: " .. contentType .. "\r\nContent-Length: " .. #body
      .. "\r\nCache-Control: no-store\r\n" .. (extra or "") .. "Connection: close\r\n\r\n" .. body
  end

  --- port 에서 요청 한 번을 기다렸다가 response 를 돌려준다. 요청 첫 줄이 담길 파일과 멈추는 함수를 돌려준다.
  function C.listen(port, response, seconds)
    local req, resp = temp("request.txt"), temp("response.http")
    writeFile(resp, response)
    if core.isWin then
      local ps = temp("listen.ps1")
      local function lit(s) return "'" .. s:gsub("'", "''") .. "'" end
      writeFile(ps, "\239\187\191" .. table.concat({
        "$l = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, " .. port .. ")",
        "$l.Start()",
        "$t = $l.AcceptTcpClientAsync()",
        "if (-not $t.Wait(" .. ((seconds or 180) * 1000) .. ")) { $l.Stop(); exit }",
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
      port, quote(resp), quote(req), quote(pid))))
    return req, function()
      local p = (readFile(pid) or ""):match("%d+")
      if p then run("/bin/kill " .. p .. " 2>/dev/null") end
      os.remove(pid) os.remove(resp) os.remove(req)
    end
  end

  --- 요청 파일에 pattern 이 든 첫 줄이 올 때까지 기다린다 (0.5초마다). 못 받으면 nil.
  local function waitFor(reqFile, pattern, seconds)
    for _ = 1, (seconds or 180) * 2 do
      local text = readFile(reqFile)
      if text and text:match(pattern) then return text:match("[^\r\n]+") end
      sleep(0.5)
    end
    return nil
  end

  function C.openBrowser(url)
    if core.isWin then return run('start "" ' .. quote(url)) end
    return run("/usr/bin/open " .. quote(url))
  end

  local function newState()
    math.randomseed(os.time() + math.floor((os.clock() * 1000) % 1000))
    return string.format("%08x%08x", math.random(0, 0x7fffffff), math.random(0, 0x7fffffff))
  end

  --- 브라우저에서 로그인을 열고, 이 컴퓨터의 /<path> 로 돌아오기를 기다린다.
  --- 돌려주는 값: 받은 값들(code, state, error) 또는 nil 과 안내 문구, 그리고 결과를 화면에 알릴 함수 finish(ok, channel 또는 문구).
  function C.login(service, path, makeUrl)
    local state = newState()
    local reqFile, stop = C.listen(C.PORT, httpResponse(C.page(service), "text/html; charset=utf-8"))
    C.openBrowser(makeUrl(state))
    local line = waitFor(reqFile, "GET /" .. path)
    stop()
    local finish = function(ok, detail)
      -- 화면이 결과를 물어보면 한 번 알려 주고 끝낸다 (최대 20초).
      local body = "{\"ok\":" .. (ok and "true" or "false") .. (ok and ",\"channel\":" or ",\"message\":") .. core.jsonString(detail or "") .. "}"
      local req, stopResult = C.listen(C.RESULT_PORT, httpResponse(body, "application/json; charset=utf-8", "Access-Control-Allow-Origin: *\r\n"), 20)
      waitFor(req, "GET /result", 20)
      stopResult()
    end
    if not line then return nil, "3분 안에 로그인을 마치지 않아 연결을 멈췄습니다. 다시 눌러 주십시오.", function() end end
    local query = line:match("GET /" .. path .. "/?%?(%S*)") or ""
    local params = {}
    for k, v in query:gmatch("([^&=]+)=([^&]*)") do params[k] = urldecode(v) end
    if params.state ~= state then return nil, "연결 요청이 맞지 않습니다. 다시 눌러 주십시오.", finish end
    if params.error then
      -- 취소한 경우 화면이 주소만 보고 안내하므로 따로 알릴 필요가 없다.
      if params.error == "access_denied" then return nil, service .. "에서 허용하지 않아 연결하지 않았습니다.", function() end end
      return nil, service .. " 로그인 오류: " .. params.error, function() end
    end
    if not params.code then return nil, service .. "에서 연결 코드를 보내지 않았습니다.", finish end
    return params, nil, finish
  end

  -- ── 슬랙 ─────────────────────────────────────────────

  function C.slackReady() return C.SLACK_CLIENT_ID ~= "" and C.SLACK_CLIENT_SECRET ~= "" end

  --- 슬랙 로그인으로 채널을 고르게 하고 웹훅 주소를 받는다. 성공하면 주소와 채널 이름, 실패하면 nil 과 안내 문구.
  function C.slack()
    if not C.slackReady() then return nil, "슬랙 연결은 아직 준비 중입니다. 웹훅 주소를 직접 넣어 주십시오." end
    local params, why, finish = C.login("슬랙", "slack", function(state)
      return "https://slack.com/oauth/v2/authorize?client_id=" .. urlencode(C.SLACK_CLIENT_ID)
        .. "&scope=incoming-webhook&redirect_uri=" .. urlencode(C.SLACK_REDIRECT) .. "&state=" .. state
    end)
    if not params then finish(false, why) return nil, why end
    local body = C.post("https://slack.com/api/oauth.v2.access", {
      { "client_id", C.SLACK_CLIENT_ID }, { "client_secret", C.SLACK_CLIENT_SECRET },
      { "code", params.code }, { "redirect_uri", C.SLACK_REDIRECT },
    })
    local url = body:match('"incoming_webhook"%s*:%s*{.-"url"%s*:%s*"([^"]+)"')
    url = url and url:gsub("\\/", "/")
    if not url or not core.validSlack(url) then
      core.log("슬랙 연결 실패: " .. body:sub(1, 300))
      local msg = "슬랙에서 웹훅 주소를 받지 못했습니다. (" .. tostring(field(body, "error") or "응답 없음") .. ")"
      finish(false, msg)
      return nil, msg
    end
    local channel = body:match('"incoming_webhook"%s*:%s*{.-"channel"%s*:%s*"([^"]+)"') or ""
    channel = unescape(channel)
    finish(true, channel)
    return url, channel
  end

  -- ── 디스코드 ──────────────────────────────────────────

  function C.discordReady() return C.DISCORD_CLIENT_ID ~= "" and C.DISCORD_CLIENT_SECRET ~= "" end

  --- 디스코드 로그인으로 서버와 채널을 고르게 하고 웹훅 주소를 받는다. 성공하면 주소, 실패하면 nil 과 안내 문구.
  function C.discord()
    if not C.discordReady() then return nil, "디스코드 연결은 아직 준비 중입니다. 웹훅 주소를 직접 넣어 주십시오." end
    local params, why, finish = C.login("디스코드", "discord", function(state)
      return "https://discord.com/oauth2/authorize?response_type=code&client_id=" .. urlencode(C.DISCORD_CLIENT_ID)
        .. "&scope=webhook.incoming&redirect_uri=" .. urlencode(C.DISCORD_REDIRECT) .. "&state=" .. state
    end)
    if not params then finish(false, why) return nil, why end
    local body = C.post("https://discord.com/api/oauth2/token", {
      { "grant_type", "authorization_code" }, { "code", params.code }, { "redirect_uri", C.DISCORD_REDIRECT },
      { "client_id", C.DISCORD_CLIENT_ID }, { "client_secret", C.DISCORD_CLIENT_SECRET },
    })
    local hook = body:match('"webhook"%s*:%s*(%b{})') or ""
    local url = field(hook, "url")
    if not url then
      local id, token = field(hook, "id"), field(hook, "token")
      if id and token then url = "https://discord.com/api/webhooks/" .. tostring(id) .. "/" .. token end
    end
    if not url or not core.validDiscord(url) then
      core.log("디스코드 연결 실패: " .. body:sub(1, 300))
      local msg = "디스코드에서 웹훅 주소를 받지 못했습니다. (" .. tostring(field(body, "error_description") or field(body, "error") or "응답 없음") .. ")"
      finish(false, msg)
      return nil, msg
    end
    finish(true, "")
    return url
  end

  return C
end
