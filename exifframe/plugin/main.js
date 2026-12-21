'use strict';

const { app, BrowserWindow, dialog, ipcMain, nativeImage, net, shell } = require('electron');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const WorkflowIntegration = require('./WorkflowIntegration.node');
const APP_VERSION = require('./package.json').version;

const APP_NAME = 'EXIF 프레임';
const PLUGIN_ID = 'com.hoyeonkim.resolve.exifframe';
const PRESETS_PATH = path.join(__dirname, 'data', 'presets.json');
const APP_ICON_PATH = path.join(__dirname, 'assets', 'app-icon.png');
// Windows에는 TIFF를 읽고 쓸 도구(sips)가 없어 TIFF 파일은 받지 않습니다.
// 다빈치에서 가져오기는 Resolve가 화면을 넘겨주므로 TIFF 원본도 됩니다.
const TIFF_SUPPORTED = process.platform === 'darwin';
const TIFF_EXTENSIONS = new Set(['.tif', '.tiff']);
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', ...(TIFF_SUPPORTED ? TIFF_EXTENSIONS : [])]);
// EXIF는 JS로 직접 읽으므로 TIFF도 어느 운영체제에서나 읽을 수 있습니다.
const EXIF_SOURCE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.tif', '.tiff']);
const CAPTURE_FORMATS = {
  jpeg: 'jpg',
  png: 'png',
  tiff: 'tif'
};
const RAW_METADATA_EXTENSIONS = new Set([
  '.3fr', '.arw', '.cr2', '.cr3', '.dng', '.fff', '.iiq', '.nef', '.nrw',
  '.orf', '.pef', '.raf', '.rw2', '.rwl', '.srw'
]);
const TIFF_METADATA_EXTENSIONS = new Set([
  '.tif', '.tiff', '.arw', '.cr2', '.dng', '.nef', '.nrw', '.orf', '.pef',
  '.rw2', '.rwl', '.srw'
]);
const METADATA_SOURCE_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.tif', '.tiff', ...RAW_METADATA_EXTENSIONS
]);
const EXCLUDED_DIRECTORIES = new Set(['.git', 'node_modules', 'EXIF Framed']);
const UPDATE_FEED_URL =
  'https://raw.githubusercontent.com/hosuproduction-netizen/bulha-apps/main/update.json';
// 피드가 바뀌어도 엉뚱한 곳으로 열리지 않도록 호스트를 고정한다.
const UPDATE_DOWNLOAD_HOSTS = new Set([
  'github.com', 'www.github.com', 'objects.githubusercontent.com',
  'raw.githubusercontent.com', 'hosuproduction-netizen.github.io'
]);
const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const UPDATE_REQUEST_TIMEOUT_MS = 6000;
const MAX_SCAN_IMAGES = 3000;
const MAX_IMPORTED_FILES = 500;
const MAX_CUSTOM_LOGO_BYTES = 15 * 1024 * 1024;
const IMPORTED_FILES_SOURCE_ID = 'imported-files';
const MAX_THUMBNAIL_CACHE = 500;
const MAX_DISK_THUMBNAILS = 5000;
const THUMBNAIL_CACHE_VERSION = 1;
const MAX_RENDER_DATA_BYTES = 180 * 1024 * 1024;
const BRAND_RULES = [
  ['FUJIFILM', ['FUJIFILM', 'FUJI PHOTO FILM']],
  ['HASSELBLAD', ['HASSELBLAD']],
  ['PANASONIC', ['PANASONIC']],
  ['LEICA', ['LEICA']],
  ['NIKON', ['NIKON']],
  ['CANON', ['CANON']],
  ['SONY', ['SONY']],
  ['RICOH', ['RICOH']],
  ['SIGMA', ['SIGMA']],
  ['SAMSUNG', ['SAMSUNG']],
  ['APPLE', ['APPLE']],
  ['DJI', ['DJI']]
];

let mainWindow = null;
let initialized = false;
let resolveObject = null;
let directResolveObject = null;
let settingsPath = null;
let temporarySources = [];
let importedFilePaths = [];
let renderCallbackRegistered = false;
const thumbnailCache = new Map();
const scanRecordCache = new Map();
const tiffProxyCache = new Map();
const watchers = new Map();
let changeTimer = null;
let lastThumbnailCachePrune = 0;

app.setName(APP_NAME);

function defaultSettings() {
  return {
    schemaVersion: 4,
    captureFormat: 'jpeg',
    syncFolder: null,
    projectFolders: {},
    outputFolders: {},
    favorites: [],
    recent: [],
    adjustmentPresets: [],
    update: null
  };
}

function normalizedCaptureFormat(value) {
  return Object.prototype.hasOwnProperty.call(CAPTURE_FORMATS, value)
    ? value
    : 'jpeg';
}

function readSettings() {
  if (!settingsPath || !fs.existsSync(settingsPath)) return defaultSettings();
  try {
    return { ...defaultSettings(), ...JSON.parse(fs.readFileSync(settingsPath, 'utf8')) };
  } catch {
    return defaultSettings();
  }
}

function writeSettings(settings) {
  if (!settingsPath) return;
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  const temporaryPath = `${settingsPath}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(settings, null, 2)}\n`, 'utf8');
  fs.renameSync(temporaryPath, settingsPath);
}

function readPresets() {
  const parsed = JSON.parse(fs.readFileSync(PRESETS_PATH, 'utf8'));
  if (!Array.isArray(parsed.presets)) {
    throw new Error('프레임 데이터 형식이 올바르지 않습니다.');
  }
  return parsed.presets;
}

const ADJUSTMENT_PRESET_NUMBER_KEYS = new Set([
  'textScale', 'secondaryScale', 'textOffsetY', 'frameScale', 'bandScale',
  'logoScale', 'logoOffsetX', 'logoOffsetY', 'jpegQuality'
]);
const ADJUSTMENT_PRESET_BOOLEAN_KEYS = new Set([
  'showExif', 'showDate', 'showLens', 'showLogo'
]);
const ADJUSTMENT_PRESET_STRING_KEYS = new Set([
  'infoLayout', 'background', 'foreground', 'outputFormat'
]);

function normalizedAdjustmentPresetValues(values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw new Error('저장할 설정값이 올바르지 않습니다.');
  }
  const output = {};
  for (const [key, value] of Object.entries(values)) {
    if (ADJUSTMENT_PRESET_NUMBER_KEYS.has(key) && Number.isFinite(value)) {
      output[key] = value;
    } else if (ADJUSTMENT_PRESET_BOOLEAN_KEYS.has(key) && typeof value === 'boolean') {
      output[key] = value;
    } else if (ADJUSTMENT_PRESET_STRING_KEYS.has(key) && typeof value === 'string') {
      output[key] = value.slice(0, 32);
    }
  }
  return output;
}

function adjustmentPresets() {
  const settings = readSettings();
  if (!Array.isArray(settings.adjustmentPresets)) return [];
  return settings.adjustmentPresets.filter((preset) =>
    preset && typeof preset.id === 'string' && typeof preset.name === 'string' &&
    preset.adjustments && typeof preset.adjustments === 'object');
}

function saveAdjustmentPreset(_event, payload = {}) {
  const name = String(payload.name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!name) throw new Error('프리셋 이름을 입력해주세요.');
  const framePresetId = String(payload.framePresetId || '').trim().slice(0, 80);
  if (!framePresetId) throw new Error('프레임 종류를 확인하지 못했습니다.');
  const adjustments = normalizedAdjustmentPresetValues(payload.adjustments);
  const settings = readSettings();
  const presets = Array.isArray(settings.adjustmentPresets)
    ? settings.adjustmentPresets.filter((preset) => preset && typeof preset.id === 'string')
    : [];
  const requestedId = String(payload.id || '');
  const existingIndex = presets.findIndex((preset) =>
    (requestedId && preset.id === requestedId) ||
    String(preset.name || '').toLocaleLowerCase('ko-KR') === name.toLocaleLowerCase('ko-KR'));
  const existing = existingIndex >= 0 ? presets[existingIndex] : null;
  const savedPreset = {
    id: existing?.id || crypto.randomUUID(),
    name,
    framePresetId,
    adjustments,
    updatedAt: Date.now()
  };
  if (existingIndex >= 0) presets.splice(existingIndex, 1, savedPreset);
  else presets.push(savedPreset);
  settings.adjustmentPresets = presets
    .sort((left, right) => Number(right.updatedAt || 0) - Number(left.updatedAt || 0))
    .slice(0, 50);
  writeSettings(settings);
  return { presets: settings.adjustmentPresets, savedId: savedPreset.id };
}

function deleteAdjustmentPreset(_event, presetId) {
  const id = String(presetId || '');
  const settings = readSettings();
  const presets = Array.isArray(settings.adjustmentPresets)
    ? settings.adjustmentPresets
    : [];
  settings.adjustmentPresets = presets.filter((preset) => preset?.id !== id);
  writeSettings(settings);
  return settings.adjustmentPresets;
}

function normalizedFolder(folderPath) {
  if (typeof folderPath !== 'string' || !folderPath.trim()) {
    throw new Error('폴더 경로가 비어 있습니다.');
  }
  const resolved = path.resolve(folderPath);
  const stat = fs.statSync(resolved);
  if (!stat.isDirectory()) throw new Error('선택한 경로가 폴더가 아닙니다.');
  return resolved;
}

