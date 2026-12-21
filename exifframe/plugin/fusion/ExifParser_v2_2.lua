-- ============================================================
-- ExifParser for DaVinci Resolve / Fusion
-- Version: 2.2
--
-- Reference layout:
--   TextLeft  : ISO · focal length · aperture · shutter
--   TextDate  : capture date/time (optional)
--   TextRight : camera make + model
--   TextLens  : lens model (optional)
--   CameraLogo: transparent brand PNG Loader (optional)
--   TextLogo  : brand-name fallback Text+ (optional)
--
-- If TextDate or TextLens does not exist, the value is appended to
-- TextLeft or TextRight on a second line. This keeps older two-node
-- macros compatible.
-- ============================================================

local M = {}

local CONFIG = {
    mediaNodeName    = "MediaIn1",
    settingsNodeName = "TextLeft",
    cameraNodeName   = "TextRight",
    dateNodeName     = "TextDate", -- optional
    lensNodeName     = "TextLens", -- optional
    logoNodeName     = "CameraLogo", -- optional Loader
    logoMergeName    = "LogoMerge",  -- optional Merge for CameraLogo
    textLogoNodeName = "TextLogo",   -- optional Text+ fallback
    textLogoMergeName = "TextLogoMerge", -- optional Merge for TextLogo

    -- Store transparent PNG files in this Fusion path. The README lists
    -- the expected filenames. Absolute paths also work.
    logoDirectory = "Scripts:/ExifParser/logos",

    -- Reading a RAW file into a Lua string can consume a lot of memory.
    -- This guard prevents an unexpectedly large source from freezing Fusion.
    maxFileSizeMB = 512,
}

local MAX_IFD_ENTRIES = 4096
local MAX_IFD_DEPTH = 8
local MAX_BOX_DEPTH = 12

-- Ordered from more specific names to more general manufacturers.
-- Detection uses plain, case-insensitive substring matching.
local BRAND_RULES = {
    { key = "pentax",       label = "PENTAX",       file = "pentax.png",       terms = {"PENTAX"} },
    { key = "om-system",    label = "OM SYSTEM",    file = "om-system.png",    terms = {"OM DIGITAL", "OM SYSTEM"} },
    { key = "fujifilm",     label = "FUJIFILM",     file = "fujifilm.png",     terms = {"FUJIFILM", "FUJI PHOTO FILM"} },
    { key = "blackmagic",   label = "BLACKMAGIC",   file = "blackmagic.png",   terms = {"BLACKMAGIC"} },
    { key = "hasselblad",   label = "HASSELBLAD",   file = "hasselblad.png",   terms = {"HASSELBLAD"} },
    { key = "panasonic",    label = "PANASONIC",    file = "panasonic.png",    terms = {"PANASONIC"} },
    { key = "olympus",      label = "OLYMPUS",      file = "olympus.png",      terms = {"OLYMPUS"} },
    { key = "phase-one",    label = "PHASE ONE",    file = "phase-one.png",    terms = {"PHASE ONE"} },
    { key = "leica",        label = "LEICA",        file = "leica.png",        terms = {"LEICA"} },
    { key = "nikon",        label = "NIKON",        file = "nikon.png",        terms = {"NIKON"} },
    { key = "canon",        label = "CANON",        file = "canon.png",        terms = {"CANON"} },
    { key = "sony",         label = "SONY",         file = "sony.png",         terms = {"SONY"} },
    { key = "ricoh",        label = "RICOH",        file = "ricoh.png",        terms = {"RICOH"} },
    { key = "sigma",        label = "SIGMA",        file = "sigma.png",        terms = {"SIGMA"} },
    { key = "samsung",      label = "SAMSUNG",      file = "samsung.png",      terms = {"SAMSUNG"} },
    { key = "apple",        label = "APPLE",        file = "apple.png",        terms = {"APPLE"} },
    { key = "google",       label = "GOOGLE",       file = "google.png",       terms = {"GOOGLE"} },
    { key = "dji",          label = "DJI",          file = "dji.png",          terms = {"DJI"} },
    { key = "gopro",        label = "GOPRO",        file = "gopro.png",        terms = {"GOPRO"} },
}

-- ------------------------------------------------------------
-- General helpers
-- ------------------------------------------------------------

