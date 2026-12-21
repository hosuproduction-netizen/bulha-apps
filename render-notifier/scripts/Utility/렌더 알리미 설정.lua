-- 렌더 알리미 설정 — 워크스페이스 › 스크립트 메뉴에서 연다. 알림 받을 곳과 진행률 알림 기준을 정한다.
-- 바꾸는 즉시 저장한다.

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

local HELP = "https://github.com/hosuproduction-netizen/bulha-apps/tree/main/render-notifier"
local GREEN, GREY, WHITE = "#7fd18b", "#9aa0a6", "#ffffff"

--- 아이콘 그림 (설치 폴더 icons/ 안의 PNG). 없으면 빈칸.
local function icon(name, size)
  local path = (dir .. "icons/" .. name .. ".png"):gsub("\\", "/")
  local f = io.open(path, "rb")
  if not f then return "" end
  f:close()
  if size == 0 then return string.format('<img src="%s">', path) end -- 원래 크기 (안내 그림)
  return string.format('<img src="%s" width="%d" height="%d">', path, size, size)
end

local function heading(text)
  return ui:Label{ Text = "<b>" .. text .. "</b>", Weight = 0, StyleSheet = "color: " .. WHITE .. "; font-size: 13px; margin-top: 6px;" }
end

--- 메신저 한 줄: 아이콘 · 이름 · 상태 · 연결 · 끊기
local function serviceRow(id, name)
  return ui:HGroup{ Weight = 0, Spacing = 10,
    ui:Label{ Text = icon(id, 22), Weight = 0, MinimumSize = { 26, 26 }, MaximumSize = { 26, 26 } },
    ui:Label{ Text = "<b>" .. name .. "</b>", Weight = 0, MinimumSize = { 62, 0 }, StyleSheet = "color: " .. WHITE .. ";" },
    ui:Label{ ID = id .. "State", Text = "", Weight = 1, MinimumSize = { 60, 0 } },
    ui:Button{ ID = id .. "Connect", Text = "연결하기", Weight = 0, MinimumSize = { 90, 0 } },
    ui:Button{ ID = id .. "Disconnect", Text = "끊기", Weight = 0, MinimumSize = { 56, 0 } },
  }
end

local win = disp:AddWindow({
  ID = "RenderNotifierSettings",
  WindowTitle = "렌더 알리미 - DaVinci Resolve",
  Geometry = { 240, 120, 600, 640 },
}, ui:VGroup{
  Spacing = 8,
  ui:HGroup{ Weight = 0, Spacing = 10,
    ui:Label{ Text = icon("app", 32), Weight = 0, MinimumSize = { 34, 34 }, MaximumSize = { 34, 34 } },
    ui:Label{ Text = "<b>렌더 알리미</b> - DaVinci Resolve", Weight = 1, StyleSheet = "color: " .. WHITE .. "; font-size: 15px;" },
  },

  heading("이 컴퓨터"),
  ui:HGroup{ Weight = 0, Spacing = 6,
    ui:Label{ Text = icon("screen", 18), Weight = 0, MinimumSize = { 20, 20 }, MaximumSize = { 20, 20 } },
    ui:CheckBox{ ID = "desktop", Text = "화면 알림", Checked = cfg.desktop, Weight = 0 },
    ui:HGap(16),
    ui:Label{ Text = icon("sound", 18), Weight = 0, MinimumSize = { 20, 20 }, MaximumSize = { 20, 20 } },
    ui:CheckBox{ ID = "sound", Text = "완료·실패 때 소리", Checked = cfg.sound, Weight = 0 },
    ui:HGap(0, 1),
  },

  heading("메신저로 받기"),
  serviceRow("slack", "슬랙"),
  serviceRow("discord", "디스코드"),
  serviceRow("kakao", "카카오톡"),
  ui:HGroup{ Weight = 0,
    ui:Label{ Text = "브라우저에서 로그인하고 받을 곳을 고릅니다.", Weight = 1, StyleSheet = "color: " .. GREY .. "; font-size: 11px;" },
    ui:Button{ ID = "manualToggle", Text = "주소 직접 넣기", Flat = true, Weight = 0, StyleSheet = "color: #7aa7ff;" },
  },

  heading("진행률 알림"),
  ui:HGroup{ Weight = 0, Spacing = 8,
    ui:Label{ Text = "50%·90%에서도 알리기:", Weight = 0 },
    ui:ComboBox{ ID = "progress", Weight = 0, MinimumSize = { 150, 0 } },
    ui:HGap(0, 1),
  },

  heading("사용 방법"),
  ui:Label{ Weight = 0, StyleSheet = "color: " .. GREY .. ";", OpenExternalLinks = true, Text =
    "Deliver › Render Settings › <b>Advanced Settings</b>에서 <b>Trigger script</b>를 체크하고,<br>"
    .. "하단 <b>Script</b>에서 <b>렌더 알리미</b>를 선택합니다.<br>"
    .. "Start: 진행률 + 완료 · End: 완료만 &nbsp; <a href=\"" .. HELP .. "\" style=\"color:#7aa7ff\">자세히</a>" },
  ui:Label{ Text = icon("guide", 0), Weight = 0 },

  ui:VGap(0, 1),
  -- 안내·결과 문구: 두 줄까지 들어가도록 버튼과 따로 한 줄을 쓴다.
  ui:Label{ ID = "message", Text = "", Weight = 0, WordWrap = true, MinimumSize = { 0, 36 } },
  ui:HGroup{ Weight = 0, Spacing = 10,
    ui:Button{ ID = "test", Text = "시험 알림 보내기", Weight = 0 },
    ui:HGap(0, 1),
    ui:Button{ ID = "close", Text = "닫기", Weight = 0, MinimumSize = { 64, 0 } },
  },
})