function sourceId(type, folderPath, projectKey = '') {
  return crypto
    .createHash('sha1')
    .update(`${type}\0${projectKey}\0${folderPath}`)
    .digest('hex')
    .slice(0, 16);
}

function sourceRecord(type, folderPath, options = {}) {
  return {
    id: sourceId(type, folderPath, options.projectKey),
    type,
    path: folderPath,
    label: options.label || path.basename(folderPath) || folderPath,
    projectKey: options.projectKey || '',
    recursive: options.recursive !== false,
    watch: options.watch !== false,
    persistent: type !== 'temporary'
  };
}

function importedFilesSource() {
  if (!importedFilePaths.length) return null;
  return {
    id: IMPORTED_FILES_SOURCE_ID,
    type: 'files',
    path: path.dirname(importedFilePaths[0]),
    label: '가져온 사진',
    recursive: false,
    watch: false,
    persistent: false,
    fileCount: importedFilePaths.length
  };
}

function safeFilename(value, fallback = 'Resolve') {
  const cleaned = String(value || '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

async function initializeResolve() {
  if (initialized) return true;
  initialized = Boolean(await WorkflowIntegration.InitializePromise(PLUGIN_ID));
  if (initialized && !renderCallbackRegistered) {
    try {
      renderCallbackRegistered = Boolean(
        WorkflowIntegration.RegisterCallback('RenderStop', notifyChanged)
      );
    } catch {
      renderCallbackRegistered = false;
    }
  }
  return initialized;
}

async function getResolve() {
  if (resolveObject) return resolveObject;
  if (!await initializeResolve()) return null;
  resolveObject = WorkflowIntegration.GetResolvePromise();
  return resolveObject;
}

function getDirectResolve() {
  if (directResolveObject) return directResolveObject;
  try {
    directResolveObject = WorkflowIntegration.GetResolve();
  } catch {
    directResolveObject = null;
  }
  return directResolveObject;
}

async function projectContext() {
  const resolve = await getResolve();
  if (!resolve) throw new Error('DaVinci Resolve 연결을 초기화하지 못했습니다.');
  const projectManager = await resolve.GetProjectManager();
  const project = projectManager && await projectManager.GetCurrentProject();
  if (!project) throw new Error('열려 있는 Resolve 프로젝트가 없습니다.');

  const projectName = String(await project.GetName() || 'Untitled Project');
  let projectKey = projectName;
  try {
    projectKey = String(await project.GetUniqueId() || projectName);
  } catch {
    projectKey = projectName;
  }

  let page = '';
  try {
    const directResolve = getDirectResolve();
    const currentPage = directResolve && directResolve.GetCurrentPage();
    page = typeof currentPage === 'string' ? currentPage : '';
  } catch {
    page = '';
  }
  if (!page) {
    try {
      const currentPage = await resolve.GetCurrentPage();
      page = typeof currentPage === 'string' ? currentPage : '';
    } catch {
      // New Resolve pages may fail to marshal through the Promise interface.
      page = '';
    }
  }

  return {
    resolve,
    project,
    projectName,
    projectKey,
    page
  };
}

function addRecent(settings, folderPath) {
  const filtered = settings.recent.filter((item) => item.path !== folderPath);
  settings.recent = [
    { path: folderPath, lastUsed: Date.now() },
    ...filtered
  ].slice(0, 12);
}

async function buildSources(context, settings = readSettings()) {
  const sources = [];
  const usedPaths = new Set();
  const syncFolder = settings.syncFolder;
  const projectFolder = settings.projectFolders[context.projectKey];

  importedFilePaths = importedFilePaths.filter((filePath) => {
    try {
      return fs.statSync(filePath).isFile() && isImageFile(filePath);
    } catch {
      return false;
    }
  });
  const importedSource = importedFilesSource();
  if (importedSource) sources.push(importedSource);

  if (syncFolder?.path && fs.existsSync(syncFolder.path)) {
    const source = sourceRecord('sync', syncFolder.path, {
      label: '폴더 동기화',
      recursive: syncFolder.recursive,
      watch: syncFolder.watch
    });
    sources.push(source);
    usedPaths.add(source.path);
  }

  if (projectFolder && fs.existsSync(projectFolder.path)) {
    const source = sourceRecord('project', projectFolder.path, {
      label: 'Resolve 출력',
      projectKey: context.projectKey,
      recursive: projectFolder.recursive,
      watch: projectFolder.watch
    });
    sources.push(source);
    usedPaths.add(source.path);
  }

  for (const favorite of settings.favorites) {
    if (!favorite.path || !fs.existsSync(favorite.path) || usedPaths.has(favorite.path)) {
      continue;
    }
    const source = sourceRecord('favorite', favorite.path, {
      label: favorite.label,
      recursive: favorite.recursive,
      watch: favorite.watch
    });
    sources.push(source);
    usedPaths.add(source.path);
  }

  temporarySources = temporarySources.filter((item) => fs.existsSync(item.path));
  for (const temporary of temporarySources) {
    if (usedPaths.has(temporary.path)) continue;
    const source = sourceRecord('temporary', temporary.path, temporary);
    sources.push(source);
    usedPaths.add(source.path);
  }

  for (const recent of settings.recent) {
    if (!recent.path || !fs.existsSync(recent.path) || usedPaths.has(recent.path)) continue;
    const source = sourceRecord('recent', recent.path, {
      label: path.basename(recent.path),
      recursive: true,
      watch: false
    });
    sources.push(source);
    usedPaths.add(source.path);
  }

  syncWatchers(sources);
  return sources;
}

async function libraryState() {
  const context = await projectContext();
  const sources = await buildSources(context);
  const settings = readSettings();
  const outputFolder = projectOutputFolderState(context, settings);
  return {
    projectName: context.projectName,
    projectKey: context.projectKey,
    page: context.page,
    captureFormat: normalizedCaptureFormat(settings.captureFormat),
    outputFolder,
    sources
  };
}

function projectOutputFolderState(context, settings = readSettings()) {
  const configured = settings.outputFolders?.[context.projectKey] || {};
  const captureFolder = settings.projectFolders[context.projectKey];
  const defaultBasePath = path.join(
    app.getPath('pictures'),
    'EXIF 프레임',
    safeFilename(context.projectName, 'Resolve Project')
  );
  const configuredPath = configured.path && fs.existsSync(configured.path)
    ? configured.path
    : '';
  const capturePath = captureFolder?.path && fs.existsSync(captureFolder.path)
    ? captureFolder.path
    : '';
  const basePath = configuredPath || capturePath || defaultBasePath;
  const useSubfolder = configured.useSubfolder !== false;
  return {
    basePath,
    path: useSubfolder ? path.join(basePath, 'EXIF Framed') : basePath,
    useSubfolder,
    customized: Boolean(configuredPath)
  };
}

function metadataValue(objects, keys) {
  const normalizedKeys = keys.map((key) => key.toLowerCase());
  for (const object of objects) {
    if (!object || typeof object !== 'object' || Array.isArray(object)) continue;
    for (const [key, value] of Object.entries(object)) {
      if (normalizedKeys.includes(String(key).toLowerCase()) &&
          value !== undefined &&
          value !== null &&
          String(value).trim()) {
        return String(value).trim();
      }
    }
  }
  return '';
}

const CAMERA_METADATA_KEYS = [
  'make', 'model', 'lens', 'iso', 'focalLength', 'aperture', 'shutter'
];

function hasCameraMetadata(metadata) {
  return Boolean(metadata && CAMERA_METADATA_KEYS.some((key) =>
    String(metadata[key] || '').trim()));
}

function readMetadataSidecar(imagePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(`${imagePath}.exifframe.json`, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function prefixMetadata(value, prefix) {
  const text = String(value || '').trim();
  if (!text) return '';
  return text.toUpperCase().startsWith(prefix.toUpperCase()) ? text : `${prefix}${text}`;
}

function suffixMetadata(value, suffix) {
  const text = String(value || '').trim();
  if (!text) return '';
  return text.toLowerCase().endsWith(suffix.toLowerCase()) ? text : `${text}${suffix}`;
}

function mergeCameraMetadata(primary, fallback) {
  return Object.fromEntries([
    ...CAMERA_METADATA_KEYS,
    'brand',
    'date'
  ].map((key) => [key, primary?.[key] || fallback?.[key] || '']));
}

function normalizedMediaPath(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (!text.toLowerCase().startsWith('file://')) return text;
  try {
    return decodeURIComponent(text.replace(/^file:\/\//i, ''));
  } catch {
    return text.replace(/^file:\/\//i, '');
  }
}

async function metadataFromSourceObjects(metadata = {}, properties = {}, extraPaths = []) {
  const sources = [metadata, properties];
  const sourceMetadata = {
    make: metadataValue(sources, [
      'Camera Manufacturer', 'Manufacturer', 'Camera Make', 'Make'
    ]),
    model: metadataValue(sources, [
      'Camera Type', 'Camera Model', 'Camera', 'Model'
    ]),
    lens: metadataValue(sources, ['Lens Type', 'Lens Model', 'Lens']),
    iso: prefixMetadata(metadataValue(sources, ['ISO', 'ISO Speed']), 'ISO'),
    focalLength: suffixMetadata(metadataValue(sources, [
      'Focal Point (mm)', 'Focal Length', 'FocalLength'
    ]), 'mm'),
    aperture: prefixMetadata(metadataValue(sources, [
      'Aperture', 'F Number', 'F-Stop'
    ]), 'F'),
    shutter: metadataValue(sources, [
      'Shutter', 'Shutter Speed', 'Exposure Time'
    ]),
    date: metadataValue(sources, [
      'Date Recorded', 'Date Created', 'Shot Date'
    ]) || metadataValue(sources, ['Date'])
  };
  const exposureFieldCount = [
    sourceMetadata.iso,
    sourceMetadata.focalLength,
    sourceMetadata.aperture,
    sourceMetadata.shutter
  ].filter(Boolean).length;
  const propertyPath = metadataValue([properties], [
    'File Path', 'Source File', 'Source Path', 'Path'
  ]);
  const sourcePaths = [propertyPath, ...extraPaths]
    .map(normalizedMediaPath)
    .filter(Boolean);
  let embedded = {};
  // Resolve already exposes the important RAW fields for most camera files.
  // Avoid opening every large RAW during project indexing when those values are complete.
  if ((!sourceMetadata.make && !sourceMetadata.model) || exposureFieldCount < 3) {
    for (const sourcePath of sourcePaths) {
      try {
        if (fs.existsSync(sourcePath) && isMetadataSourceFile(sourcePath)) {
          const candidate = displayExif(sourcePath);
          if (hasCameraMetadata(candidate)) {
            embedded = candidate;
            break;
          }
        }
      } catch {
        // Continue to the next possible source path.
      }
    }
  }

  const make = sourceMetadata.make || embedded.make || '';
  const model = sourceMetadata.model || embedded.model || '';
  const brandSearch = `${make} ${model}`.toUpperCase();
  const brand = BRAND_RULES.find(([, terms]) =>
    terms.some((term) => brandSearch.includes(term)))?.[0] || embedded.brand || '';

  return {
    make,
    model,
    lens: sourceMetadata.lens || embedded.lens || '',
    brand,
    iso: sourceMetadata.iso || embedded.iso || '',
    focalLength: sourceMetadata.focalLength || embedded.focalLength || '',
    aperture: sourceMetadata.aperture || embedded.aperture || '',
    shutter: sourceMetadata.shutter || embedded.shutter || '',
    date: sourceMetadata.date || embedded.date || ''
  };
}

async function metadataFromMediaPoolItem(mediaPoolItem, extraPaths = []) {
  if (!mediaPoolItem) return metadataFromSourceObjects({}, {}, extraPaths);
  let metadata = {};
  let properties = {};
  try {
    metadata = await mediaPoolItem.GetMetadata() || {};
  } catch {
    metadata = {};
  }
  try {
    properties = await mediaPoolItem.GetClipProperty() || {};
  } catch {
    properties = {};
  }
  return metadataFromSourceObjects(metadata, properties, extraPaths);
}

function objectValues(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : Object.values(value);
}

function writeMetadataSidecar(imagePath, metadata) {
  if (!metadata || !Object.values(metadata).some(Boolean)) return;
  fs.writeFileSync(
    `${imagePath}.exifframe.json`,
    `${JSON.stringify(metadata, null, 2)}\n`,
    'utf8'
  );
}

async function chooseFolder(_event, type) {
  if (!['project', 'favorite', 'temporary', 'sync', 'output'].includes(type)) {
    throw new Error('지원하지 않는 폴더 종류입니다.');
  }

  const result = await dialog.showOpenDialog(mainWindow, {
    title: type === 'project'
      ? 'Resolve 출력 폴더 선택'
      : type === 'output'
        ? '프레임 이미지 저장 위치 선택'
      : type === 'sync'
        ? '자동으로 동기화할 사진 폴더 선택'
      : type === 'favorite'
        ? '즐겨찾기 폴더 추가'
        : '외부 폴더 열기',
    buttonLabel: '이 폴더 사용',
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths[0]) {
    const state = await libraryState();
    return { ...state, folderSelectionCanceled: true };
  }

  const folderPath = normalizedFolder(result.filePaths[0]);
  const context = await projectContext();
  const settings = readSettings();
  addRecent(settings, folderPath);

  if (type === 'output') {
    if (!settings.outputFolders || typeof settings.outputFolders !== 'object') {
      settings.outputFolders = {};
    }
    const existing = settings.outputFolders[context.projectKey] || {};
    settings.outputFolders[context.projectKey] = {
      path: folderPath,
      useSubfolder: existing.useSubfolder !== false
    };
  } else if (type === 'sync') {
    settings.syncFolder = {
      path: folderPath,
      recursive: true,
      watch: true
    };
  } else if (type === 'project') {
    settings.projectFolders[context.projectKey] = {
      path: folderPath,
      recursive: true,
      watch: true
    };
  } else if (type === 'favorite') {
    const existing = settings.favorites.find((item) => item.path === folderPath);
    if (!existing) {
      settings.favorites.push({
        path: folderPath,
        label: path.basename(folderPath),
        recursive: true,
        watch: true
      });
    }
  } else if (!temporarySources.some((item) => item.path === folderPath)) {
    temporarySources.push({
      path: folderPath,
      label: path.basename(folderPath),
      recursive: true,
      watch: true
    });
  }

  writeSettings(settings);
  notifyChanged();
  return libraryState();
}

async function setOutputFolderOptions(_event, options = {}) {
  const context = await projectContext();
  const settings = readSettings();
  const current = projectOutputFolderState(context, settings);
  if (!settings.outputFolders || typeof settings.outputFolders !== 'object') {
    settings.outputFolders = {};
  }
  settings.outputFolders[context.projectKey] = {
    path: settings.outputFolders[context.projectKey]?.path || current.basePath,
    useSubfolder: options.useSubfolder !== false
  };
  writeSettings(settings);
  return libraryState();
}

async function resolveImportedFilePaths(candidatePaths) {
  const accepted = [];
  const requested = [];
  const seen = new Set(importedFilePaths);
  let rejectedCount = 0;
  let tiffRejectedCount = 0;

  for (const candidate of Array.isArray(candidatePaths) ? candidatePaths : []) {
    if (typeof candidate !== 'string' || !candidate.trim()) {
      rejectedCount += 1;
      continue;
    }

    const resolved = path.resolve(candidate);
    let stat;
    try {
      stat = await fs.promises.stat(resolved);
    } catch {
      rejectedCount += 1;
      continue;
    }

    let filePaths = [];
    if (stat.isDirectory()) {
      filePaths = await collectImagePaths(resolved, true);
    } else if (stat.isFile() && isImageFile(resolved)) {
      filePaths = [resolved];
    } else {
      if (stat.isFile() && TIFF_EXTENSIONS.has(path.extname(resolved).toLowerCase())) {
        tiffRejectedCount += 1;
      }
      rejectedCount += 1;
      continue;
    }

    for (const filePath of filePaths) {
      if (seen.has(filePath)) {
        requested.push(filePath);
        continue;
      }
      if (accepted.length + importedFilePaths.length >= MAX_IMPORTED_FILES) {
        rejectedCount += 1;
        break;
      }
      seen.add(filePath);
      accepted.push(filePath);
      requested.push(filePath);
    }
  }

  return { accepted, requested, rejectedCount, tiffRejectedCount };
}

async function importFilesInternal(filePaths) {
  const { accepted, requested, rejectedCount, tiffRejectedCount } =
    await resolveImportedFilePaths(filePaths);
  if (accepted.length) {
    importedFilePaths = [...importedFilePaths, ...accepted];
    notifyChanged();
  }
  return {
    library: await libraryState(),
    sourceId: importedFilePaths.length ? IMPORTED_FILES_SOURCE_ID : null,
    acceptedPaths: requested,
    rejectedCount,
    tiffRejectedCount
  };
}

async function chooseFiles() {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '사진 불러오기',
    buttonLabel: '사진 불러오기',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: '사진', extensions: [...IMAGE_EXTENSIONS].map((extension) => extension.slice(1)) }
    ]
  });
  if (result.canceled) {
    return {
      library: await libraryState(),
      sourceId: importedFilePaths.length ? IMPORTED_FILES_SOURCE_ID : null,
      acceptedPaths: [],
      rejectedCount: 0,
      canceled: true
    };
  }
  return importFilesInternal(result.filePaths);
}

async function chooseCustomLogo() {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '커스텀 로고 선택',
    buttonLabel: '이 로고 사용',
    properties: ['openFile'],
    filters: [
      { name: '로고 이미지', extensions: ['png', 'jpg', 'jpeg', ...(TIFF_SUPPORTED ? ['tif', 'tiff'] : []), 'webp', 'svg'] }
    ]
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };

  const filePath = path.resolve(result.filePaths[0]);
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size > MAX_CUSTOM_LOGO_BYTES) {
    throw new Error('로고 이미지는 15MB 이하의 파일을 사용해주세요.');
  }
  const source = nativeImage.createFromPath(filePath);
  if (source.isEmpty()) throw new Error('선택한 로고 이미지를 읽지 못했습니다.');
  const originalSize = source.getSize();
  const scale = Math.min(1, 2048 / Math.max(originalSize.width, originalSize.height));
  const prepared = scale < 1
    ? source.resize({
        width: Math.max(1, Math.round(originalSize.width * scale)),
        height: Math.max(1, Math.round(originalSize.height * scale)),
        quality: 'best'
      })
    : source;
  const size = prepared.getSize();
  return {
    canceled: false,
    id: crypto.createHash('sha1')
      .update(`${filePath}:${stat.mtimeMs}:${stat.size}`)
      .digest('hex')
      .slice(0, 16),
    path: filePath,
    name: path.basename(filePath),
    dataUrl: prepared.toDataURL(),
    width: size.width,
    height: size.height
  };
}

async function importFiles(_event, filePaths) {
  return importFilesInternal(filePaths);
}

async function findSourceById(id) {
  const state = await libraryState();
  return state.sources.find((source) => source.id === id) || null;
}

async function removeSource(_event, id) {
  const source = await findSourceById(id);
  if (!source) return libraryState();

  const context = await projectContext();
  const settings = readSettings();
  if (source.type === 'project') {
    delete settings.projectFolders[context.projectKey];
  } else if (source.type === 'sync') {
    settings.syncFolder = null;
  } else if (source.type === 'favorite') {
    settings.favorites = settings.favorites.filter((item) => item.path !== source.path);
  } else if (source.type === 'temporary') {
    temporarySources = temporarySources.filter((item) => item.path !== source.path);
  } else if (source.type === 'files') {
    importedFilePaths = [];
  } else if (source.type === 'recent') {
    settings.recent = settings.recent.filter((item) => item.path !== source.path);
  }

  writeSettings(settings);
  const watcher = watchers.get(source.id);
  if (watcher) watcher.close();
  watchers.delete(source.id);
  notifyChanged();
  return libraryState();
}

function isImageFile(filePath) {
  return IMAGE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function nativeImageFromSupportedPath(filePath) {
  let source = nativeImage.createFromPath(filePath);
  if (!source.isEmpty()) return source;
  const extension = path.extname(filePath).toLowerCase();
  if (!['.tif', '.tiff'].includes(extension) || process.platform !== 'darwin') {
    return source;
  }

  try {
    const stat = fs.statSync(filePath);
    const cacheKey = `${filePath}\0${stat.mtimeMs}\0${stat.size}`;
    let proxyPath = tiffProxyCache.get(cacheKey);
    if (!proxyPath || !fs.existsSync(proxyPath)) {
      const proxyName = crypto.createHash('sha1').update(cacheKey).digest('hex');
      proxyPath = path.join(app.getPath('temp'), `exif-frame-tiff-${proxyName}.png`);
      execFileSync('/usr/bin/sips', [
        '-s', 'format', 'png',
        filePath,
        '--out', proxyPath
      ], { stdio: 'ignore' });
      tiffProxyCache.set(cacheKey, proxyPath);
    }
    source = nativeImage.createFromPath(proxyPath);
  } catch {
    // The caller reports an unsupported image if TIFF proxy conversion fails.
  }
  return source;
}

function isMetadataSourceFile(filePath) {
  return METADATA_SOURCE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

async function collectImagePaths(rootPath, recursive) {
  const queue = [rootPath];
  const files = [];

  while (queue.length && files.length < MAX_SCAN_IMAGES) {
    const directory = queue.shift();
    let entries;
    try {
      entries = await fs.promises.readdir(directory, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const filePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (recursive && !EXCLUDED_DIRECTORIES.has(entry.name)) queue.push(filePath);
      } else if (entry.isFile() && isImageFile(filePath)) {
        files.push(filePath);
        if (files.length >= MAX_SCAN_IMAGES) break;
      }
    }
  }

  return files;
}

function detectExif(filePath) {
  let descriptor;
  try {
    const extension = path.extname(filePath).toLowerCase();
    if (extension === '.tif' || extension === '.tiff') {
      const parsed = parseExifTiff(fs.readFileSync(filePath));
      return Object.values(parsed).some((value) => value !== null && value !== '');
    }
    descriptor = fs.openSync(filePath, 'r');
    const stat = fs.fstatSync(descriptor);
    const size = Math.min(stat.size, 512 * 1024);
    const buffer = Buffer.alloc(size);
    fs.readSync(descriptor, buffer, 0, size, 0);
    if (path.extname(filePath).toLowerCase() === '.png') {
      return buffer.includes(Buffer.from('eXIf', 'ascii'));
    }
    return buffer.includes(Buffer.from('Exif\0\0', 'binary'));
  } catch {
    return false;
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
  }
}

function hasEmbeddedCameraExif(filePath) {
  let descriptor;
  try {
    descriptor = fs.openSync(filePath, 'r');
    const stat = fs.fstatSync(descriptor);
    const size = Math.min(stat.size, 512 * 1024);
    const buffer = Buffer.alloc(size);
    fs.readSync(descriptor, buffer, 0, size, 0);
    const parsed = parseExifTiff(
      extractExifTiff(buffer, path.extname(filePath).toLowerCase())
    );
    return [
      'make', 'model', 'lens', 'iso', 'focalLength',
      'aperture', 'apertureValue', 'exposure'
    ].some((key) => parsed[key] !== undefined && parsed[key] !== null &&
      String(parsed[key]).trim());
  } catch {
    return false;
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
  }
}

function hasMeaningfulExif(filePath) {
  return hasEmbeddedCameraExif(filePath) ||
    Object.values(readMetadataSidecar(filePath)).some((value) =>
      String(value || '').trim());
}

function embeddedExifTiff(buffer) {
  const marker = Buffer.from('Exif\0\0', 'binary');
  let offset = 0;
  let inspected = 0;
  while (offset < buffer.length && inspected < 32) {
    const markerOffset = buffer.indexOf(marker, offset);
    if (markerOffset < 0) break;
    const tiffOffset = markerOffset + marker.length;
    const order = buffer.toString('ascii', tiffOffset, tiffOffset + 2);
    if (order === 'II' || order === 'MM') return buffer.subarray(tiffOffset);
    offset = tiffOffset;
    inspected += 1;
  }
  return null;
}

function extractExifTiff(buffer, extension) {
  if (TIFF_METADATA_EXTENSIONS.has(extension)) {
    return buffer;
  }
  if (extension === '.png') {
    let offset = 8;
    while (offset + 12 <= buffer.length) {
      const length = buffer.readUInt32BE(offset);
      const type = buffer.toString('ascii', offset + 4, offset + 8);
      if (type === 'eXIf' && offset + 12 + length <= buffer.length) {
        return buffer.subarray(offset + 8, offset + 8 + length);
      }
      offset += 12 + length;
    }
    return null;
  }

  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return embeddedExifTiff(buffer);
  }
  let offset = 2;
  while (offset + 4 <= buffer.length && buffer[offset] === 0xff) {
    const marker = buffer[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const length = buffer.readUInt16BE(offset + 2);
    if (length < 2 || offset + 2 + length > buffer.length) break;
    if (marker === 0xe1 &&
        buffer.toString('binary', offset + 4, offset + 10) === 'Exif\u0000\u0000') {
      return buffer.subarray(offset + 10, offset + 2 + length);
    }
    offset += 2 + length;
  }
  return null;
}

function parseExifTiff(tiff) {
  if (!tiff || tiff.length < 8) return {};
  const order = tiff.toString('ascii', 0, 2);
  const littleEndian = order === 'II';
  if (!littleEndian && order !== 'MM') return {};

  const read16 = (offset) => {
    if (offset < 0 || offset + 2 > tiff.length) return null;
    return littleEndian ? tiff.readUInt16LE(offset) : tiff.readUInt16BE(offset);
  };
  const read32 = (offset) => {
    if (offset < 0 || offset + 4 > tiff.length) return null;
    return littleEndian ? tiff.readUInt32LE(offset) : tiff.readUInt32BE(offset);
  };
  const typeSize = {
    1: 1,
    2: 1,
    3: 2,
    4: 4,
    5: 8,
    7: 1,
    9: 4,
    10: 8,
    13: 4
  };
  const tags = {
    0x010f: 'make',
    0x0110: 'model',
    0x0132: 'date',
    0x829a: 'exposure',
    0x829d: 'aperture',
    0x8769: 'exifIfd',
    0x8827: 'iso',
    0x8833: 'iso',
    0x9003: 'dateOriginal',
    0x9004: 'dateDigitized',
    0x9202: 'apertureValue',
    0x920a: 'focalLength',
    0xa434: 'lens'
  };
  const result = {};
  const visited = new Set();

  const readValue = (entryOffset, valueType, count) => {
    const size = typeSize[valueType];
    if (!size || !count || count > 65536) return null;
    const valueSize = size * count;
    const dataOffset = valueSize <= 4 ? entryOffset + 8 : read32(entryOffset + 8);
    if (dataOffset === null || dataOffset < 0 || dataOffset + valueSize > tiff.length) {
      return null;
    }
    if (valueType === 2) {
      return tiff
        .toString('utf8', dataOffset, dataOffset + count)
        .replace(/\0/g, '')
        .trim();
    }
    if (valueType === 3) return read16(dataOffset);
    if (valueType === 4 || valueType === 13) return read32(dataOffset);
    if (valueType === 5 || valueType === 10) {
      const numerator = read32(dataOffset);
      const denominator = read32(dataOffset + 4);
      return numerator !== null && denominator ? numerator / denominator : null;
    }
    return null;
  };

  const parseIfd = (ifdOffset, depth = 0) => {
    if (!Number.isInteger(ifdOffset) ||
        ifdOffset < 0 ||
        ifdOffset + 2 > tiff.length ||
        depth > 4 ||
        visited.has(ifdOffset)) {
      return;
    }
    visited.add(ifdOffset);
    const count = Math.min(read16(ifdOffset) || 0, 4096);
    for (let index = 0; index < count; index += 1) {
      const entryOffset = ifdOffset + 2 + index * 12;
      if (entryOffset + 12 > tiff.length) break;
      const tag = read16(entryOffset);
      const valueType = read16(entryOffset + 2);
      const valueCount = read32(entryOffset + 4);
      const name = tags[tag];
      if (!name) continue;
      const value = readValue(entryOffset, valueType, valueCount);
      if (name === 'exifIfd' && Number.isInteger(value)) {
        parseIfd(value, depth + 1);
      } else if (value !== null && value !== '' && result[name] === undefined) {
        result[name] = value;
      }
    }
  };

  const firstIfd = read32(4);
  if (firstIfd !== null) parseIfd(firstIfd);
  return result;
}

function compactNumber(value, digits = 1) {
  if (!Number.isFinite(value)) return '';
  return Number(value.toFixed(digits)).toString();
}

function resolvedAperture(fNumber, apertureValue) {
  const direct = Number(fNumber);
  if (Number.isFinite(direct) && direct > 0) return direct;

  const apex = Number(apertureValue);
  if (!Number.isFinite(apex) || apex <= 0) return 0;
  const converted = Math.pow(2, apex / 2);

  // Some Resolve-exported JPEGs omit FNumber and write the literal f-stop
  // into ApertureValue. A converted value above F64 is not plausible for the
  // camera lenses handled here, so preserve the literal value instead.
  if (converted > 64 && apex >= 0.7 && apex <= 64) return apex;
  return converted;
}

function displayExif(filePath) {
  let buffer;
  try {
    buffer = fs.readFileSync(filePath);
  } catch {
    return {};
  }
  const extension = path.extname(filePath).toLowerCase();
  const standard = parseExifTiff(extractExifTiff(buffer, extension));
  const embeddedParsed = parseExifTiff(embeddedExifTiff(buffer));
  const parsed = { ...embeddedParsed, ...standard };
  const make = String(parsed.make || '').trim();
  const model = String(parsed.model || '').trim();
  const lens = String(parsed.lens || '').trim();
  const search = `${make} ${model}`.toUpperCase();
  const brand = BRAND_RULES.find(([, terms]) =>
    terms.some((term) => search.includes(term)))?.[0] || '';
  const exposure = Number(parsed.exposure);
  const aperture = resolvedAperture(parsed.aperture, parsed.apertureValue);
  const shutter = exposure > 0
    ? exposure < 1
      ? `1/${Math.max(1, Math.round(1 / exposure))}s`
      : `${compactNumber(exposure, 2)}s`
    : '';
  const date = String(parsed.dateOriginal || parsed.dateDigitized || parsed.date || '')
    .replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1/$2/$3');

  const sidecar = readMetadataSidecar(filePath);
  const embedded = {
    make,
    model,
    lens,
    brand,
    iso: parsed.iso ? `ISO${parsed.iso}` : '',
    focalLength: parsed.focalLength ? `${compactNumber(Number(parsed.focalLength))}mm` : '',
    aperture: aperture ? `F${compactNumber(aperture)}` : '',
    shutter,
    date
  };
  return Object.fromEntries(
    Object.keys(embedded).map((key) => [key, sidecar[key] || embedded[key] || ''])
  );
}

function validatedImagePath(filePath) {
  if (typeof filePath !== 'string' || !isImageFile(filePath)) {
    throw new Error('지원하지 않는 이미지 경로입니다.');
  }
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    throw new Error('이미지 파일을 찾지 못했습니다.');
  }
  return resolved;
}

function loadImageForRender(_event, filePath, options = {}) {
  const resolved = validatedImagePath(filePath);
  const source = nativeImageFromSupportedPath(resolved);
  if (source.isEmpty()) throw new Error('이미지를 디코딩하지 못했습니다.');
  const originalSize = source.getSize();
  const requestedMax = Number(options.maxDimension);
  const maxDimension = Number.isFinite(requestedMax)
    ? Math.max(480, Math.min(2400, Math.round(requestedMax)))
    : 0;
  const scale = maxDimension > 0
    ? Math.min(1, maxDimension / Math.max(originalSize.width, originalSize.height))
    : 1;
  const renderSource = scale < 1
    ? source.resize({
        width: Math.max(1, Math.round(originalSize.width * scale)),
        height: Math.max(1, Math.round(originalSize.height * scale)),
        quality: 'good'
      })
    : source;
  const size = renderSource.getSize();
  return {
    path: resolved,
    dataUrl: renderSource.toDataURL(),
    width: size.width,
    height: size.height,
    originalWidth: originalSize.width,
    originalHeight: originalSize.height,
    metadata: displayExif(resolved)
  };
}

function jpegExifSegment(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 <= buffer.length && buffer[offset] === 0xff) {
    const marker = buffer[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const length = buffer.readUInt16BE(offset + 2);
    if (length < 2 || offset + 2 + length > buffer.length) break;
    if (marker === 0xe1 &&
        buffer.toString('binary', offset + 4, offset + 10) === 'Exif\u0000\u0000') {
      return buffer.subarray(offset, offset + 2 + length);
    }
    offset += 2 + length;
  }
  return null;
}

function jpegExifSegmentFromTiff(tiff) {
  if (!tiff || tiff.length + 8 > 0xffff) return null;
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff]);
  const segment = Buffer.alloc(payload.length + 4);
  segment[0] = 0xff;
  segment[1] = 0xe1;
  segment.writeUInt16BE(payload.length + 2, 2);
  payload.copy(segment, 4);
  return segment;
}

function pngExifData(buffer) {
  const tiff = extractExifTiff(buffer, '.png');
  return tiff ? Buffer.from(tiff) : null;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function injectPngExif(rendered, exifData) {
  if (!exifData || rendered.length < 12) return rendered;
  const type = Buffer.from('eXIf', 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(exifData.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([type, exifData])));
  const chunk = Buffer.concat([length, type, exifData, checksum]);
  const firstChunkLength = rendered.readUInt32BE(8);
  const insertAt = 8 + 12 + firstChunkLength;
  if (insertAt > rendered.length) return rendered;
  return Buffer.concat([
    rendered.subarray(0, insertAt),
    chunk,
    rendered.subarray(insertAt)
  ]);
}

function uniqueOutputPath(folderPath, baseName, extension) {
  let candidate = path.join(folderPath, `${baseName}${extension}`);
  let index = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(folderPath, `${baseName}-${index}${extension}`);
    index += 1;
  }
  return candidate;
}

async function saveRenderedImage(_event, payload) {
  if (!payload || typeof payload !== 'object') throw new Error('출력 데이터가 없습니다.');
  // Resolve에서 바로 가져온 사진은 원본이 RAW일 수 있어 이미지 경로 검사를 통과하지 못한다.
  const fromResolve = Boolean(payload.fromResolve);
  const sourcePath = fromResolve
    ? path.resolve(String(payload.sourcePath || ''))
    : validatedImagePath(payload.sourcePath);
  if (fromResolve && (!sourcePath || !fs.existsSync(sourcePath))) {
    throw new Error('원본 사진 파일을 찾지 못했습니다.');
  }
  const match = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=\s]+)$/.exec(
    String(payload.dataUrl || '')
  );
  if (!match) throw new Error('Canvas 출력 형식이 올바르지 않습니다.');
  const rendered = Buffer.from(match[2], 'base64');
  if (!rendered.length || rendered.length > MAX_RENDER_DATA_BYTES) {
    throw new Error('출력 이미지의 크기가 허용 범위를 벗어났습니다.');
  }

  const mime = match[1];
  const requestedFormat = String(payload.outputFormat || '').toLowerCase();
  if (!['jpeg', 'png', 'tiff'].includes(requestedFormat)) {
    throw new Error('지원하지 않는 출력 형식입니다.');
  }
  // RAW 원본은 통째로 읽으면 수십 MB이고 EXIF 블록도 JPEG 세그먼트 한도를 넘는다.
  // 그런 경우 임베드는 건너뛰고 사이드카 JSON이 촬영 정보를 담는다.
  const sourceExtension = path.extname(sourcePath).toLowerCase();
  const sourceExif = EXIF_SOURCE_EXTENSIONS.has(sourceExtension)
    ? extractExifTiff(fs.readFileSync(sourcePath), sourceExtension)
    : null;
  let outputBuffer = rendered;
  if (requestedFormat === 'jpeg') {
    if (mime !== 'jpeg') throw new Error('JPEG 출력 데이터가 올바르지 않습니다.');
    const segment = jpegExifSegmentFromTiff(sourceExif);
    if (segment && rendered[0] === 0xff && rendered[1] === 0xd8) {
      outputBuffer = Buffer.concat([rendered.subarray(0, 2), segment, rendered.subarray(2)]);
    }
  } else if (requestedFormat === 'png') {
    if (mime !== 'png') throw new Error('PNG 출력 데이터가 올바르지 않습니다.');
    outputBuffer = injectPngExif(rendered, sourceExif);
  }

  const context = await projectContext();
  const outputFolder = projectOutputFolderState(context).path;
  fs.mkdirSync(outputFolder, { recursive: true });
  const extension = {
    jpeg: '.jpg',
    png: '.png',
    tiff: '.tiff'
  }[requestedFormat];
  const presetId = safeFilename(payload.presetId, 'frame').replace(/\s/g, '-');
  const baseName = `${path.basename(sourcePath, path.extname(sourcePath))}_${presetId}`;
  const outputPath = uniqueOutputPath(outputFolder, baseName, extension);
  if (requestedFormat === 'tiff') {
    if (!TIFF_SUPPORTED) throw new Error('Windows에서는 TIFF로 저장할 수 없습니다. JPEG나 PNG를 골라 주세요.');
    if (mime !== 'png') throw new Error('TIFF 변환 데이터가 올바르지 않습니다.');
    const temporaryPath = path.join(
      outputFolder,
      `.exif-frame-${crypto.randomUUID()}.png`
    );
    try {
      fs.writeFileSync(temporaryPath, injectPngExif(rendered, sourceExif));
      execFileSync('/usr/bin/sips', [
        '-s', 'format', 'tiff',
        '-s', 'formatOptions', 'lzw',
        temporaryPath,
        '--out', outputPath
      ], { stdio: 'ignore' });
    } catch {
      throw new Error('무손실 TIFF 변환에 실패했습니다.');
    } finally {
      try {
        fs.unlinkSync(temporaryPath);
      } catch {
        // The temporary file may not have been created.
      }
    }
  } else {
    fs.writeFileSync(outputPath, outputBuffer);
  }
  const manualMetadata = payload.metadata && typeof payload.metadata === 'object'
    ? Object.fromEntries(
        ['make', 'model', 'lens', 'brand', 'iso', 'focalLength', 'aperture', 'shutter', 'date']
          .map((key) => [key, String(payload.metadata[key] || '').trim()])
      )
    : null;
  if (manualMetadata && Object.values(manualMetadata).some(Boolean)) {
    writeMetadataSidecar(outputPath, manualMetadata);
  } else {
    try {
      const sidecar = JSON.parse(fs.readFileSync(`${sourcePath}.exifframe.json`, 'utf8'));
      writeMetadataSidecar(outputPath, sidecar);
    } catch {
      // Embedded EXIF remains the source of truth when no sidecar exists.
    }
  }
  const exifPreserved = detectExif(outputPath);
  return {
    outputPath,
    bytes: fs.statSync(outputPath).size,
    exifPreserved,
    metadataPreserved:
      exifPreserved || fs.existsSync(`${outputPath}.exifframe.json`)
  };
}