local function trim(value)
    if value == nil then return "" end
    return tostring(value):match("^%s*(.-)%s*$") or ""
end

local function hasRange(data, pos, size)
    return type(pos) == "number"
       and type(size) == "number"
       and pos >= 1
       and size >= 0
       and pos + size - 1 <= #data
end

local function byte(data, pos)
    if not hasRange(data, pos, 1) then return nil end
    return string.byte(data, pos)
end

local function u16le(data, pos)
    local a, b = byte(data, pos), byte(data, pos + 1)
    if not a or not b then return nil end
    return a + b * 256
end

local function u16be(data, pos)
    local a, b = byte(data, pos), byte(data, pos + 1)
    if not a or not b then return nil end
    return a * 256 + b
end

local function u32le(data, pos)
    local a, b = u16le(data, pos), u16le(data, pos + 2)
    if not a or not b then return nil end
    return a + b * 65536
end

local function u32be(data, pos)
    local a, b = u16be(data, pos), u16be(data, pos + 2)
    if not a or not b then return nil end
    return a * 65536 + b
end

local function u64be(data, pos)
    local high, low = u32be(data, pos), u32be(data, pos + 4)
    if not high or not low then return nil end
    return high * 4294967296 + low
end

local function mergeMissing(target, source)
    if not source then return end
    for key, value in pairs(source) do
        if target[key] == nil then target[key] = value end
    end
end

local function isEmpty(tbl)
    return not tbl or next(tbl) == nil
end

function M.detectBrand(make, model)
    local searchText = (trim(make) .. " " .. trim(model)):upper()
    for _, rule in ipairs(BRAND_RULES) do
        for _, term in ipairs(rule.terms) do
            if searchText:find(term, 1, true) then
                return {
                    key = rule.key,
                    label = rule.label,
                    file = rule.file,
                }
            end
        end
    end
    return nil
end

-- ------------------------------------------------------------
-- TIFF / EXIF parser
-- ------------------------------------------------------------

local TARGET_TAGS = {
    [0x010F] = "Make",
    [0x0110] = "Model",
    [0x0132] = "DateTime",
    [0x829A] = "ExposureTime",
    [0x829D] = "FNumber",
    [0x8769] = "_ExifIFDPtr",
    [0x8827] = "ISO",
    [0x9003] = "DateTimeOriginal",
    [0x9004] = "DateTimeDigitized",
    [0x920A] = "FocalLength",
    [0xA434] = "LensModel",
}

local TYPE_SIZE = {
    [1] = 1, -- BYTE
    [2] = 1, -- ASCII
    [3] = 2, -- SHORT
    [4] = 4, -- LONG
    [5] = 8, -- RATIONAL
    [6] = 1, -- SBYTE
    [7] = 1, -- UNDEFINED
    [8] = 2, -- SSHORT
    [9] = 4, -- SLONG
    [10] = 8, -- SRATIONAL
    [11] = 4, -- FLOAT
    [12] = 8, -- DOUBLE
}