-- 웹훅 주소 직접 넣기: 따로 작은 창. (숨긴 칸을 본 창에 두면 다빈치가 창 너비를 고정해 버린다.)
local manual = disp:AddWindow({
  ID = "RenderNotifierAddress",
  WindowTitle = "웹훅 주소 직접 넣기",
  Geometry = { 300, 220, 560, 170 },
}, ui:VGroup{
  Spacing = 8,
  ui:HGroup{ Weight = 0,
    ui:Label{ Text = "디스코드 웹훅", Weight = 0, MinimumSize = { 90, 0 } },
    ui:LineEdit{ ID = "discordUrl", Text = cfg.discord, PlaceholderText = "https://discord.com/api/webhooks/…", EchoMode = "Password" },
  },
  ui:HGroup{ Weight = 0,
    ui:Label{ Text = "슬랙 웹훅", Weight = 0, MinimumSize = { 90, 0 } },
    ui:LineEdit{ ID = "slackUrl", Text = cfg.slack, PlaceholderText = "https://hooks.slack.com/services/…", EchoMode = "Password" },
  },
  ui:Label{ Text = "주소는 가려서 보여 줍니다. 비우고 적용하면 그 연결을 끊습니다.", Weight = 0, StyleSheet = "color: " .. GREY .. "; font-size: 11px;" },
  ui:HGroup{ Weight = 0,
    ui:HGap(0, 1),
    ui:Button{ ID = "manualCancel", Text = "취소", Weight = 0 },
    ui:Button{ ID = "manualApply", Text = "적용", Weight = 0 },
  },
})

local items = win:GetItems()
local mitems = manual:GetItems()

local function say(text, color)
  items.message.Text = string.format('<span style="color:%s">%s</span>', color or GREY, text)
end

local function save()
  if core.saveConfig(cfg) then return true end
  say("저장하지 못했습니다: " .. core.path("config.lua"), "#ff8a80")
  return false
end

