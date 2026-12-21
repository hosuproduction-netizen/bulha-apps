-- 렌더 알리미 공통 기능: 설정, 메시지 만들기, 알림 보내기.
-- 다빈치 안(렌더 스크립트, 설정 창)과 밖(fuscript로 띄운 지켜보기) 양쪽에서 dofile 로 읽는다.
-- 외부 라이브러리 없이 다빈치에 들어 있는 루아만 쓴다. 인터넷 전송은 맥·윈도우 기본 curl 로 한다.

local M = {}

M.VERSION = "0.1.0"
M.isWin = package.config:sub(1, 1) == "\\"
M.isMac = false
if not M.isWin then
  local probe = io.open("/System/Library/CoreServices/SystemVersion.plist", "r")
  if probe then probe:close() M.isMac = true end
end

local sep = M.isWin and "\\" or "/"
local home = os.getenv("HOME") or os.getenv("USERPROFILE") or "."

if M.isWin then
  M.dir = (os.getenv("APPDATA") or (home .. "\\AppData\\Roaming")) .. "\\RenderNotifier"
elseif M.isMac then
  M.dir = home .. "/Library/Application Support/RenderNotifier"
else
  M.dir = home .. "/.local/share/RenderNotifier"
end

function M.path(name) return M.dir .. sep .. name end

-- ── 파일 ─────────────────────────────────────────────

local function writeFile(path, text)
  local f = io.open(path, "wb")
  if not f then return false end
  f:write(text)
  f:close()
  return true
end
M.writeFile = writeFile

local function readFile(path)
  local f = io.open(path, "rb")
  if not f then return nil end
  local text = f:read("*a")
  f:close()
  return text
end

function M.log(line)
  local path = M.path("log.txt")
  local f = io.open(path, "rb")
  if f then
    local size = f:seek("end")
    f:close()
    if size and size > 200000 then os.remove(path) end
  end
  f = io.open(path, "ab")
  if f then f:write(os.date("%Y-%m-%d %H:%M:%S "), tostring(line), "\n") f:close() end
end

-- ── 설정 ─────────────────────────────────────────────

M.defaults = {
  desktop = true,         -- 화면 알림
  sound = true,           -- 완료·실패 때 소리
  discord = "",           -- 디스코드 웹훅 주소
  slack = "",             -- 슬랙 웹훅 주소
  slackChannel = "",      -- 연결한 슬랙 채널 이름 (보여 주기용)
  discordChannel = "",    -- 디스코드 연결 메모 (보여 주기용)
  progressMinutes = 10,   -- 이보다 긴 렌더만 50%·90% 알림 (0이면 안 보냄)
  kakao = false,          -- 카톡(나에게 보내기)
}

--- 연결하기 공통 기능 (connect.lua: 로그인 받기, 슬랙·디스코드). 없으면 nil.
function M.connect()
  if M._connect == nil then
    local ok, make = pcall(dofile, M.path("connect.lua"))
    M._connect = ok and make(M) or false
  end
  return M._connect or nil
end

--- 카톡 연결 기능 (kakao.lua). 없으면 nil.
function M.kakao()
  if M._kakao == nil then
    local ok, make = pcall(dofile, M.path("kakao.lua"))
    M._kakao = ok and make(M) or false
  end
  return M._kakao or nil
end