function imageFileSignature(filePath, stat) {
  return `${filePath}:${stat.mtimeMs}:${stat.ctimeMs}:${stat.size}`;
}

function thumbnailDiskPaths(signature) {
  const directory = path.join(
    app.getPath('userData'),
    `thumbnail-cache-v${THUMBNAIL_CACHE_VERSION}`
  );
  const key = crypto.createHash('sha1').update(signature).digest('hex');
  return {
    directory,
    image: path.join(directory, `${key}.thumb`),
    metadata: path.join(directory, `${key}.json`)
  };
}

function readDiskThumbnail(signature) {
  try {
    const paths = thumbnailDiskPaths(signature);
    if (!fs.existsSync(paths.image) || !fs.existsSync(paths.metadata)) return null;
    const metadata = JSON.parse(fs.readFileSync(paths.metadata, 'utf8'));
    const buffer = fs.readFileSync(paths.image);
    if (!buffer.length || !metadata.width || !metadata.height) return null;
    return {
      dataUrl: `data:${metadata.mime || 'image/jpeg'};base64,${buffer.toString('base64')}`,
      width: Number(metadata.width) || 0,
      height: Number(metadata.height) || 0,
      hasExif: Boolean(metadata.hasExif)
    };
  } catch {
    return null;
  }
}