--- 메신저 줄의 상태 글자와 버튼을 설정에 맞춘다.
local function showServices()
  local function state(id, on, detail)
    items[id .. "State"].Text = on
      and string.format('<span style="color:%s">● 연결됨%s</span>', GREEN, (detail and detail ~= "") and (" · " .. detail) or "")
      or string.format('<span style="color:%s">연결 안 됨</span>', GREY)
    items[id .. "Connect"].Text = on and "다시 연결" or "연결하기"
    items[id .. "Disconnect"].Enabled = on and true or false
  end
  state("slack", cfg.slack ~= "", cfg.slackChannel ~= "" and cfg.slackChannel or nil)
  state("discord", cfg.discord ~= "", cfg.discordChannel ~= "" and cfg.discordChannel or nil)
  local kakaoOn = cfg.kakao and kakao and kakao.connected()
  state("kakao", kakaoOn, "내 카톡")
end

-- ── 이 컴퓨터 · 진행률: 바꾸면 바로 저장 ──────────────────

function win.On.desktop.Clicked(ev) cfg.desktop = items.desktop.Checked save() say("저장했습니다.", GREEN) end
function win.On.sound.Clicked(ev) cfg.sound = items.sound.Checked save() say("저장했습니다.", GREEN) end
-- 진행률 알림 기준: 고르는 목록 (예전에 다른 값을 넣었으면 그 값도 넣어 둔다)
local progressChoices = { 0, 5, 10, 20, 30, 60 }
do
  local known = false
  for _, m in ipairs(progressChoices) do if m == cfg.progressMinutes then known = true end end
  if not known then table.insert(progressChoices, cfg.progressMinutes) table.sort(progressChoices) end
  for i, m in ipairs(progressChoices) do
    items.progress:AddItem(m == 0 and "끄기" or (m .. "분 넘는 렌더만"))
    if m == cfg.progressMinutes then items.progress.CurrentIndex = i - 1 end
  end
end

function win.On.progress.CurrentIndexChanged(ev)
  local m = progressChoices[(tonumber(items.progress.CurrentIndex) or 0) + 1]
  if m and m ~= cfg.progressMinutes then
    cfg.progressMinutes = m
    save()
    say(m == 0 and "진행률 알림을 껐습니다." or (m .. "분 넘는 렌더는 50%·90%에서도 알립니다."), GREEN)
  end
end

-- ── 슬랙 · 디스코드 ─────────────────────────────────────

local function connectService(id, name, run)
  if not connect then say("연결 기능 파일(connect.lua)이 없습니다. 설치 파일을 다시 실행해 주십시오.", "#ff8a80") return end
  say("브라우저에서 " .. name .. " 로그인 후 받을 채널을 골라 주십시오. (3분 동안 기다립니다)")
  local url, detail = run()
  if not url then say(detail, "#ff8a80") return end
  cfg[id] = url
  cfg[id .. "Channel"] = detail or ""
  save()
  showServices()
  local sent = core.send({ [id] = url, discord = id == "discord" and url or "", slack = id == "slack" and url or "" },
    "test", "🔔 렌더 알리미", "렌더 알리미가 연결되었습니다. 렌더가 끝나면 여기로 알려 드립니다.")
  say(name .. "에 연결했습니다. " .. (sent[id] and "채널에 안내 메시지를 보냈습니다." or "안내 메시지는 보내지 못했습니다."), sent[id] and GREEN or "#ffb74d")
end

function win.On.slackConnect.Clicked(ev) connectService("slack", "슬랙", function() return connect.slack() end) end
function win.On.discordConnect.Clicked(ev) connectService("discord", "디스코드", function() return connect.discord() end) end

function win.On.slackDisconnect.Clicked(ev)
  cfg.slack, cfg.slackChannel = "", ""
  save() showServices() say("슬랙 연결을 끊었습니다. 슬랙 앱 설정에서 웹훅을 지울 수도 있습니다.")
end
function win.On.discordDisconnect.Clicked(ev)
  cfg.discord, cfg.discordChannel = "", ""
  save() showServices() say("디스코드 연결을 끊었습니다. 디스코드 채널 설정 › 연동에서 웹후크를 지울 수도 있습니다.")
end

-- ── 카카오톡 ────────────────────────────────────────────

