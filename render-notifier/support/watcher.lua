-- 렌더 알리미: 렌더 하나가 끝날 때까지 진행률을 지켜보고 알림을 보낸 뒤 스스로 끝난다.
-- 렌더 시작 스크립트가 다빈치 밖에서 띄운다 (fuscript -l lua watcher.lua <jobId> <시작 시각>).
-- 다빈치 '외부 스크립팅 사용'이 '로컬'이어야 연결된다.

local jobId, startedAt = arg[1], tonumber(arg[2]) or os.time()
local isWin = package.config:sub(1, 1) == "\\"
local function dataDir()
  local home = os.getenv("HOME") or os.getenv("USERPROFILE") or "."
  if isWin then return (os.getenv("APPDATA") or (home .. "\\AppData\\Roaming")) .. "\\RenderNotifier\\" end
  local mac = io.open("/System/Library/CoreServices/SystemVersion.plist", "r")
  if mac then mac:close() return home .. "/Library/Application Support/RenderNotifier/" end
  return home .. "/.local/share/RenderNotifier/"
end
local core = dofile(dataDir() .. "core.lua")
local cfg = core.loadConfig()

local function sleep(seconds)
  if bmd and bmd.wait then bmd.wait(seconds)
  else os.execute(isWin and ("ping -n " .. (seconds + 1) .. " 127.0.0.1 >NUL") or ("sleep " .. seconds)) end
end

if not jobId then return end

local resolve = Resolve and Resolve()
if not resolve then
  core.log("지켜보기: 다빈치에 연결하지 못함 " .. jobId)
  core.send(cfg, "warn", "⚠️ 렌더 알리미",
    "진행률을 볼 수 없습니다. 다빈치 환경설정 › 시스템 › 일반에서 ‘외부 스크립팅 사용’을 ‘로컬’로 바꾸거나, 렌더 설정의 스크립트 실행 시점을 End로 바꾸면 완료 알림을 받을 수 있습니다.")
  return
end

local project = resolve:GetProjectManager():GetCurrentProject()
if not project then core.log("지켜보기: 열린 프로젝트 없음") return end
local info = core.jobInfo(project, jobId)
core.log("지켜보기: " .. info.timeline .. " " .. jobId)

local sent50, sent90 = false, false
local idle = 0
for _ = 1, 43200 do -- 2초마다, 최대 24시간
  local st = project:GetRenderJobStatus(jobId) or {}
  local jobStatus = st.JobStatus
  if jobStatus == "Complete" or jobStatus == "Failed" or jobStatus == "Cancelled" then
    -- 같은 작업을 다시 렌더하면 작업 ID가 같으므로, 렌더 시간까지 붙여 한 번의 렌더를 구분한다.
    if core.markSent(jobId .. ":" .. tostring(st.TimeTakenToRenderInMs or startedAt)) then
      local seconds = tonumber(st.TimeTakenToRenderInMs) and st.TimeTakenToRenderInMs / 1000 or (os.time() - startedAt)
      local kind, title, body = core.finishMessage(info, jobStatus, seconds, st.Error)
      core.send(cfg, kind, title, body)
    end
    return
  end

  local percent = tonumber(st.CompletionPercentage) or 0
  local remaining = (tonumber(st.EstimatedTimeRemainingInMs) or 0) / 1000
  local elapsed = os.time() - startedAt
  if not sent50 and percent >= 50 then
    sent50 = true
    if percent < 90 and core.shouldSendProgress(cfg, elapsed, remaining) then
      core.send(cfg, core.progressMessage(info, 50, remaining))
    end
  end
  if not sent90 and percent >= 90 then
    sent90 = true
    if core.shouldSendProgress(cfg, elapsed, remaining) then
      core.send(cfg, core.progressMessage(info, 90, remaining))
    end
  end

  -- 렌더가 멈췄는데 상태가 바뀌지 않으면(프로젝트를 닫는 등) 1분 뒤 그만둔다.
  if not project:IsRenderingInProgress() then
    idle = idle + 1
    if idle > 30 then core.log("지켜보기: 렌더가 멈춰 종료 " .. jobId) return end
  else
    idle = 0
  end
  sleep(2)
end
core.log("지켜보기: 24시간이 지나 종료 " .. jobId)