function pruneDiskThumbnailCache(directory) {
  const now = Date.now();
  if (now - lastThumbnailCachePrune < 60 * 1000) return;
  lastThumbnailCachePrune = now;
  try {
    const entries = fs.readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.thumb'))
      .map((entry) => {
        const filePath = path.join(directory, entry.name);
        return { filePath, modified: fs.statSync(filePath).mtimeMs };
      });
    if (entries.length <= MAX_DISK_THUMBNAILS) return;
    entries.sort((left, right) => left.modified - right.modified);
    for (const entry of entries.slice(0, entries.length - MAX_DISK_THUMBNAILS)) {
      const metadataPath = entry.filePath.replace(/\.thumb$/, '.json');
      try { fs.unlinkSync(entry.filePath); } catch {}
      try { fs.unlinkSync(metadataPath); } catch {}
    }
  } catch {
    // A thumbnail cache cleanup failure must not interrupt folder loading.
  }
}

function writeDiskThumbnail(signature, result, buffer, mime) {
  try {
    const paths = thumbnailDiskPaths(signature);
    fs.mkdirSync(paths.directory, { recursive: true });
    fs.writeFileSync(paths.image, buffer);
    fs.writeFileSync(paths.metadata, JSON.stringify({
      width: result.width,
      height: result.height,
      hasExif: result.hasExif,
      mime
    }));
    pruneDiskThumbnailCache(paths.directory);
  } catch {
    // Memory caching remains available on read-only or restricted systems.
  }
}

