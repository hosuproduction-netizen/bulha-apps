-- 렌더 알리미 설정 — 워크스페이스 › 스크립트 메뉴에서 연다. 알림 받을 곳과 진행률 알림 기준을 정한다.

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

local app = fu or fusion or (resolve and resolve:Fusion())
local ui = app.UIManager
local disp = bmd.UIDispatcher(ui)
local cfg = core.loadConfig()
local kakao = core.kakao()
local connect = core.connect()

local function heading(text)
  return ui:Label{ Text = "<b>" .. text .. "</b>", Weight = 0 }
end

local win = disp:AddWindow({
  ID = "RenderNotifier",
  WindowTitle = "렌더 알리미 설정",
  Geometry = { 240, 120, 560, 680 },
}, ui:VGroup{
  Spacing = 8,
  heading("알림 받을 곳"),
  ui:CheckBox{ ID = "desktop", Text = "화면 알림", Checked = cfg.desktop, Weight = 0 },
  ui:CheckBox{ ID = "sound", Text = "완료·실패 때 소리", Checked = cfg.sound, Weight = 0 },
  ui:VGap(4),
  ui:Label{ Text = "디스코드 (선택) — 연결하기를 누르거나 웹훅 주소를 넣습니다", Weight = 0 },
  ui:HGroup{ Weight = 0,
    ui:LineEdit{ ID = "discord", Text = cfg.discord, PlaceholderText = "https://discord.com/api/webhooks/…" },
    ui:Button{ ID = "discordConnect", Text = "디스코드 연결하기", Weight = 0 },
  },
  ui:Label{ Text = "슬랙 (선택) — 연결하기를 누르거나 웹훅 주소를 넣습니다", Weight = 0 },
  ui:HGroup{ Weight = 0,
    ui:LineEdit{ ID = "slack", Text = cfg.slack, PlaceholderText = "https://hooks.slack.com/services/…" },
    ui:Button{ ID = "slackConnect", Text = "슬랙 연결하기", Weight = 0 },
  },
  ui:VGap(4),
  ui:HGroup{ Weight = 0,
    ui:CheckBox{ ID = "kakao", Text = "카톡으로 받기 (내 카톡으로만)", Checked = cfg.kakao },
    ui:Label{ ID = "kakaoState", Text = "", Alignment = { AlignRight = true, AlignVCenter = true } },
  },
  ui:HGroup{ Weight = 0,
    ui:Button{ ID = "kakaoConnect", Text = "카톡 연결하기" },
    ui:Button{ ID = "kakaoDisconnect", Text = "연결 끊기" },
  },
  ui:Label{ WordWrap = true, Weight = 0, Text = "카카오 로그인 화면에서는 ‘카카오톡 메시지 전송’ 하나에만 동의합니다. 연결 정보는 이 컴퓨터에만 저장됩니다." },
  ui:VGap(8),
  heading("진행률 알림"),
  ui:HGroup{ Weight = 0,
    ui:SpinBox{ ID = "progress", Minimum = 0, Maximum = 600, Value = cfg.progressMinutes, Suffix = " 분", Weight = 0 },
    ui:Label{ Text = "보다 긴 렌더만 50%·90%에서 알립니다. 0이면 보내지 않습니다.", WordWrap = true },
  },
  ui:VGap(8),
  heading("사용 방법"),
  ui:Label{ WordWrap = true, Weight = 0, Text =
    "Deliver › 렌더 설정 › 고급 설정 맨 아래에서 ‘Trigger script at’을 켜고 Script를 ‘렌더 알리미’로 고릅니다.<br>"
    .. "· <b>Start</b>: 진행률과 완료를 알립니다 (환경설정 › 시스템 › 일반 › 외부 스크립팅 사용: 로컬).<br>"
    .. "· <b>End</b>: 렌더가 끝나면 완료만 알립니다.<br>"
    .. "이 설정을 렌더 프리셋으로 저장해 두면 다음부터 프리셋만 고르면 됩니다." },
  ui:VGap(0, 1),
  ui:Label{ ID = "message", Text = "", WordWrap = true, Weight = 0 },
  ui:HGroup{ Weight = 0,
    ui:Button{ ID = "test", Text = "시험 알림 보내기" },
    ui:HGap(0, 1),
    ui:Button{ ID = "close", Text = "닫기" },
    ui:Button{ ID = "save", Text = "저장" },
  },
})

local items = win:GetItems()

local function readForm()
  return {
    desktop = items.desktop.Checked,
    sound = items.sound.Checked,
    discord = (items.discord.Text or ""):gsub("^%s+", ""):gsub("%s+$", ""),
    slack = (items.slack.Text or ""):gsub("^%s+", ""):gsub("%s+$", ""),
    progressMinutes = tonumber(items.progress.Value) or 0,
    kakao = items.kakao.Checked,
  }
end