local function serialize(value, indent)
  indent = indent or ""
  local t = type(value)
  if t == "string" then return string.format("%q", value) end
  if t == "number" or t == "boolean" then return tostring(value) end
  if t ~= "table" then return "nil" end
  local keys = {}
  for k in pairs(value) do keys[#keys + 1] = k end
  table.sort(keys, function(a, b) return tostring(a) < tostring(b) end)
  local lines = { "{" }
  for _, k in ipairs(keys) do
    local key = type(k) == "string" and k:match("^[%a_][%w_]*$") and k or ("[" .. serialize(k) .. "]")
    lines[#lines + 1] = indent .. "  " .. key .. " = " .. serialize(value[k], indent .. "  ") .. ","
  end
  lines[#lines + 1] = indent .. "}"
  return table.concat(lines, "\n")
end
M.serialize = serialize

function M.loadConfig()
  local cfg = {}
  for k, v in pairs(M.defaults) do cfg[k] = v end
  local text = readFile(M.path("config.lua"))
  if text then
    local chunk = (loadstring or load)(text)
    if chunk then
      if setfenv then setfenv(chunk, {}) end
      local ok, saved = pcall(chunk)
      if ok and type(saved) == "table" then
        for k, v in pairs(saved) do
          if M.defaults[k] ~= nil and type(v) == type(M.defaults[k]) then cfg[k] = v end
        end
      end
    end
  end
  return cfg
end

function M.saveConfig(cfg)
  local clean = {}
  for k, v in pairs(M.defaults) do
    if cfg[k] ~= nil and type(cfg[k]) == type(v) then clean[k] = cfg[k] else clean[k] = v end
  end
  return writeFile(M.path("config.lua"), "return " .. serialize(clean) .. "\n")
end

-- ── 웹훅 주소 확인 ───────────────────────────────────

function M.validDiscord(url)
  return type(url) == "string"
    and (url:match("^https://discord%.com/api/webhooks/[%w%-_/]+$") or url:match("^https://discordapp%.com/api/webhooks/[%w%-_/]+$")) ~= nil
end

function M.validSlack(url)
  return type(url) == "string" and url:match("^https://hooks%.slack%.com/services/[%w%-_/]+$") ~= nil
end

-- ── 글자 다루기 ──────────────────────────────────────

function M.duration(seconds)
  seconds = math.max(0, math.floor((tonumber(seconds) or 0) + 0.5))
  local h = math.floor(seconds / 3600)
  local m = math.floor((seconds % 3600) / 60)
  local s = seconds % 60
  if h > 0 then return m > 0 and string.format("%d시간 %d분", h, m) or string.format("%d시간", h) end
  if m > 0 then return s > 0 and string.format("%d분 %d초", m, s) or string.format("%d분", m) end
  return string.format("%d초", s)
end

local function jsonString(s)
  s = tostring(s or "")
  s = s:gsub('[%c"\\]', function(c)
    if c == '"' then return '\\"' end
    if c == "\\" then return "\\\\" end
    if c == "\n" then return "\\n" end
    if c == "\r" then return "\\r" end
    if c == "\t" then return "\\t" end
    return string.format("\\u%04x", c:byte())
  end)
  return '"' .. s .. '"'
end
M.jsonString = jsonString

local function xmlEscape(s)
  return (tostring(s or ""):gsub("[<>&\"']", { ["<"] = "&lt;", [">"] = "&gt;", ["&"] = "&amp;", ['"'] = "&quot;", ["'"] = "&apos;" }))
end

local function appleString(s)
  local text = tostring(s or ""):gsub("\\", "\\\\"):gsub('"', '\\"'):gsub("\n", "\\n")
  return '"' .. text .. '"'
end

-- ── 명령 실행 ────────────────────────────────────────

local function quote(s)
  if M.isWin then return '"' .. tostring(s):gsub('"', '""') .. '"' end
  return "'" .. tostring(s):gsub("'", "'\\''") .. "'"
end
M.quote = quote

local function run(command)
  if M.isWin then command = '"' .. command .. '"' end -- cmd /c 가 바깥 따옴표를 벗기므로 한 겹 더 감싼다
  local r = os.execute(command)
  return r == true or r == 0
end
M.run = run

local function tempPath(name)
  return M.path(string.format("tmp-%d-%d-%s", os.time(), math.random(100000, 999999), name))
end

-- ── 보내기 ───────────────────────────────────────────

local function curlPost(url, body)
  local file = tempPath("body.json")
  if not writeFile(file, body) then return false end
  local curl = M.isWin and "curl.exe" or "/usr/bin/curl"
  local ok = run(string.format('%s -sS -m 15 -o %s -X POST -H %s --data-binary @%s %s',
    curl, M.isWin and "NUL" or "/dev/null", quote("Content-Type: application/json"), quote(file), quote(url)))
  os.remove(file)
  return ok
end

function M.desktop(title, body, withSound)
  if M.isMac then
    local file = tempPath("note.applescript")
    -- 알림 소리는 알림이 실제로 떠야 나므로, 소리는 따로 낸다 (알림 권한이 꺼져 있어도 소리는 들리게).
    writeFile(file, "display notification " .. appleString(body) .. " with title " .. appleString(title))
    local ok = run("/usr/bin/osascript " .. quote(file))
    os.remove(file)
    if withSound then M.playSound() end
    return ok
  elseif M.isWin then
    local file = tempPath("note.ps1")
    local xml = string.format('<toast><visual><binding template="ToastGeneric"><text>%s</text><text>%s</text></binding></visual><audio %s/></toast>',
      xmlEscape(title), xmlEscape(body), withSound and "" or 'silent="true" ')
    local ps = table.concat({
      "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null",
      "[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null",
      "$xml = New-Object Windows.Data.Xml.Dom.XmlDocument",
      "$xml.LoadXml('" .. xml:gsub("'", "''") .. "')",
      "$toast = New-Object Windows.UI.Notifications.ToastNotification $xml",
      "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show($toast)",
    }, "\r\n")
    writeFile(file, "\239\187\191" .. ps) -- BOM: 윈도우 PowerShell 이 한글을 UTF-8 로 읽게
    local ok = run("powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File " .. quote(file))
    os.remove(file)
    return ok
  end
  return false
end

function M.playSound()
  if M.isMac then return run("/usr/bin/afplay /System/Library/Sounds/Glass.aiff &") end
  if M.isWin then return run('powershell -NoProfile -WindowStyle Hidden -Command "[System.Media.SystemSounds]::Asterisk.Play(); Start-Sleep -Milliseconds 800"') end
  return false
end

--- 켜 둔 모든 곳으로 알림을 보낸다. kind: "done" | "failed" | "cancelled" | "progress" | "warn" | "test"
function M.send(cfg, kind, title, body)
  local loud = kind ~= "progress"
  local results = {}
  if cfg.desktop then
    results.desktop = M.desktop(title, body, loud and cfg.sound)
  elseif loud and cfg.sound then
    results.sound = M.playSound()
  end
  local text = title .. "\n" .. body
  if cfg.discord ~= "" and M.validDiscord(cfg.discord) then
    results.discord = curlPost(cfg.discord, '{"content":' .. jsonString(text) .. '}')
  end
  if cfg.slack ~= "" and M.validSlack(cfg.slack) then
    results.slack = curlPost(cfg.slack, '{"text":' .. jsonString(text) .. '}')
  end
  if cfg.kakao then
    local kakao = M.kakao()
    if kakao then
      local ok, why = kakao.send(text)
      results.kakao = ok
      if why == "expired" or why == "not_connected" then
        M.desktop("⚠️ 렌더 알리미", "카톡 연결이 끊겼습니다. 워크스페이스 › 스크립트 › 렌더 알리미 설정에서 다시 연결해 주십시오.", false)
      elseif why == "no_consent" then
        M.desktop("⚠️ 렌더 알리미", "‘카카오톡 메시지 전송’ 동의가 없어 카톡을 보내지 못했습니다. 렌더 알리미 설정에서 다시 연결하고 동의해 주십시오.", false)
      end
    end
  end
  local parts = {}
  for k, v in pairs(results) do parts[#parts + 1] = k .. "=" .. tostring(v) end
  table.sort(parts)
  M.log(string.format("보냄 [%s] %s · %s", kind, title, table.concat(parts, " ")))
  return results
end

-- ── 렌더 작업 ────────────────────────────────────────

--- 렌더 큐에서 이 작업의 정보(타임라인, 파일 이름)를 찾는다.
function M.jobInfo(project, jobId)
  local info = { timeline = "타임라인", file = "", folder = "", project = "" }
  pcall(function()
    info.project = project:GetName() or ""
    for _, j in pairs(project:GetRenderJobList() or {}) do
      if type(j) == "table" and j.JobId == jobId then
        info.timeline = j.TimelineName or info.timeline
        info.file = j.OutputFilename or ""
        info.folder = j.TargetDir or ""
      end
    end
  end)
  return info
end

--- 같은 작업의 완료 알림을 두 번 보내지 않도록 보낸 작업을 적어 둔다.
function M.markSent(jobId)
  local path = M.path("sent.txt")
  local lines = {}
  local text = readFile(path) or ""
  for line in text:gmatch("[^\n]+") do
    if line == jobId then return false end
    lines[#lines + 1] = line
  end
  lines[#lines + 1] = jobId
  while #lines > 200 do table.remove(lines, 1) end
  writeFile(path, table.concat(lines, "\n") .. "\n")
  return true
end

--- 저장 경로: 폴더 + 파일 이름.
function M.outputPath(info)
  if info.folder == "" then return info.file end
  if info.file == "" then return info.folder end
  local folder = info.folder:gsub("[/\\]+$", "")
  return folder .. sep .. info.file
end

local function lines(list)
  local out = {}
  for _, pair in ipairs(list) do
    if pair[2] and pair[2] ~= "" then out[#out + 1] = pair[1] .. ": " .. pair[2] end
  end
  return table.concat(out, "\n")
end

function M.finishMessage(info, jobStatus, seconds, errorText)
  if jobStatus == "Failed" then
    return "failed", "❌ 렌더 실패", lines({
      { "프로젝트", info.project }, { "타임라인", info.timeline }, { "오류", errorText or "" },
    })
  elseif jobStatus == "Cancelled" then
    return "cancelled", "⏹ 렌더 취소", lines({ { "프로젝트", info.project }, { "타임라인", info.timeline } })
  end
  return "done", "✅ 렌더 완료", lines({
    { "프로젝트", info.project }, { "타임라인", info.timeline },
    { "걸린 시간", M.duration(seconds) }, { "저장 경로", M.outputPath(info) },
  })
end

function M.progressMessage(info, percent, remainingSeconds)
  return "progress", string.format("⏳ 렌더 %d%%", percent), lines({
    { "프로젝트", info.project }, { "타임라인", info.timeline }, { "남은 시간", "약 " .. M.duration(remainingSeconds) },
  })
end

--- 50%·90% 알림을 보낼지: 전체 예상 시간이 기준(분)을 넘을 때만.
function M.shouldSendProgress(cfg, elapsedSeconds, remainingSeconds)
  local minutes = tonumber(cfg.progressMinutes) or 0
  if minutes <= 0 then return false end
  return (elapsedSeconds + remainingSeconds) >= minutes * 60
end

-- ── 지켜보기 띄우기 ──────────────────────────────────

function M.fuscript()
  local candidates = M.isWin
    and { (os.getenv("ProgramFiles") or "C:\\Program Files") .. "\\Blackmagic Design\\DaVinci Resolve\\fuscript.exe" }
    or { "/Applications/DaVinci Resolve/DaVinci Resolve.app/Contents/Libraries/Fusion/fuscript",
         "/Applications/DaVinci Resolve Studio/DaVinci Resolve.app/Contents/Libraries/Fusion/fuscript",
         "/opt/resolve/bin/fuscript" }
  for _, path in ipairs(candidates) do
    local f = io.open(path, "rb")
    if f then f:close() return path end
  end
  return nil
end

--- 렌더 동안만 진행률을 지켜보는 스크립트를 따로 띄운다. 렌더 시작을 막지 않도록 바로 돌아온다.
function M.startWatcher(jobId, startedAt)
  local fus = M.fuscript()
  if not fus then M.log("fuscript 를 찾지 못함") return false end
  local args = string.format("-l lua %s %s %s", quote(M.path("watcher.lua")), quote(jobId), quote(tostring(startedAt)))
  local ok
  if M.isWin then
    ok = run('start "" /b ' .. quote(fus) .. " " .. args)
  else
    ok = run(quote(fus) .. " " .. args .. " >/dev/null 2>&1 &")
  end
  M.log("지켜보기 시작 " .. jobId .. " " .. tostring(ok))
  return ok
end

return M