function rememberThumbnail(filePath, stat, signature, result) {
  thumbnailCache.delete(signature);
  thumbnailCache.set(signature, result);
  while (thumbnailCache.size > MAX_THUMBNAIL_CACHE) {
    thumbnailCache.delete(thumbnailCache.keys().next().value);
  }
  scanRecordCache.set(filePath, {
    modified: stat.mtimeMs,
    changed: stat.ctimeMs,
    bytes: stat.size,
    width: result.width,
    height: result.height,
    hasExif: result.hasExif
  });
  return result;
}

function thumbnailData(filePath, stat) {
  const signature = imageFileSignature(filePath, stat);
  const cached = thumbnailCache.get(signature);
  if (cached) {
    thumbnailCache.delete(signature);
    thumbnailCache.set(signature, cached);
    return rememberThumbnail(filePath, stat, signature, cached);
  }

  const diskCached = readDiskThumbnail(signature);
  if (diskCached) return rememberThumbnail(filePath, stat, signature, diskCached);

  const source = nativeImageFromSupportedPath(filePath);
  const hasExif = hasMeaningfulExif(filePath);
  if (source.isEmpty()) {
    return rememberThumbnail(filePath, stat, signature, {
      dataUrl: '', width: 0, height: 0, hasExif
    });
  }
  const size = source.getSize();
  const scale = Math.min(1, 480 / Math.max(size.width, size.height));
  const thumbnail = scale < 1
    ? source.resize({
        width: Math.max(1, Math.round(size.width * scale)),
        height: Math.max(1, Math.round(size.height * scale)),
        quality: 'good'
      })
    : source;
  let mime = 'image/jpeg';
  let buffer = thumbnail.toJPEG(80);
  if (!buffer.length) {
    mime = 'image/png';
    buffer = thumbnail.toPNG();
  }
  const result = {
    dataUrl: `data:${mime};base64,${buffer.toString('base64')}`,
    width: size.width,
    height: size.height,
    hasExif
  };
  if (buffer.length) writeDiskThumbnail(signature, result, buffer, mime);
  return rememberThumbnail(filePath, stat, signature, result);
}

