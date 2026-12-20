-- 렌더 알리미 — 다빈치 렌더 설정 › 고급 설정 › Trigger script at 에서 고르는 스크립트.
--   Start: 렌더 동안 진행률(긴 렌더만 50%·90%)과 완료를 알린다. ‘외부 스크립팅 사용’이 ‘로컬’이어야 한다.
--   End:   렌더가 끝나면 완료를 알린다.
-- 다빈치가 job(작업 ID), status, error 를 넣어 실행한다. 알림 설정은 워크스페이스 › 스크립트 › 렌더 알리미 설정.

local jobId, triggerStatus, triggerError = job, status, error
if type(triggerError) ~= "string" then triggerError = "" end

local isWin = package.config:sub(1, 1) == "\\"
local home = os.getenv("HOME") or os.getenv("USERPROFILE") or "."
local dir
if isWin then
  dir = (os.getenv("APPDATA") or (home .. "\\AppData\\Roaming")) .. "\\RenderNotifier\\"
else
  local mac = io.open("/System/Library/CoreServices/SystemVersion.plist", "r")
  if mac then mac:close() dir = home .. "/Library/Application Support/RenderNotifier/"
  else dir = home .. "/.local/share/RenderNotifier/" end
end

local loaded, core = pcall(dofile, dir .. "core.lua")
if not loaded then
  print("렌더 알리미: 설치가 완전하지 않습니다. 설치 파일을 다시 실행해 주십시오. (" .. tostring(core) .. ")")
  return
end

if not jobId then
  print("렌더 알리미는 렌더 설정 › 고급 설정 › Trigger script at 에서 고르는 스크립트입니다. 알림 설정은 워크스페이스 › 스크립트 › 렌더 알리미 설정에서 합니다.")
  return
end

local ok, err = pcall(function()
  local project = resolve:GetProjectManager():GetCurrentProject()
  if triggerStatus == "RenderStarted" then
    -- 시작 스크립트가 끝나야 렌더가 진행되므로, 지켜보기만 띄우고 바로 돌아온다.
    core.startWatcher(jobId, os.time())
    return
  end
  local st = project and project:GetRenderJobStatus(jobId) or {}
  local jobStatus = st.JobStatus or "Complete"
  if not core.markSent(jobId .. ":" .. tostring(st.TimeTakenToRenderInMs or os.time())) then return end
  local info = core.jobInfo(project, jobId)
  local seconds = (tonumber(st.TimeTakenToRenderInMs) or 0) / 1000
  local kind, title, body = core.finishMessage(info, jobStatus, seconds, triggerError ~= "" and triggerError or st.Error)
  core.send(core.loadConfig(), kind, title, body)
end)
if not ok then core.log("렌더 스크립트 오류: " .. tostring(err)) end