--- 주소가 잘못됐으면 안내 문구를, 괜찮으면 nil 을 돌려준다.
local function problem(form)
  if form.discord ~= "" and not core.validDiscord(form.discord) then
    return "디스코드 웹훅 주소가 올바르지 않습니다. https://discord.com/api/webhooks/ 로 시작해야 합니다."
  end
  if form.kakao and not (kakao and kakao.connected()) then
    return "카톡으로 받으려면 먼저 ‘카톡 연결하기’를 눌러 주십시오."
  end
  if form.slack ~= "" and not core.validSlack(form.slack) then
    return "슬랙 웹훅 주소가 올바르지 않습니다. https://hooks.slack.com/services/ 로 시작해야 합니다."
  end
  return nil
end

local function say(text) items.message.Text = text end

local function showKakao()
  local on = kakao and kakao.connected()
  items.kakaoState.Text = on and "✓ 연결됨" or "연결 안 됨"
  items.kakaoConnect.Text = on and "다시 연결하기" or "카톡 연결하기"
  items.kakaoDisconnect.Enabled = on and true or false
end

function win.On.kakaoConnect.Clicked(ev)
  if not kakao then say("카톡 기능 파일(kakao.lua)이 없습니다. 설치 파일을 다시 실행해 주십시오.") return end
  say("브라우저에서 카카오 로그인을 마쳐 주십시오. 3분 동안 기다립니다…")
  local ok, why = kakao.connect()
  if not ok then say(why) showKakao() return end
  items.kakao.Checked = true
  local form = readForm()
  core.saveConfig(form)
  local sent = kakao.send("🔔 렌더 알리미가 연결됐습니다.\n렌더가 끝나면 여기로 알려 드립니다.")
  say(sent and "카톡을 연결했습니다. 카톡에 연결 안내 메시지가 왔는지 확인해 주십시오." or "연결은 됐지만 시험 메시지를 보내지 못했습니다. 잠시 뒤 ‘시험 알림 보내기’를 눌러 주십시오.")
  showKakao()
end

--- 슬랙·디스코드 연결하기: 브라우저에서 채널을 고르면 웹훅 주소를 받아 칸에 넣고 저장한다.
local function connectService(name, field, run)
  if not connect then say("연결 기능 파일(connect.lua)이 없습니다. 설치 파일을 다시 실행해 주십시오.") return end
  say("브라우저에서 " .. name .. " 로그인 후 알림 받을 채널을 골라 주십시오. 3분 동안 기다립니다…")
  local url, detail = run()
  if not url then say(detail) return end
  items[field].Text = url
  core.saveConfig(readForm())
  local where = (detail and detail ~= "") and (" (" .. detail .. ")") or ""
  local sent = core.send({ [field] = url, discord = field == "discord" and url or "", slack = field == "slack" and url or "" },
    "test", "🔔 렌더 알리미", "렌더 알리미가 연결되었습니다. 렌더가 끝나면 여기로 알려 드립니다.")
  say(name .. "에 연결했습니다" .. where .. ". " .. (sent[field] and "채널에 연결 안내 메시지가 왔는지 확인해 주십시오." or "안내 메시지는 보내지 못했습니다. ‘시험 알림 보내기’로 확인해 주십시오."))
end

function win.On.slackConnect.Clicked(ev) connectService("슬랙", "slack", function() return connect.slack() end) end
function win.On.discordConnect.Clicked(ev) connectService("디스코드", "discord", function() return connect.discord() end) end

function win.On.kakaoDisconnect.Clicked(ev)
  if kakao then kakao.disconnect() end
  items.kakao.Checked = false
  core.saveConfig(readForm())
  say("카톡 연결을 끊었습니다. 이 컴퓨터에 저장된 연결 정보도 지웠습니다.")
  showKakao()
end

function win.On.save.Clicked(ev)
  local form = readForm()
  local bad = problem(form)
  if bad then say(bad) return end
  if core.saveConfig(form) then say("저장했습니다.") else say("저장하지 못했습니다: " .. core.path("config.lua")) end
end

function win.On.test.Clicked(ev)
  local form = readForm()
  local bad = problem(form)
  if bad then say(bad) return end
  if not form.desktop and not form.sound and form.discord == "" and form.slack == "" and not form.kakao then
    say("켜 둔 알림이 없습니다.")
    return
  end
  say("보내는 중…")
  local results = core.send(form, "test", "🔔 렌더 알리미", "시험 알림입니다. 렌더가 끝나면 이렇게 알려 드립니다.")
  local failed = {}
  local names = { desktop = "화면 알림", sound = "소리", discord = "디스코드", slack = "슬랙", kakao = "카톡" }
  for key, ok in pairs(results) do if not ok then failed[#failed + 1] = names[key] or key end end
  if #failed > 0 then say("보내지 못한 곳: " .. table.concat(failed, ", ")) else say("시험 알림을 보냈습니다. 마음에 들면 저장을 누르십시오.") end
end

function win.On.close.Clicked(ev) disp:ExitLoop() end
function win.On.RenderNotifier.Close(ev) disp:ExitLoop() end

showKakao()
win:Show()
disp:RunLoop()
win:Hide()