async function mapWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const run = async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  };
  await Promise.all(Array.from(
    { length: Math.min(Math.max(1, concurrency), items.length || 1) },
    run
  ));
  return results;
}

async function loadThumbnail(_event, filePath) {
  const resolved = validatedImagePath(filePath);
  const stat = await fs.promises.stat(resolved);
  return thumbnailData(resolved, stat);
}

async function scanSource(_event, id) {
  const source = await findSourceById(id);
  if (!source) throw new Error('선택한 폴더를 찾지 못했습니다.');

  const imagePaths = source.type === 'files'
    ? importedFilePaths.slice(0, MAX_IMPORTED_FILES)
    : await collectImagePaths(source.path, source.recursive);
  const scanned = await mapWithConcurrency(imagePaths, 32, async (filePath) => {
    try {
      const stat = await fs.promises.stat(filePath);
      const cached = scanRecordCache.get(filePath);
      const unchanged = cached &&
        cached.modified === stat.mtimeMs &&
        cached.changed === stat.ctimeMs &&
        cached.bytes === stat.size;
      const record = unchanged ? cached : {
        modified: stat.mtimeMs,
        changed: stat.ctimeMs,
        bytes: stat.size,
        width: 0,
        height: 0,
        hasExif: null
      };
      scanRecordCache.set(filePath, record);
      return {
        id: crypto.createHash('sha1').update(filePath).digest('hex').slice(0, 16),
        path: filePath,
        name: path.basename(filePath),
        relativeFolder: source.type === 'files'
          ? path.basename(path.dirname(filePath)) || '.'
          : path.relative(source.path, path.dirname(filePath)) || '.',
        extension: path.extname(filePath).slice(1).toUpperCase(),
        modified: stat.mtimeMs,
        changed: stat.ctimeMs,
        bytes: stat.size,
        width: record.width || 0,
        height: record.height || 0,
        thumbnail: '',
        hasExif: typeof record.hasExif === 'boolean' ? record.hasExif : null
      };
    } catch {
      // A file may disappear while Resolve is replacing a render.
      return null;
    }
  });
  const images = scanned.filter(Boolean);

  while (scanRecordCache.size > MAX_SCAN_IMAGES * 4) {
    scanRecordCache.delete(scanRecordCache.keys().next().value);
  }

  images.sort((left, right) => right.modified - left.modified);
  return {
    source,
    images,
    truncated: imagePaths.length >= MAX_SCAN_IMAGES
  };
}