function win.On.kakaoConnect.Clicked(ev)
  if not kakao then say("카톡 기능 파일(kakao.lua)이 없습니다. 설치 파일을 다시 실행해 주십시오.", "#ff8a80") return end
  say("브라우저에서 카카오 로그인 후 ‘카카오톡 메시지 전송’에 동의해 주십시오. (3분 동안 기다립니다)")
  local ok, why = kakao.connect()
  if not ok then say(why, "#ff8a80") showServices() return end
  cfg.kakao = true
  save()
  showServices()
  local sent = kakao.send("🔔 렌더 알리미가 연결되었습니다.\n렌더가 끝나면 여기로 알려 드립니다.")
  say(sent and "카톡을 연결했습니다. 안내 메시지를 보냈습니다." or "연결은 됐지만 안내 메시지를 보내지 못했습니다.", sent and GREEN or "#ffb74d")
end

function win.On.kakaoDisconnect.Clicked(ev)
  if kakao then kakao.disconnect() end
  cfg.kakao = false
  save() showServices() say("카톡 연결을 끊었습니다. 이 컴퓨터에 저장된 연결 정보도 지웠습니다.")
end

-- ── 주소 직접 넣기 ─────────────────────────────────────

function win.On.manualToggle.Clicked(ev)
  mitems.discordUrl.Text = cfg.discord
  mitems.slackUrl.Text = cfg.slack
  manual:Show()
  manual:Raise()
end

function manual.On.manualCancel.Clicked(ev) manual:Hide() end
function manual.On.RenderNotifierAddress.Close(ev) manual:Hide() end

function manual.On.manualApply.Clicked(ev)
  local discord = (mitems.discordUrl.Text or ""):gsub("^%s+", ""):gsub("%s+$", "")
  local slack = (mitems.slackUrl.Text or ""):gsub("^%s+", ""):gsub("%s+$", "")
  if discord ~= "" and not core.validDiscord(discord) then
    say("디스코드 웹훅 주소가 올바르지 않습니다. https://discord.com/api/webhooks/ 로 시작해야 합니다.", "#ff8a80") return
  end
  if slack ~= "" and not core.validSlack(slack) then
    say("슬랙 웹훅 주소가 올바르지 않습니다. https://hooks.slack.com/services/ 로 시작해야 합니다.", "#ff8a80") return
  end
  if discord ~= cfg.discord then cfg.discord, cfg.discordChannel = discord, (discord ~= "" and "주소 직접 입력" or "") end
  if slack ~= cfg.slack then cfg.slack, cfg.slackChannel = slack, (slack ~= "" and "주소 직접 입력" or "") end
  save() showServices() manual:Hide() say("주소를 저장했습니다.", GREEN)
end

-- ── 시험 · 닫기 ────────────────────────────────────────

function win.On.test.Clicked(ev)
  local use = {
    desktop = cfg.desktop, sound = cfg.sound, discord = cfg.discord, slack = cfg.slack,
    kakao = cfg.kakao and kakao and kakao.connected() or false,
  }
  if not use.desktop and not use.sound and use.discord == "" and use.slack == "" and not use.kakao then
    say("켜 둔 알림이 없습니다.", "#ffb74d")
    return
  end
  say("보내는 중…")
  local results = core.send(use, "test", "🔔 렌더 알리미", "시험 알림입니다. 렌더가 끝나면 이렇게 알려 드립니다.")
  local failed = {}
  local names = { desktop = "화면 알림", sound = "소리", discord = "디스코드", slack = "슬랙", kakao = "카톡" }
  for key, ok in pairs(results) do if not ok then failed[#failed + 1] = names[key] or key end end
  if #failed > 0 then say("보내지 못한 곳: " .. table.concat(failed, ", "), "#ff8a80") else say("시험 알림을 보냈습니다.", GREEN) end
end

--- 창을 먼저 숨기고 끝낸다 (끝내기가 늦거나 막혀도 창은 바로 닫힌다).
local function closeAll()
  manual:Hide()
  win:Hide()
  disp:ExitLoop()
end
function win.On.close.Clicked(ev) closeAll() end
function win.On.RenderNotifierSettings.Close(ev) closeAll() end

showServices()
win:Show()
disp:RunLoop()
manual:Hide()
win:Hide()
