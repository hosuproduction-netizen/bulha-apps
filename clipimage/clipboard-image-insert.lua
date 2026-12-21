-- 클립보드 이미지 넣기 1.1.0 — 블하티비
-- 클립보드의 이미지를 PNG로 저장하고 현재 페이지에 넣습니다.
--   Edit / Cut 페이지 : 재생헤드 위치, 비어 있는 가장 낮은 비디오 트랙
--   Fusion 페이지     : MediaIn 노드
-- macOS와 Windows를 이 파일 하나로 지원합니다.

local TITLE = "클립보드 이미지 넣기"
local BIN_NAME = "Clipboard Images"
local STILL_SECONDS = 5

local IS_WINDOWS = (package and package.config and package.config:sub(1, 1) == "\\")
                   or (jit and jit.os == "Windows") or false

local function fail(message)
    error(message, 0)
end

-- 리졸브가 Lua로 넘기는 목록은 버전에 따라 {1 = 객체} 또는 {객체 = 1} 모양입니다.
local function objects(list)
    local result = {}
    for key, value in pairs(list or {}) do
        local kind = type(value)
        if kind ~= "number" and kind ~= "string" and kind ~= "boolean" then
            result[#result + 1] = value
        elseif type(key) ~= "number" and type(key) ~= "string" then
            result[#result + 1] = key
        end
    end
    return result
end

local function safeName(value)
    local name = tostring(value or "Untitled Project"):gsub('[/\\:%*%?"<>|%c]', "_")
    name = name:gsub("^%s+", ""):gsub("[%s%.]+$", "")
    if name == "" then name = "Untitled Project" end
    return name
end

local function stampName()
    return os.date("Clipboard_%Y%m%d_%H%M%S") .. ".png"
end

---------------------------------------------------------------------------
-- macOS
---------------------------------------------------------------------------

local function shellQuote(value)
    return "'" .. tostring(value):gsub("'", "'\\''") .. "'"
end

local function appleScriptString(value)
    local escaped = tostring(value):gsub("\\", "\\\\"):gsub('"', '\\"')
    return '"' .. escaped .. '"'
end

local function fileSize(path)
    local handle = io.open(path, "rb")
    if not handle then return 0 end
    local size = handle:seek("end") or 0
    handle:close()
    return size
end

local function macWriteClipboard(className, destination)
    local script = "try\n" ..
        "  set imageData to (the clipboard as " .. className .. ")\n" ..
        "on error\n" ..
        '  return "NONE"\n' ..
        "end try\n" ..
        "set fileRef to open for access (POSIX file " .. appleScriptString(destination) ..
        ") with write permission\n" ..
        "try\n" ..
        "  set eof fileRef to 0\n" ..
        "  write imageData to fileRef\n" ..
        "end try\n" ..
        "close access fileRef\n" ..
        'return "OK"'
    local pipe = io.popen("/usr/bin/osascript -e " .. shellQuote(script) .. " 2>/dev/null")
    if not pipe then return false end
    local output = pipe:read("*a") or ""
    pipe:close()
    return output:match("^%s*OK") ~= nil and fileSize(destination) > 0
end

local function macSaveClipboard(projectName)
    local home = os.getenv("HOME")
    if not home or home == "" then fail("사용자 폴더를 찾지 못했습니다.") end
    local folder = home .. "/Pictures/DaVinci Resolve Clipboard Images/" .. safeName(projectName)
    os.execute("/bin/mkdir -p " .. shellQuote(folder))
    local destination = folder .. "/" .. stampName()
    if macWriteClipboard("«class PNGf»", destination) then return destination end
    local tiffPath = destination .. ".tiff"
    local saved = false
    if macWriteClipboard("«class TIFF»", tiffPath) then
        os.execute("/usr/bin/sips -s format png " .. shellQuote(tiffPath) ..
                   " --out " .. shellQuote(destination) .. " >/dev/null 2>&1")
        saved = fileSize(destination) > 0
    end
    os.remove(tiffPath)
    return saved and destination or nil
end

local function macAlert(message)
    local script = "display alert " .. appleScriptString(TITLE) ..
                   " message " .. appleScriptString(message) ..
                   ' buttons {"확인"} default button "확인"'
    os.execute("/usr/bin/osascript -e " .. shellQuote(script) .. " >/dev/null 2>&1")
end

---------------------------------------------------------------------------
-- Windows
-- 리졸브의 Lua는 Windows에서 한글 경로를 시스템 코드페이지로 다뤄 깨질 수 있습니다.
-- 그래서 파일과 폴더는 모두 PowerShell이 다루고, 명령은 UTF-16으로 인코딩해 넘깁니다.
---------------------------------------------------------------------------

local function utf16le(text)
    local out, i, n = {}, 1, #text
    while i <= n do
        local c = text:byte(i)
        local codepoint, length
        if c < 0x80 then
            codepoint, length = c, 1
        elseif c < 0xE0 then
            codepoint, length = (c % 0x20) * 0x40 + (text:byte(i + 1) % 0x40), 2
        elseif c < 0xF0 then
            codepoint, length = (c % 0x10) * 0x1000 + (text:byte(i + 1) % 0x40) * 0x40
                                + (text:byte(i + 2) % 0x40), 3
        else
            codepoint, length = (c % 0x08) * 0x40000 + (text:byte(i + 1) % 0x40) * 0x1000
                                + (text:byte(i + 2) % 0x40) * 0x40 + (text:byte(i + 3) % 0x40), 4
        end
        i = i + length
        if codepoint >= 0x10000 then
            codepoint = codepoint - 0x10000
            local high = 0xD800 + math.floor(codepoint / 0x400)
            local low = 0xDC00 + codepoint % 0x400
            out[#out + 1] = string.char(high % 256, math.floor(high / 256),
                                        low % 256, math.floor(low / 256))
        else
            out[#out + 1] = string.char(codepoint % 256, math.floor(codepoint / 256))
        end
    end
    return table.concat(out)
end

local BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

local function base64(data)
    local out = {}
    for i = 1, #data, 3 do
        local a, b, c = data:byte(i, i + 2)
        local n = a * 65536 + (b or 0) * 256 + (c or 0)
        local i1 = math.floor(n / 262144) % 64
        local i2 = math.floor(n / 4096) % 64
        local i3 = math.floor(n / 64) % 64
        local i4 = n % 64
        out[#out + 1] = BASE64:sub(i1 + 1, i1 + 1) .. BASE64:sub(i2 + 1, i2 + 1) ..
                        (b and BASE64:sub(i3 + 1, i3 + 1) or "=") ..
                        (c and BASE64:sub(i4 + 1, i4 + 1) or "=")
    end
    return table.concat(out)
end

local function psString(value)
    return "'" .. tostring(value):gsub("'", "''") .. "'"
end

local function runPowerShell(script)
    local body = "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\n" .. script
    local command = "powershell.exe -NoProfile -NonInteractive -STA -ExecutionPolicy Bypass " ..
                    "-WindowStyle Hidden -EncodedCommand " .. base64(utf16le(body))
    local pipe = io.popen(command)
    if not pipe then return "" end
    local output = pipe:read("*a") or ""
    pipe:close()
    return (output:gsub("^\239\187\191", ""))
end

local function windowsSaveClipboard(projectName)
    local script = [[
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  $data = [System.Windows.Forms.Clipboard]::GetDataObject()
  $hasPng = ($data -ne $null) -and $data.GetDataPresent('PNG')
  $hasImage = [System.Windows.Forms.Clipboard]::ContainsImage()
  if (-not ($hasPng -or $hasImage)) { 'NONE'; exit }
  $root = [Environment]::GetFolderPath('MyPictures')
  $dir = Join-Path (Join-Path $root 'DaVinci Resolve Clipboard Images') ]] .. psString(safeName(projectName)) .. [[

  [System.IO.Directory]::CreateDirectory($dir) | Out-Null
  $path = Join-Path $dir ]] .. psString(stampName()) .. [[

  if ($hasPng) {
    # 브라우저·오피스가 함께 올려두는 PNG를 먼저 써서 투명 배경을 살립니다.
    $stream = $data.GetData('PNG')
    $file = [System.IO.File]::Create($path)
    try { $stream.CopyTo($file) } finally { $file.Close() }
  } else {
    $image = [System.Windows.Forms.Clipboard]::GetImage()
    $image.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  }
  if ((Get-Item -LiteralPath $path).Length -gt 0) { "OK`t$path" } else { 'NONE' }
} catch {
  'ERR'
}
]]
    local output = runPowerShell(script)
    local path = output:match("OK\t([^\r\n]+)")
    if path then return path end
    if output:find("ERR", 1, true) then fail("클립보드 이미지를 저장하지 못했습니다.") end
    return nil
end

local function windowsAlert(message)
    runPowerShell([[
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
[void][System.Windows.Forms.MessageBox]::Show($owner, ]] .. psString(message) .. ", " ..
        psString(TITLE) .. [[, 'OK', 'Warning')
$owner.Dispose()
]])
end

local function windowsRemove(path)
    runPowerShell("Remove-Item -LiteralPath " .. psString(path) .. " -ErrorAction SilentlyContinue")
end

---------------------------------------------------------------------------
-- Windows 빠른 길: 윈도우 기능을 Lua에서 직접 호출 (FFI)
-- 다른 프로그램을 띄우지 않으므로 명령 창이 깜빡이지 않고 바로 끝납니다.
-- 이 길이 안 되면 위의 PowerShell 방식으로 넘어갑니다.
---------------------------------------------------------------------------

local WIN_DECLARATIONS = {
    "int OpenClipboard(void *hWndNewOwner);",
    "int CloseClipboard(void);",
    "void *GetClipboardData(unsigned int uFormat);",
    "int IsClipboardFormatAvailable(unsigned int format);",
    "unsigned int RegisterClipboardFormatW(const uint16_t *lpszFormat);",
    "void *GlobalLock(void *hMem);",
    "int GlobalUnlock(void *hMem);",
    "size_t GlobalSize(void *hMem);",
    "void Sleep(unsigned long dwMilliseconds);",
    "int MultiByteToWideChar(unsigned int CodePage, unsigned long dwFlags, const char *lpMultiByteStr, int cbMultiByte, uint16_t *lpWideCharStr, int cchWideChar);",
    "int WideCharToMultiByte(unsigned int CodePage, unsigned long dwFlags, const uint16_t *lpWideCharStr, int cchWideChar, char *lpMultiByteStr, int cbMultiByte, const char *lpDefaultChar, int *lpUsedDefaultChar);",
    "void *CreateFileW(const uint16_t *lpFileName, unsigned long dwDesiredAccess, unsigned long dwShareMode, void *lpSecurityAttributes, unsigned long dwCreationDisposition, unsigned long dwFlagsAndAttributes, void *hTemplateFile);",
    "int WriteFile(void *hFile, const void *lpBuffer, unsigned long nNumberOfBytesToWrite, unsigned long *lpNumberOfBytesWritten, void *lpOverlapped);",
    "int CloseHandle(void *hObject);",
    "int CreateDirectoryW(const uint16_t *lpPathName, void *lpSecurityAttributes);",
    "int DeleteFileW(const uint16_t *lpFileName);",
    "int MessageBoxW(void *hWnd, const uint16_t *lpText, const uint16_t *lpCaption, unsigned int uType);",
    "long SHGetFolderPathW(void *hwnd, int csidl, void *hToken, unsigned long dwFlags, uint16_t *pszPath);",
}

local CP_UTF8 = 65001
local CSIDL_MYPICTURES = 0x27
local CF_BITMAP, CF_DIB, CF_DIBV5 = 2, 8, 17
local PNG_SIGNATURE = "\137PNG\r\n\26\n"

-- 클립보드 메모리는 반올림된 크기라 PNG 뒤에 쓰레기 바이트가 붙을 수 있습니다.
-- 청크를 따라가서 IEND까지만 남깁니다.
local function trimPng(data)
    local position = 9
    while position + 7 <= #data do
        local b1, b2, b3, b4 = data:byte(position, position + 3)
        local length = ((b1 * 256 + b2) * 256 + b3) * 256 + b4
        local kind = data:sub(position + 4, position + 7)
        local nextPosition = position + 12 + length
        if kind == "IEND" then return data:sub(1, nextPosition - 1) end
        if nextPosition > #data + 1 then return data end
        position = nextPosition
    end
    return data
end

local winApiCache = nil

local function winApi()
    if winApiCache ~= nil then return winApiCache or nil end
    winApiCache = false
    if not IS_WINDOWS then return nil end
    local okFfi, ffi = pcall(require, "ffi")
    if not okFfi or not ffi then return nil end
    -- 다른 스크립트가 같은 선언을 먼저 했을 수 있어 하나씩 따로 시도합니다.
    for _, declaration in ipairs(WIN_DECLARATIONS) do pcall(ffi.cdef, declaration) end
    local okShell, shell32 = pcall(ffi.load, "shell32")
    local C = ffi.C

    local api = { ffi = ffi, C = C, shell32 = okShell and shell32 or nil }

    function api.wide(text)
        text = tostring(text)
        local count = C.MultiByteToWideChar(CP_UTF8, 0, text, #text, nil, 0)
        local buffer = ffi.new("uint16_t[?]", count + 1)
        if count > 0 then C.MultiByteToWideChar(CP_UTF8, 0, text, #text, buffer, count) end
        buffer[count] = 0
        return buffer
    end

    function api.narrow(wideText)
        local size = C.WideCharToMultiByte(CP_UTF8, 0, wideText, -1, nil, 0, nil, nil)
        if size <= 0 then return nil end
        local buffer = ffi.new("char[?]", size)
        C.WideCharToMultiByte(CP_UTF8, 0, wideText, -1, buffer, size, nil, nil)
        return ffi.string(buffer)
    end

    winApiCache = api
    return api
end

local function winPicturesFolder(api)
    if not api.shell32 then return nil end
    local buffer = api.ffi.new("uint16_t[520]")
    if api.shell32.SHGetFolderPathW(nil, CSIDL_MYPICTURES, nil, 0, buffer) ~= 0 then return nil end
    return api.narrow(buffer)
end

local function winWriteFile(api, path, data)
    local handle = api.C.CreateFileW(api.wide(path), 0x40000000, 0, nil, 2, 0x80, nil)
    if handle == nil or api.ffi.cast("intptr_t", handle) == -1 then return false end
    local written = api.ffi.new("unsigned long[1]")
    local ok = api.C.WriteFile(handle, data, #data, written, nil)
    api.C.CloseHandle(handle)
    return ok ~= 0 and tonumber(written[0]) == #data
end

-- 반환: "saved", 경로 / "none"(이미지 없음) / "fallback"(PowerShell로 넘김)
local function windowsSaveClipboardFast(api, projectName)
    local C, ffi = api.C, api.ffi

    local opened = false
    for _ = 1, 10 do
        if C.OpenClipboard(nil) ~= 0 then opened = true break end
        C.Sleep(30)
    end
    if not opened then return "fallback" end

    local data, hasBitmap = nil, false
    local ok = pcall(function()
        local pngFormat = C.RegisterClipboardFormatW(api.wide("PNG"))
        if pngFormat ~= 0 and C.IsClipboardFormatAvailable(pngFormat) ~= 0 then
            local handle = C.GetClipboardData(pngFormat)
            if handle ~= nil then
                local size = tonumber(C.GlobalSize(handle))
                local pointer = C.GlobalLock(handle)
                if pointer ~= nil then
                    if size and size > 0 then data = ffi.string(pointer, size) end
                    C.GlobalUnlock(handle)
                end
            end
        end
        hasBitmap = C.IsClipboardFormatAvailable(CF_DIBV5) ~= 0
                 or C.IsClipboardFormatAvailable(CF_DIB) ~= 0
                 or C.IsClipboardFormatAvailable(CF_BITMAP) ~= 0
    end)
    C.CloseClipboard()
    if not ok then return "fallback" end

    if not (data and data:sub(1, 8) == PNG_SIGNATURE) then
        return hasBitmap and "fallback" or "none"
    end
    data = trimPng(data)

    local pictures = winPicturesFolder(api)
    if not pictures then return "fallback" end
    local root = pictures .. "\\DaVinci Resolve Clipboard Images"
    local folder = root .. "\\" .. safeName(projectName)
    C.CreateDirectoryW(api.wide(root), nil)
    C.CreateDirectoryW(api.wide(folder), nil)
    local path = folder .. "\\" .. stampName()
    if not winWriteFile(api, path, data) then return "fallback" end
    return "saved", path
end

---------------------------------------------------------------------------
-- 공통: 리졸브에 넣기
---------------------------------------------------------------------------

local function saveClipboard(projectName)
    if not IS_WINDOWS then return macSaveClipboard(projectName) end
    local api = winApi()
    if api then
        local ok, status, path = pcall(windowsSaveClipboardFast, api, projectName)
        if ok and status == "saved" then return path end
        if ok and status == "none" then return nil end
    end
    return windowsSaveClipboard(projectName)
end

local function removeFile(path)
    if not IS_WINDOWS then os.remove(path) return end
    local api = winApi()
    if api and pcall(function() api.C.DeleteFileW(api.wide(path)) end) then return end
    windowsRemove(path)
end

local function alert(message)
    print("[실패] " .. tostring(message))
    if not IS_WINDOWS then macAlert(message) return end
    local api = winApi()
    -- MB_OK | MB_ICONWARNING | MB_TASKMODAL | MB_SETFOREGROUND | MB_TOPMOST
    local shown = api and pcall(function()
        api.C.MessageBoxW(nil, api.wide(message), api.wide(TITLE), 0x30 + 0x2000 + 0x10000 + 0x40000)
    end)
    if not shown then windowsAlert(message) end
end

local function timecodeFrames(timecode, fps)
    local hh, mm, ss, separator, ff =
        tostring(timecode or ""):match("^(%d+):(%d+):(%d+)([:;])(%d+)$")
    if not hh then return nil end
    hh, mm, ss, ff = tonumber(hh), tonumber(mm), tonumber(ss), tonumber(ff)
    local nominal = math.floor(fps + 0.5)
    local frames = (hh * 3600 + mm * 60 + ss) * nominal + ff
    if separator == ";" and (nominal == 30 or nominal == 60) then
        local drop = nominal == 60 and 4 or 2
        local minutes = hh * 60 + mm
        frames = frames - drop * (minutes - math.floor(minutes / 10))
    end
    return frames
end

local function trackIsFree(timeline, index, rangeStart, rangeEnd)
    local okLocked, locked = pcall(function() return timeline:GetIsTrackLocked("video", index) end)
    if okLocked and locked then return false end
    local okEnabled, enabled = pcall(function() return timeline:GetIsTrackEnabled("video", index) end)
    if okEnabled and enabled == false then return false end
    for _, item in ipairs(objects(timeline:GetItemListInTrack("video", index))) do
        local itemStart, itemEnd = item:GetStart(), item:GetEnd()
        if rangeStart < itemEnd and rangeEnd > itemStart then return false end
    end
    return true
end

local function editPlacement(timeline, project)
    local fps = tonumber(timeline:GetSetting("timelineFrameRate")) or
                tonumber(project:GetSetting("timelineFrameRate")) or 24
    local current = timecodeFrames(timeline:GetCurrentTimecode(), fps)
    local first = timecodeFrames(timeline:GetStartTimecode(), fps)
    if not current or not first then fail("재생헤드 위치를 읽지 못했습니다.") end
    local record = timeline:GetStartFrame() + current - first
    local duration = math.max(1, math.floor(fps * STILL_SECONDS + 0.5))
    local count = tonumber(timeline:GetTrackCount("video")) or 0
    for index = 1, count do
        if trackIsFree(timeline, index, record, record + duration) then
            return record, duration, index, false
        end
    end
    return record, duration, count + 1, true
end

local function importToBin(mediaPool, filePath)
    local root = mediaPool:GetRootFolder()
    local previous = mediaPool:GetCurrentFolder()
    local target = nil
    for _, folder in ipairs(objects(root:GetSubFolderList())) do
        local ok, name = pcall(function() return folder:GetName() end)
        if ok and name == BIN_NAME then target = folder break end
    end
    if not target then target = mediaPool:AddSubFolder(root, BIN_NAME) end
    if target then mediaPool:SetCurrentFolder(target) end
    local imported = objects(mediaPool:ImportMedia({ filePath }))
    if previous then mediaPool:SetCurrentFolder(previous) end
    if #imported == 0 then fail("미디어 풀로 가져오지 못했습니다.") end
    return imported[1]
end

local function insertOnEdit(project, mediaPool, item)
    local timeline = project:GetCurrentTimeline()
    if not timeline then fail("타임라인을 먼저 열어주세요.") end
    local record, duration, track, needsNew = editPlacement(timeline, project)
    if needsNew and not timeline:AddTrack("video") then
        fail("새 비디오 트랙을 만들지 못했습니다.")
    end
    local placed = mediaPool:AppendToTimeline({{
        mediaPoolItem = item,
        startFrame = 0,
        endFrame = duration - 1,
        mediaType = 1,
        trackIndex = track,
        recordFrame = record,
    }})
    if not placed or next(placed) == nil then fail("타임라인에 넣지 못했습니다.") end
    return "V" .. track .. " 재생헤드에 넣었습니다."
end

local function insertOnFusion(resolveApp, item)
    local fusionApp = resolveApp:Fusion()
    local comp = fusionApp and fusionApp.CurrentComp
    if not comp then fail("Fusion 컴포지션을 먼저 열어주세요.") end
    comp:Lock()
    comp:StartUndo(TITLE)
    local ok, err = pcall(function()
        local tool = comp:AddTool("MediaIn", -32768, -32768)
        if not tool then error("MediaIn 노드를 만들지 못했습니다.", 0) end
        tool:SetInput("MediaSource", "MediaPool")
        tool:SetInput("MediaID", item:GetMediaId())
    end)
    comp:EndUndo(true)
    comp:Unlock()
    if not ok then fail(err) end
    return "Fusion에 MediaIn을 만들었습니다."
end

local function getResolve()
    if resolve then return resolve end
    if Resolve then return Resolve() end
    if app and app.GetResolve then return app:GetResolve() end
    if bmd and bmd.scriptapp then return bmd.scriptapp("Resolve") end
    return nil
end

local function main()
    local resolveApp = getResolve()
    if not resolveApp then fail("DaVinci Resolve에 연결하지 못했습니다.") end
    local project = resolveApp:GetProjectManager():GetCurrentProject()
    if not project then fail("열려 있는 프로젝트가 없습니다.") end
    local page = tostring(resolveApp:GetCurrentPage() or "")
    if page ~= "edit" and page ~= "cut" and page ~= "fusion" then
        fail("Edit 또는 Fusion 페이지에서 실행해 주세요.")
    end

    local filePath = saveClipboard(project:GetName())
    if not filePath then fail("클립보드에 이미지가 없습니다.") end

    local mediaPool = project:GetMediaPool()
    local item = importToBin(mediaPool, filePath)
    local ok, result = pcall(function()
        if page == "fusion" then return insertOnFusion(resolveApp, item) end
        return insertOnEdit(project, mediaPool, item)
    end)
    if not ok then
        pcall(function() mediaPool:DeleteClips({ item }) end)
        removeFile(filePath)
        fail(result)
    end
    return result
end

if BULHA_DRY_RUN then
    return {
        IS_WINDOWS = IS_WINDOWS,
        getResolve = getResolve,
        saveClipboard = saveClipboard,
        editPlacement = editPlacement,
        objects = objects,
        safeName = safeName,
        utf16le = utf16le,
        base64 = base64,
        psString = psString,
        trimPng = trimPng,
        WIN_DECLARATIONS = WIN_DECLARATIONS,
        windowsSaveClipboardScript = function(projectName)
            local captured
            local original = runPowerShell
            runPowerShell = function(script) captured = script return "" end
            pcall(windowsSaveClipboard, projectName)
            runPowerShell = original
            return captured
        end,
    }
end

local ok, result = pcall(main)
if ok then
    print("[완료] " .. tostring(result))
else
    alert(result)
end