function notifyChanged() {
  clearTimeout(changeTimer);
  changeTimer = setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('exif-frame:library-changed');
    }
  }, 250);
}

function syncWatchers(sources) {
  const wanted = new Map(
    sources
      .filter((source) => source.watch && source.type !== 'recent')
      .map((source) => [source.id, source])
  );

  for (const [id, watcher] of watchers) {
    if (!wanted.has(id)) {
      watcher.close();
      watchers.delete(id);
    }
  }

  for (const [id, source] of wanted) {
    if (watchers.has(id)) continue;
    try {
      const watcher = fs.watch(
        source.path,
        { recursive: source.recursive },
        (_eventType, filename) => {
          if (!filename || isImageFile(String(filename))) notifyChanged();
        }
      );
      watcher.on('error', () => {
        watcher.close();
        watchers.delete(id);
      });
      watchers.set(id, watcher);
    } catch {
      // Manual refresh remains available if a filesystem cannot be watched.
    }
  }
}

async function openSource(_event, id) {
  const source = await findSourceById(id);
  if (!source) return false;
  const folderPath = source.type === 'files' && importedFilePaths[0]
    ? path.dirname(importedFilePaths[0])
    : source.path;
  return (await shell.openPath(folderPath)) === '';
}

async function revealImage(_event, filePath) {
  if (typeof filePath !== 'string' || !isImageFile(filePath)) return false;
  if (!fs.existsSync(filePath)) return false;
  shell.showItemInFolder(filePath);
  return true;
}

async function openOutputFolder(_event, outputPath) {
  const resolved = validatedImagePath(outputPath);
  return (await shell.openPath(path.dirname(resolved))) === '';
}

async function openBlehaTV() {
  await shell.openExternal('https://www.youtube.com/@blehaTV');
  return true;
}

async function cleanupResolve() {
  for (const watcher of watchers.values()) watcher.close();
  watchers.clear();
  for (const proxyPath of new Set(tiffProxyCache.values())) {
    try {
      if (fs.existsSync(proxyPath)) fs.unlinkSync(proxyPath);
    } catch {
      // Temporary TIFF previews are also safe for the OS to remove later.
    }
  }
  tiffProxyCache.clear();
  if (!initialized) return true;
  if (renderCallbackRegistered) {
    try {
      WorkflowIntegration.DeregisterCallback('RenderStop');
    } catch {
      // Ignore callback cleanup differences between versions.
    }
  }
  const success = Boolean(await WorkflowIntegration.CleanUp());
  initialized = false;
  resolveObject = null;
  renderCallbackRegistered = false;
  return success;
}

// ──────────────────────────────────────────
// Photo Album API 점검 (Resolve 21.2+)
// '다빈치에서 가져오기' 재구현이 가능한지 실제로 호출해 확인한다.
// 속성 존재 여부는 Promise 프록시에서 신뢰할 수 없으므로 반드시 호출한다.
// ──────────────────────────────────────────
const PHOTO_API_MIN_VERSION = '21.2';

function photoApiCheckPath() {
  return settingsPath
    ? path.join(path.dirname(settingsPath), 'photo-api-check.json')
    : '';
}

async function probePhotoAlbum(projectObject, label) {
  const step = { bridge: label, reachedProject: Boolean(projectObject) };
  if (!projectObject) return step;

  try {
    step.albumCount = Number(await projectObject.GetPhotoAlbumCount());
  } catch (error) {
    step.albumCountError = String(error?.message || error);
  }

  let album = null;
  try {
    album = await projectObject.GetCurrentPhotoAlbum();
    step.hasCurrentAlbum = Boolean(album);
  } catch (error) {
    step.currentAlbumError = String(error?.message || error);
  }
  if (!album) return step;
  try { step.albumName = String(await album.GetName() || ''); } catch {}

  let item = null;
  try {
    item = await album.GetCurrentItem();
    step.hasCurrentItem = Boolean(item);
  } catch (error) {
    step.currentItemError = String(error?.message || error);
  }
  if (!item) return step;
  try { step.itemName = String(await item.GetName() || ''); } catch {}

  try {
    const mediaPoolItem = await item.GetMediaPoolItem();
    const properties = mediaPoolItem ? await mediaPoolItem.GetClipProperty() || {} : {};
    step.sourcePath = normalizedMediaPath(metadataValue([properties], [
      'File Path', 'Source File', 'Source Path', 'Path'
    ]));
  } catch (error) {
    step.mediaPoolItemError = String(error?.message || error);
  }

  try {
    const exported = await item.ExportFrame({
      outputType: 'encodedString',
      encodedImageFormat: 'jpg',
      maxDimension: 240,
      quality: 70
    });
    step.exportFrame = {
      success: Boolean(exported?.success),
      error: exported?.error || null,
      width: Number(exported?.width) || 0,
      height: Number(exported?.height) || 0,
      bytes: String(exported?.data || '').length
    };
  } catch (error) {
    step.exportFrameError = String(error?.message || error);
  }
  return step;
}

async function photoApiCheck() {
  const report = {
    checkedAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    minimumResolveVersion: PHOTO_API_MIN_VERSION
  };

  let promiseProject = null;
  try {
    const resolve = await getResolve();
    report.resolveVersion = resolve ? String(await resolve.GetVersionString() || '') : '';
    const manager = resolve && await resolve.GetProjectManager();
    promiseProject = manager && await manager.GetCurrentProject();
  } catch (error) {
    report.promiseProjectError = String(error?.message || error);
  }
  report.promiseApi = await probePhotoAlbum(promiseProject, 'promise');

  let directProject = null;
  try {
    const directResolve = getDirectResolve();
    const manager = directResolve && directResolve.GetProjectManager();
    directProject = manager && manager.GetCurrentProject();
  } catch (error) {
    report.directProjectError = String(error?.message || error);
  }
  report.directApi = await probePhotoAlbum(directProject, 'direct');

  const usable = (step) => Boolean(step && step.hasCurrentItem && step.exportFrame?.success);
  report.usableBridge = usable(report.promiseApi)
    ? 'promise'
    : usable(report.directApi) ? 'direct' : '';

  const reached = report.promiseApi.itemName || report.directApi.itemName || '';
  report.summary = report.usableBridge
    ? `사용 가능 · ${report.usableBridge} 브리지 · ${reached}`
    : '사용 불가';

  const filePath = photoApiCheckPath();
  if (filePath) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
      report.reportPath = filePath;
    } catch {
      report.reportPath = '';
    }
  }
  return report;
}

// ──────────────────────────────────────────
// Resolve Photo Album 직접 연결 (21.2+)
// GetCurrentItem() 이 지금 보고 있는 사진을 그대로 돌려주므로
// 캡처 이미지와 원본을 맞춰보던 과정이 통째로 필요 없다.
// ──────────────────────────────────────────
async function currentPhotoAlbumItem() {
  const resolve = await getResolve();
  if (!resolve) throw new Error('DaVinci Resolve 연결을 초기화하지 못했습니다.');
  const projectManager = await resolve.GetProjectManager();
  const project = projectManager && await projectManager.GetCurrentProject();
  if (!project) throw new Error('열려 있는 Resolve 프로젝트가 없습니다.');
  if (typeof project.GetCurrentPhotoAlbum !== 'function') {
    throw new Error('이 Resolve 버전에는 Photo Album 연결이 없습니다. Resolve 21.2 이상이 필요합니다.');
  }
  const album = await project.GetCurrentPhotoAlbum();
  if (!album) {
    throw new Error('열려 있는 Photo Album이 없습니다. Resolve Photo 페이지에서 앨범을 열어주세요.');
  }
  const item = await album.GetCurrentItem();
  if (!item) throw new Error('앨범에서 선택된 사진을 찾지 못했습니다.');
  return { project, album, item };
}

async function photoSourcePath(item) {
  try {
    const mediaPoolItem = await item.GetMediaPoolItem();
    if (!mediaPoolItem) return '';
    const properties = await mediaPoolItem.GetClipProperty() || {};
    return normalizedMediaPath(metadataValue([properties], [
      'File Path', 'Source File', 'Source Path', 'Path'
    ]));
  } catch {
    return '';
  }
}

// 사진이 바뀌었는지, 그레이딩이 바뀌었는지 판별할 지문.
// 한 번 읽는 비용이 1ms 안쪽이라 짧은 주기로 돌려도 부담이 없다.
async function photoFingerprint() {
  try {
    const { album, item } = await currentPhotoAlbumItem();
    const parts = [await item.GetUniqueId()];
    try { parts.push(JSON.stringify(await item.GetCDL(1))); } catch { parts.push(''); }
    try { parts.push(JSON.stringify(await item.GetProperties())); } catch { parts.push(''); }
    try { parts.push(String((await item.GetCurrentVersion())?.versionName || '')); } catch { parts.push(''); }
    return {
      available: true,
      albumName: String(await album.GetName() || ''),
      name: String(await item.GetName() || ''),
      fingerprint: crypto.createHash('sha1').update(parts.join('\u0000')).digest('hex')
    };
  } catch (error) {
    return { available: false, reason: String(error?.message || error) };
  }
}