local function parseIFD(data, tiffBase, ifdOffset, isLE, state, depth)
    local result = {}
    depth = depth or 0
    state = state or { visited = {} }

    if depth > MAX_IFD_DEPTH or type(ifdOffset) ~= "number" or ifdOffset < 0 then
        return result
    end

    local visitKey = tostring(tiffBase) .. ":" .. tostring(ifdOffset)
    if state.visited[visitKey] then return result end
    state.visited[visitKey] = true

    local u16 = isLE and u16le or u16be
    local u32 = isLE and u32le or u32be
    local pos = tiffBase + ifdOffset
    local entryCount = u16(data, pos)
    if not entryCount then return result end
    entryCount = math.min(entryCount, MAX_IFD_ENTRIES)
    pos = pos + 2

    for _ = 1, entryCount do
        if not hasRange(data, pos, 12) then break end

        local tag = u16(data, pos)
        local valueType = u16(data, pos + 2)
        local count = u32(data, pos + 4)
        local typeSize = valueType and TYPE_SIZE[valueType] or nil
        local name = tag and TARGET_TAGS[tag] or nil

        if name and typeSize and count and count > 0 then
            local maxCount = math.floor(#data / typeSize)
            if count <= maxCount then
                local valueSize = typeSize * count
                local valuePos = pos + 8

                if valueSize > 4 then
                    local externalOffset = u32(data, valuePos)
                    valuePos = externalOffset and (tiffBase + externalOffset) or nil
                end

                if valuePos and hasRange(data, valuePos, valueSize) then
                    local value

                    if valueType == 2 then
                        value = data:sub(valuePos, valuePos + count - 1)
                            :gsub("%z", "")
                            :match("^%s*(.-)%s*$")
                    elseif valueType == 3 then
                        value = u16(data, valuePos)
                    elseif valueType == 4 then
                        value = u32(data, valuePos)
                    elseif valueType == 5 then
                        local numerator = u32(data, valuePos)
                        local denominator = u32(data, valuePos + 4)
                        if numerator and denominator and denominator ~= 0 then
                            value = numerator / denominator
                        end
                    end

                    if name == "_ExifIFDPtr" and type(value) == "number" then
                        local sub = parseIFD(
                            data,
                            tiffBase,
                            value,
                            isLE,
                            state,
                            depth + 1
                        )
                        mergeMissing(result, sub)
                    elseif value ~= nil and name ~= "_ExifIFDPtr" then
                        result[name] = value
                    end
                end
            end
        end

        pos = pos + 12
    end

    return result
end

local function parseTIFF(data, base)
    base = base or 1
    if not hasRange(data, base, 8) then return nil end

    local first, second = byte(data, base), byte(data, base + 1)
    local isLE

    if first == 0x49 and second == 0x49 then
        isLE = true
    elseif first == 0x4D and second == 0x4D then
        isLE = false
    else
        return nil
    end

    local u32 = isLE and u32le or u32be
    local firstIFDOffset = u32(data, base + 4)
    if not firstIFDOffset then return nil end

    local result = parseIFD(data, base, firstIFDOffset, isLE)
    return isEmpty(result) and nil or result
end

-- ------------------------------------------------------------
-- JPEG parser
-- ------------------------------------------------------------

local function isStandaloneJPEGMarker(marker)
    return marker == 0x01
        or marker == 0xD8
        or marker == 0xD9
        or (marker >= 0xD0 and marker <= 0xD7)
end

local function parseJPEG(data, startPos, endPos)
    startPos = startPos or 1
    endPos = math.min(endPos or #data, #data)

    if byte(data, startPos) ~= 0xFF or byte(data, startPos + 1) ~= 0xD8 then
        return nil
    end

    -- Skip SOI. It is a standalone marker and has no length field.
    local pos = startPos + 2

    while pos <= endPos - 1 do
        if byte(data, pos) ~= 0xFF then
            pos = pos + 1
        else
            -- JPEG permits fill bytes (FF FF ... marker).
            while pos <= endPos and byte(data, pos + 1) == 0xFF do
                pos = pos + 1
            end

            local marker = byte(data, pos + 1)
            if not marker then break end

            if marker == 0xDA or marker == 0xD9 then
                -- Start of scan / end of image: metadata segments are finished.
                break
            elseif isStandaloneJPEGMarker(marker) then
                pos = pos + 2
            else
                local segmentLength = u16be(data, pos + 2)
                if not segmentLength or segmentLength < 2 then break end

                local segmentEnd = pos + 1 + segmentLength
                if segmentEnd > endPos then break end

                if marker == 0xE1
                    and hasRange(data, pos + 4, 6)
                    and data:sub(pos + 4, pos + 9) == "Exif\0\0"
                then
                    local result = parseTIFF(data, pos + 10)
                    if result then return result end
                end

                pos = pos + 2 + segmentLength
            end
        end
    end

    return nil
end

-- ------------------------------------------------------------
-- Fujifilm RAF parser
-- ------------------------------------------------------------

local function parseRAF(data)
    if not data:sub(1, 16):find("FUJIFILM", 1, true) then return nil end

    local limit = math.min(#data, 2 * 1024 * 1024)
    local searchFrom = 1

    while searchFrom <= limit do
        local jpegStart = data:find("\255\216\255", searchFrom, true)
        if not jpegStart or jpegStart > limit then break end

        local result = parseJPEG(data, jpegStart, #data)
        if result then return result end
        searchFrom = jpegStart + 3
    end

    return nil
end

-- ------------------------------------------------------------
-- Canon CR3 parser (ISO Base Media File Format)
-- ------------------------------------------------------------

local function parseCR3(data)
    if #data < 12 or data:sub(5, 8) ~= "ftyp" then return nil end

    local merged = {}

    local function scanBoxes(startPos, endPos, depth)
        if depth > MAX_BOX_DEPTH then return end

        local pos = startPos
        while pos <= endPos - 7 do
            local size32 = u32be(data, pos)
            local boxType = hasRange(data, pos + 4, 4)
                and data:sub(pos + 4, pos + 7)
                or nil
            if not size32 or not boxType then break end

            local boxSize = size32
            local headerSize = 8

            if size32 == 1 then
                boxSize = u64be(data, pos + 8)
                headerSize = 16
            elseif size32 == 0 then
                boxSize = endPos - pos + 1
            end

            if not boxSize or boxSize < headerSize then break end

            local boxEnd = pos + boxSize - 1
            if boxEnd > endPos or boxEnd > #data then break end

            local payloadStart = pos + headerSize

            if boxType == "CMT1" or boxType == "CMT2" then
                mergeMissing(merged, parseTIFF(data, payloadStart))
            elseif boxType == "moov" then
                scanBoxes(payloadStart, boxEnd, depth + 1)
            elseif boxType == "uuid" and boxSize >= headerSize + 16 then
                -- A Canon CR3 commonly stores CMT1/CMT2 inside a Canon UUID box.
                -- Skip the 16-byte UUID value before walking its child boxes.
                scanBoxes(payloadStart + 16, boxEnd, depth + 1)
            end

            pos = pos + boxSize
        end
    end

    scanBoxes(1, #data, 0)
    return isEmpty(merged) and nil or merged
end

-- ------------------------------------------------------------
-- Public parser API
-- ------------------------------------------------------------

local TIFF_BASED_EXTENSIONS = {
    dng = true,
    cr2 = true,
    nef = true,
    nrw = true,
    arw = true,
    sr2 = true,
    srf = true,
    orf = true,
    rw2 = true,
    pef = true,
    srw = true,
    ["3fr"] = true,
    fff = true,
    rwl = true,
    gpr = true,
    erf = true,
    kdc = true,
    dcr = true,
    mef = true,
    mos = true,
    raw = true,
}

function M.parseData(data, extension)
    if not data or #data < 12 then return nil, "파일 읽기 실패 또는 빈 파일" end
    extension = trim(extension):lower():gsub("^%.", "")
    local result

    if extension == "jpg" or extension == "jpeg" then
        result = parseJPEG(data)
    elseif extension == "cr3" then
        result = parseCR3(data)
    elseif extension == "raf" then
        result = parseRAF(data)
    elseif TIFF_BASED_EXTENSIONS[extension] then
        result = parseTIFF(data, 1)
    else
        -- Signature-based fallback for files with an unusual/missing extension.
        if byte(data, 1) == 0xFF and byte(data, 2) == 0xD8 then
            result = parseJPEG(data)
        elseif data:sub(5, 8) == "ftyp" then
            result = parseCR3(data)
        elseif data:sub(1, 16):find("FUJIFILM", 1, true) then
            result = parseRAF(data)
        elseif (byte(data, 1) == 0x49 and byte(data, 2) == 0x49)
            or (byte(data, 1) == 0x4D and byte(data, 2) == 0x4D)
        then
            result = parseTIFF(data, 1)
        end
    end

    if isEmpty(result) then
        return nil, "지원되는 EXIF를 찾지 못했습니다. (" .. extension .. ")"
    end

    return result
end

function M.parse(path)
    if not path or path == "" then return nil, "파일 경로가 비어 있습니다." end

    local file, openError = io.open(path, "rb")
    if not file then
        return nil, "파일 열기 실패: " .. path .. " (" .. tostring(openError or "?") .. ")"
    end

    local fileSize = file:seek("end")
    file:seek("set", 0)

    local maxBytes = (CONFIG.maxFileSizeMB or 512) * 1024 * 1024
    if fileSize and fileSize > maxBytes then
        file:close()
        return nil, string.format(
            "파일이 너무 큽니다: %.1fMB (제한 %dMB)",
            fileSize / 1024 / 1024,
            CONFIG.maxFileSizeMB or 512
        )
    end

    local data = file:read("*a")
    file:close()

    local extension = path:lower():match("%.([^%.\\/]+)$") or ""
    return M.parseData(data, extension)
end

-- ------------------------------------------------------------
-- Display formatting
-- ------------------------------------------------------------

local function formatNumber(value, decimals)
    local rounded = math.floor(value + 0.5)
    if math.abs(value - rounded) < 0.001 then return tostring(rounded) end
    return string.format("%." .. tostring(decimals or 1) .. "f", value)
end

function M.formatISO(value)
    if not value then return "-" end
    return "ISO" .. formatNumber(value, 0)
end

function M.formatFocalLength(value)
    if not value then return "-" end
    return formatNumber(value, 1) .. "mm"
end

function M.formatAperture(value)
    if not value then return "-" end
    return "F" .. formatNumber(value, 1)
end

function M.formatShutter(value)
    if not value or value <= 0 then return "-" end

    if value >= 0.5 then
        return formatNumber(value, 1) .. "s"
    end

    return string.format("1/%ds", math.floor(1 / value + 0.5))
end

function M.formatDate(value)
    value = trim(value)
    if value == "" then return "" end

    local year, month, day, rest =
        value:match("^(%d%d%d%d):(%d%d):(%d%d)%s*(.*)$")

    if year then
        local date = year .. "/" .. month .. "/" .. day
        return rest ~= "" and (date .. " " .. rest) or date
    end

    return value
end

-- ------------------------------------------------------------
-- Resolve / Fusion media path lookup
-- ------------------------------------------------------------

local function normalizePath(path)
    path = trim(path)
    if path == "" then return nil end

    if FuPLATFORM_MAC and path:match("^[A-Za-z]:[/\\]") then
        local relative = path:match("[/\\]Users[/\\][^/\\]+[/\\](.+)$")
        local homePath = os.getenv("HOME") or ""
        if relative and homePath ~= "" then
            return homePath .. "/" .. relative:gsub("\\", "/")
        end
    end

    if FuPLATFORM_WINDOWS and path:match("^/Users/") then
        local relative = path:match("^/Users/[^/]+/(.+)$")
        local homePath = os.getenv("USERPROFILE") or ""
        if relative and homePath ~= "" then
            return homePath .. "\\" .. relative:gsub("/", "\\")
        end
    end

    return path
end

local function basename(path)
    return (path or ""):match("([^/\\]+)$") or ""
end

local function searchMediaPool(folder, mediaId, mediaName)
    if not folder then return nil end

    local clips = folder:GetClipList() or {}
    for _, clip in ipairs(clips) do
        local clipPath = clip:GetClipProperty("File Path") or ""
        local clipName = clip:GetClipProperty("Clip Name") or ""
        local fileName = basename(clipPath)

        local matched =
            (mediaName ~= "" and fileName == mediaName)
            or (mediaName ~= "" and clipName == mediaName)
            or (mediaName ~= "" and clipPath:find(mediaName, 1, true))
            or (mediaId ~= "" and clipPath:find(mediaId, 1, true))

        if matched and clipPath ~= "" then
            return normalizePath(clipPath)
        end
    end

    local subFolders = folder:GetSubFolderList() or {}
    for _, subFolder in ipairs(subFolders) do
        local result = searchMediaPool(subFolder, mediaId, mediaName)
        if result then return result end
    end

    return nil
end

local function mediaPoolItemPath(item)
    if not item then return nil end
    local path = item:GetClipProperty("File Path")
    return path and path ~= "" and normalizePath(path) or nil
end

local function getFilePath(currentComp, mediaNode)
    local mediaId, mediaName = "", ""

    local dataOK, mediaProps = pcall(function()
        return mediaNode:GetData("MediaProps")
    end)

    if dataOK and mediaProps then
        if mediaProps.MEDIA_PATH and mediaProps.MEDIA_PATH ~= "" then
            return normalizePath(mediaProps.MEDIA_PATH)
        end
        mediaId = mediaProps.MEDIA_ID or ""
        mediaName = mediaProps.MEDIA_NAME or ""
    end

    local resolveOK, resolveApp = pcall(function() return Resolve() end)
    if resolveOK and resolveApp then
        local projectManager = resolveApp:GetProjectManager()
        local project = projectManager and projectManager:GetCurrentProject()
        local mediaPool = project and project:GetMediaPool()

        if mediaPool then
            local found = searchMediaPool(
                mediaPool:GetRootFolder(),
                mediaId,
                mediaName
            )
            if found then return found end
        end

        local timeline = project and project:GetCurrentTimeline()
        if timeline then
            -- Resolve exposes the item under the playhead directly.
            local itemOK, currentItem = pcall(function()
                return timeline:GetCurrentVideoItem()
            end)
            if itemOK and currentItem then
                local path = mediaPoolItemPath(currentItem:GetMediaPoolItem())
                if path then return path end
            end
        end
    end

    local outputOK, outputValue = pcall(function()
        return mediaNode.Output:GetValue(currentComp.CurrentTime)
    end)

    if outputOK and outputValue and outputValue.Metadata then
        local metadata = outputValue.Metadata
        local path = metadata.Filename
            or metadata["File Path"]
            or metadata.ClipFilePath
        if path and path ~= "" then return normalizePath(path) end
    end

    return nil
end

-- ------------------------------------------------------------
-- Text injection
-- ------------------------------------------------------------

local function setStyledText(node, value, currentTime)
    if not node then return true end

    local ok = pcall(function() node.StyledText = value end)
    if ok then return true end

    return pcall(function()
        node:SetInput("StyledText", value, currentTime)
    end)
end

local function cameraName(make, model)
    make, model = trim(make), trim(model)

    -- Remove the make only when the model actually starts with the same text.
    -- Plain substring operations avoid Lua pattern-character problems.
    if make ~= ""
        and model:sub(1, #make):lower() == make:lower()
    then
        model = trim(model:sub(#make + 1))
    end

    return trim(make .. " " .. model)
end

local function isAbsolutePath(path)
    return path:match("^/")
        or path:match("^\\\\")
        or path:match("^[A-Za-z]:[/\\]")
end

local function mapFusionPath(currentComp, path)
    if not path or path == "" or isAbsolutePath(path) then return path end

    local function tryMap(candidate)
        if candidate and candidate.MapPath then
            local ok, mapped = pcall(function()
                return candidate:MapPath(path)
            end)
            if ok and mapped and mapped ~= "" and mapped ~= path then
                return mapped
            end
        end
        return nil
    end

    return tryMap(currentComp)
        or tryMap(fu)
        or tryMap(fusion)
        or path
end

local function joinPath(directory, filename)
    if not directory or directory == "" then return filename end
    local separator = directory:find("\\", 1, true) and "\\" or "/"
    directory = directory:gsub("[/\\]+$", "")
    return directory .. separator .. filename
end

local function fileExists(path)
    if not path or path == "" then return false end
    local file = io.open(path, "rb")
    if not file then return false end
    file:close()
    return true
end

local function setNodeInput(node, inputName, value, currentTime)
    if not node then return false end

    local assigned = pcall(function()
        node[inputName] = value
    end)
    if assigned then return true end

    return pcall(function()
        node:SetInput(inputName, value, currentTime)
    end)
end

local function applyBrandLogo(
    currentComp,
    exif,
    logoNode,
    logoMerge,
    textLogoNode,
    textLogoMerge
)
    local brand = M.detectBrand(exif.Make, exif.Model)
    local logoPath
    local logoApplied = false

    if brand and logoNode then
        local mappedDirectory = mapFusionPath(currentComp, CONFIG.logoDirectory)
        logoPath = joinPath(mappedDirectory, brand.file)

        if fileExists(logoPath) then
            logoApplied = setNodeInput(
                logoNode,
                "Clip",
                logoPath,
                currentComp.CurrentTime
            )
        end
    end

    -- LogoMerge is optional, but recommended. It prevents a previous logo
    -- from remaining visible when the next photo has no matching asset.
    setNodeInput(logoMerge, "Blend", logoApplied and 1 or 0, currentComp.CurrentTime)

    if textLogoNode then
        setStyledText(
            textLogoNode,
            (brand and not logoApplied) and brand.label or "",
            currentComp.CurrentTime
        )
    end
    setNodeInput(
        textLogoMerge,
        "Blend",
        (brand and not logoApplied) and 1 or 0,
        currentComp.CurrentTime
    )

    return {
        key = brand and brand.key or "",
        label = brand and brand.label or "",
        path = logoPath or "",
        applied = logoApplied,
        fallback = brand ~= nil and not logoApplied,
    }
end

function M.apply(currentComp)
    local c = currentComp
        or comp
        or (fu and fu:GetCurrentComp())
        or (fusion and fusion:GetCurrentComp())

    if not c then return nil, "활성 Fusion 컴포지션이 없습니다." end

    local mediaNode = c:FindTool(CONFIG.mediaNodeName)
    local settingsNode = c:FindTool(CONFIG.settingsNodeName)
    local cameraNode = c:FindTool(CONFIG.cameraNodeName)
    local dateNode = c:FindTool(CONFIG.dateNodeName)
    local lensNode = c:FindTool(CONFIG.lensNodeName)
    local logoNode = c:FindTool(CONFIG.logoNodeName)
    local logoMerge = c:FindTool(CONFIG.logoMergeName)
    local textLogoNode = c:FindTool(CONFIG.textLogoNodeName)
    local textLogoMerge = c:FindTool(CONFIG.textLogoMergeName)

    if not mediaNode then
        return nil, CONFIG.mediaNodeName .. " 노드를 찾지 못했습니다."
    end
    if not settingsNode and not cameraNode then
        return nil, "TextLeft / TextRight 노드를 찾지 못했습니다."
    end

    local filePath = getFilePath(c, mediaNode)
    if not filePath then return nil, "원본 파일 경로를 찾지 못했습니다." end

    local exif, parseError = M.parse(filePath)
    if not exif then return nil, parseError end

    local settings = table.concat({
        M.formatISO(exif.ISO),
        M.formatFocalLength(exif.FocalLength),
        M.formatAperture(exif.FNumber),
        M.formatShutter(exif.ExposureTime),
    }, "  ")

    local dateText = M.formatDate(
        exif.DateTimeOriginal
        or exif.DateTimeDigitized
        or exif.DateTime
    )
    local cameraText = cameraName(exif.Make, exif.Model)
    local lensText = trim(exif.LensModel)

    local settingsOutput = settings
    if not dateNode and dateText ~= "" then
        settingsOutput = settingsOutput .. "\n" .. dateText
    end

    local cameraOutput = cameraText
    if not lensNode and lensText ~= "" then
        cameraOutput = cameraOutput .. "\n" .. lensText
    end

    setStyledText(settingsNode, settingsOutput, c.CurrentTime)
    setStyledText(cameraNode, cameraOutput, c.CurrentTime)
    setStyledText(dateNode, dateText, c.CurrentTime)
    setStyledText(lensNode, lensText, c.CurrentTime)
    local logoResult = applyBrandLogo(
        c,
        exif,
        logoNode,
        logoMerge,
        textLogoNode,
        textLogoMerge
    )

    return {
        path = filePath,
        exif = exif,
        settings = settings,
        date = dateText,
        camera = cameraText,
        lens = lensText,
        brand = logoResult.key,
        logo = logoResult,
    }
end

function M.main()
    local result, errorMessage = M.apply()
    if not result then
        print("▶ EXIF 오류: " .. tostring(errorMessage or "?"))
        return nil
    end

    print("▶ EXIF 적용 완료")
    print("   설정: " .. result.settings)
    print("   날짜: " .. result.date)
    print("   카메라: " .. result.camera)
    print("   렌즈: " .. result.lens)
    if result.logo.applied then
        print("   로고: " .. result.logo.path)
    elseif result.logo.fallback then
        print("   로고: PNG 없음, 텍스트 폴백 (" .. result.logo.label .. ")")
    else
        print("   로고: 인식되지 않은 브랜드")
    end
    return result
end

-- Set EXIFPARSER_NO_AUTO_RUN=true before loading this file if it is used
-- only as a module or by a test harness.
if not rawget(_G, "EXIFPARSER_NO_AUTO_RUN") then
    M.main()
end

return M