// 그레이딩이 적용된 현재 사진을 메모리로 받아온다. 파일을 만들지 않는다.
async function photoSnapshot(_event, options = {}) {
  const { item } = await currentPhotoAlbumItem();
  const requested = Number(options.maxDimension);
  const maxDimension = Number.isFinite(requested) && requested > 0
    ? Math.max(240, Math.min(4000, Math.round(requested)))
    : 0;
  const exported = await item.ExportFrame({
    outputType: 'encodedString',
    encodedImageFormat: 'jpg',
    maxDimension,
    quality: maxDimension ? 88 : 97
  });
  if (!exported || !exported.success || !exported.data) {
    throw new Error(exported?.error || '현재 사진을 가져오지 못했습니다.');
  }

  const sourcePath = await photoSourcePath(item);
  const name = String(await item.GetName() || path.basename(sourcePath) || 'Resolve Photo');
  let metadata = {};
  if (sourcePath && fs.existsSync(sourcePath)) {
    try {
      metadata = displayExif(sourcePath);
    } catch {
      metadata = {};
    }
  }
  if (!hasCameraMetadata(metadata)) {
    try {
      const mediaPoolItem = await item.GetMediaPoolItem();
      const fallback = await metadataFromMediaPoolItem(mediaPoolItem, [sourcePath]);
      metadata = mergeCameraMetadata(metadata, fallback);
    } catch {
      // 원본 파일에서 읽은 값만으로 진행한다.
    }
  }

  return {
    photoUid: String(await item.GetUniqueId() || ''),
    name,
    sourcePath,
    dataUrl: `data:image/jpeg;base64,${exported.data}`,
    width: Number(exported.width) || 0,
    height: Number(exported.height) || 0,
    metadata
  };
}

// ──────────────────────────────────────────
// 업데이트 알림
// bulha-apps 저장소의 update.json 하나를 모든 앱이 공유하고,
// 각자 자기 앱 ID 칸만 읽는다.
// ──────────────────────────────────────────
function compareVersions(left, right) {
  const parse = (value) => String(value || '').trim().replace(/^v/i, '')
    .split(/[.\-+]/).map((part) => Number.parseInt(part, 10))
    .filter((part) => Number.isFinite(part));
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const x = a[index] || 0;
    const y = b[index] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function fetchUpdateFeed() {
  return new Promise((resolve, reject) => {
    const query = new URLSearchParams({
      app: PLUGIN_ID, v: APP_VERSION, os: process.platform, osv: os.release()
    });
    const request = net.request({ method: 'GET', url: `${UPDATE_FEED_URL}?${query}` });
    const timer = setTimeout(() => {
      try { request.abort(); } catch {}
      reject(new Error('업데이트 확인 시간이 초과되었습니다.'));
    }, UPDATE_REQUEST_TIMEOUT_MS);
    request.on('response', (response) => {
      if (response.statusCode !== 200) {
        clearTimeout(timer);
        response.resume();
        reject(new Error(`업데이트 정보를 받지 못했습니다 (${response.statusCode}).`));
        return;
      }
      const chunks = [];
      let bytes = 0;
      response.on('data', (chunk) => {
        bytes += chunk.length;
        if (bytes > 512 * 1024) { try { request.abort(); } catch {} return; }
        chunks.push(chunk);
      });
      response.on('end', () => {
        clearTimeout(timer);
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          reject(new Error('업데이트 정보 형식이 올바르지 않습니다.'));
        }
      });
    });
    request.on('error', (error) => { clearTimeout(timer); reject(error); });
    request.end();
  });
}

function storedUpdateState(settings = readSettings()) {
  const stored = settings.update && typeof settings.update === 'object' ? settings.update : {};
  return {
    lastCheckedAt: Number(stored.lastCheckedAt) || 0,
    skippedVersion: String(stored.skippedVersion || ''),
    cached: stored.cached && typeof stored.cached === 'object' ? stored.cached : null
  };
}

function updateSummary(entry, skippedVersion) {
  const latest = String(entry?.latestVersion || '').trim();
  if (!latest) return { status: 'unknown', reason: '버전 정보가 비어 있습니다.' };
  const minimum = String(entry?.minimumVersion || '').trim();
  const behind = compareVersions(latest, APP_VERSION) > 0;
  const required = Boolean(minimum) && compareVersions(minimum, APP_VERSION) > 0;
  return {
    status: behind ? 'update' : 'current',
    currentVersion: APP_VERSION,
    latestVersion: latest,
    required,
    skipped: !required && skippedVersion === latest,
    releasedAt: String(entry?.releasedAt || ''),
    downloadUrl: String(entry?.downloads?.[process.platform] || entry?.downloadUrl || ''),
    releaseNotesUrl: String(entry?.releaseNotesUrl || ''),
    notes: Array.isArray(entry?.notes)
      ? entry.notes.slice(0, 12).map((note) => String(note).slice(0, 200))
      : []
  };
}

async function checkForUpdate(_event, options = {}) {
  const stored = storedUpdateState();
  const fresh = Date.now() - stored.lastCheckedAt < UPDATE_CHECK_INTERVAL_MS;
  if (!options.force && fresh && stored.cached) {
    return { ...updateSummary(stored.cached, stored.skippedVersion), cached: true };
  }
  let feed = null;
  try {
    feed = await fetchUpdateFeed();
  } catch (error) {
    // 오프라인 편집실이 많다. 실패는 조용히 넘기고 마지막으로 받은 정보를 쓴다.
    return stored.cached
      ? { ...updateSummary(stored.cached, stored.skippedVersion), cached: true }
      : { status: 'unknown', reason: String(error?.message || error) };
  }
  const entry = feed && feed.apps && typeof feed.apps === 'object'
    ? feed.apps[PLUGIN_ID]
    : null;
  const settings = readSettings();
  settings.update = {
    lastCheckedAt: Date.now(),
    skippedVersion: stored.skippedVersion,
    cached: entry || null
  };
  writeSettings(settings);
  return entry
    ? updateSummary(entry, stored.skippedVersion)
    : { status: 'unknown', reason: '이 앱의 업데이트 정보가 아직 없습니다.' };
}

function skipUpdateVersion(_event, version) {
  const settings = readSettings();
  const stored = storedUpdateState(settings);
  settings.update = { ...stored, skippedVersion: String(version || '').slice(0, 40) };
  writeSettings(settings);
  return true;
}

async function openUpdateDownload(_event, targetUrl) {
  let parsed = null;
  try {
    parsed = new URL(String(targetUrl || ''));
  } catch {
    throw new Error('다운로드 주소가 올바르지 않습니다.');
  }
  if (parsed.protocol !== 'https:' || !UPDATE_DOWNLOAD_HOSTS.has(parsed.hostname)) {
    throw new Error('허용되지 않은 다운로드 주소입니다.');
  }
  await shell.openExternal(parsed.toString());
  return true;
}

function registerHandlers() {
  ipcMain.handle('exif-frame:presets', () => readPresets());
  ipcMain.handle('exif-frame:photo-api-check', photoApiCheck);
  ipcMain.handle('exif-frame:check-update', checkForUpdate);
  ipcMain.handle('exif-frame:skip-update-version', skipUpdateVersion);
  ipcMain.handle('exif-frame:open-update-download', openUpdateDownload);
  ipcMain.handle('exif-frame:photo-fingerprint', () => photoFingerprint());
  ipcMain.handle('exif-frame:photo-snapshot', photoSnapshot);
  ipcMain.handle('exif-frame:adjustment-presets', () => adjustmentPresets());
  ipcMain.handle('exif-frame:save-adjustment-preset', saveAdjustmentPreset);
  ipcMain.handle('exif-frame:delete-adjustment-preset', deleteAdjustmentPreset);
  ipcMain.handle('exif-frame:library-state', libraryState);
  ipcMain.handle('exif-frame:choose-folder', chooseFolder);
  ipcMain.handle('exif-frame:set-output-folder-options', setOutputFolderOptions);
  ipcMain.handle('exif-frame:choose-files', chooseFiles);
  ipcMain.handle('exif-frame:choose-custom-logo', chooseCustomLogo);
  ipcMain.handle('exif-frame:import-files', importFiles);
  ipcMain.handle('exif-frame:remove-source', removeSource);
  ipcMain.handle('exif-frame:scan-source', scanSource);
  ipcMain.handle('exif-frame:load-thumbnail', loadThumbnail);
  ipcMain.handle('exif-frame:load-image', loadImageForRender);
  ipcMain.handle('exif-frame:save-rendered-image', saveRenderedImage);
  ipcMain.handle('exif-frame:open-output-folder', openOutputFolder);
  ipcMain.handle('exif-frame:open-source', openSource);
  ipcMain.handle('exif-frame:reveal-image', revealImage);
  ipcMain.handle('exif-frame:open-bleha-tv', openBlehaTV);
  ipcMain.handle('exif-frame:cleanup', cleanupResolve);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 920,
    minHeight: 660,
    useContentSize: true,
    backgroundColor: '#f4f6f8',
    title: APP_NAME,
    icon: APP_ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.setMenu(null);
  mainWindow.loadFile('index.html');
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  settingsPath = path.join(app.getPath('userData'), 'library-settings.json');
  if (app.dock) app.dock.setIcon(APP_ICON_PATH);
  registerHandlers();
  createWindow();
});

app.on('before-quit', () => {
  cleanupResolve().catch(() => {});
});

app.on('window-all-closed', () => {
  app.quit();
});
