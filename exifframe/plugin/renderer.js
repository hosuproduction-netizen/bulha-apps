'use strict';

const demoSources = [
  {
    id: 'demo-sync',
    type: 'sync',
    path: '/Pictures/Watched Exports',
    label: '폴더 동기화',
    recursive: true,
    watch: true,
    persistent: true
  },
  {
    id: 'demo-project',
    type: 'project',
    path: '/Pictures/Resolve Exports',
    label: 'Resolve 출력',
    recursive: true,
    watch: true,
    persistent: true
  },
  {
    id: 'demo-favorite',
    type: 'favorite',
    path: '/Pictures/Travel',
    label: '여행 사진',
    recursive: true,
    watch: true,
    persistent: true
  },
  {
    id: 'demo-temporary',
    type: 'temporary',
    path: '/Desktop/Selection',
    label: 'Selection',
    recursive: true,
    watch: true,
    persistent: false
  }
];

const demoOutputFolder = {
  basePath: '/Pictures/EXIF 프레임/브라우저 미리보기',
  path: '/Pictures/EXIF 프레임/브라우저 미리보기/EXIF Framed',
  useSubfolder: true,
  customized: false
};

const demoImages = Array.from({ length: 10 }, (_, index) => ({
  id: `demo-${index}`,
  path: `/Pictures/Resolve Exports/photo_${String(index + 1).padStart(2, '0')}.jpg`,
  name: `photo_${String(index + 1).padStart(2, '0')}.jpg`,
  relativeFolder: index > 5 ? 'Final Selects' : '.',
  extension: index === 8 ? 'PNG' : 'JPG',
  modified: Date.now() - index * 3600 * 1000,
  bytes: 4_200_000 + index * 120_000,
  width: 6000,
  height: 4000,
  thumbnail: 'assets/demo-landscape.png',
  hasExif: index !== 3 && index !== 8
}));

const BRAND_DEFINITIONS = [
  { id: 'NIKON', label: 'Nikon', file: 'nikon.png', terms: ['NIKON'] },
  { id: 'CANON', label: 'Canon', file: 'canon.png', terms: ['CANON'] },
  { id: 'SONY', label: 'Sony', file: 'sony.svg', terms: ['SONY'] },
  { id: 'FUJIFILM', label: 'Fujifilm', file: 'fujifilm.png', terms: ['FUJIFILM', 'FUJI PHOTO FILM'] },
  { id: 'HASSELBLAD', label: 'Hasselblad', file: 'hasselblad.png', terms: ['HASSELBLAD'] },
  { id: 'LEICA', label: 'Leica', file: 'leica.png', terms: ['LEICA'] },
  { id: 'PANASONIC', label: 'Panasonic', file: 'panasonic.png', terms: ['PANASONIC'] },
  { id: 'RICOH', label: 'Ricoh', file: 'ricoh.png', terms: ['RICOH'] },
  { id: 'SIGMA', label: 'Sigma', file: 'sigma.svg', terms: ['SIGMA'] },
  { id: 'SAMSUNG', label: 'Samsung', file: 'samsung.png', terms: ['SAMSUNG'] },
  { id: 'DJI', label: 'DJI', file: 'dji.png', terms: ['DJI'] },
  { id: 'APPLE', label: 'Apple', file: 'apple.svg', terms: ['APPLE'] }
];

const BRAND_ASSETS = new Map(
  BRAND_DEFINITIONS
    .filter((brand) => brand.file)
    .map((brand) => [brand.id, `assets/logos/${brand.file}`])
);
const WHITE_ON_DARK_LOGOS = new Set([
  'SONY', 'FUJIFILM', 'HASSELBLAD', 'PANASONIC', 'SIGMA', 'SAMSUNG',
  'APPLE'
]);
const REFERENCE_LOGO_RIGHT_BIASED = new Set([
  'APPLE', 'DJI', 'SAMSUNG', 'LEICA', 'NIKON'
]);
const DEFAULT_RIGHT_LOGO_BRANDS = new Set([
  'CANON', 'SONY', 'FUJIFILM', 'HASSELBLAD', 'PANASONIC', 'RICOH', 'SIGMA'
]);
const METADATA_FIELDS = [
  'make', 'model', 'lens', 'iso', 'focalLength', 'aperture', 'shutter', 'date'
];
const ADJUSTMENT_PRESET_KEYS = [
  'infoLayout', 'textScale', 'secondaryScale', 'textOffsetY', 'frameScale',
  'bandScale', 'logoScale', 'logoOffsetX', 'logoOffsetY', 'background',
  'foreground', 'showExif', 'showDate', 'showLens', 'showLogo', 'outputFormat',
  'jpegQuality'
];
const DEMO_ADJUSTMENT_PRESET_STORAGE_KEY = 'exif-frame-adjustment-presets';

function demoAdjustmentPresets() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DEMO_ADJUSTMENT_PRESET_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeDemoAdjustmentPresets(presets) {
  localStorage.setItem(DEMO_ADJUSTMENT_PRESET_STORAGE_KEY, JSON.stringify(presets));
}

const bridge = window.exifFrame || {
  presets: async () => {
    const response = await fetch('data/presets.json');
    return (await response.json()).presets;
  },
  checkUpdate: async () => ({ status: 'unknown', reason: '브라우저 미리보기' }),
  skipUpdateVersion: async () => true,
  openUpdateDownload: async () => true,
  photoFingerprint: async () => ({ available: false, reason: '브라우저 미리보기' }),
  photoSnapshot: async () => { throw new Error('브라우저 미리보기에서는 Resolve에 연결할 수 없습니다.'); },
  photoApiCheck: async () => ({
    usableBridge: '', summary: '브라우저 미리보기에서는 확인할 수 없습니다.'
  }),
  adjustmentPresets: async () => demoAdjustmentPresets(),
  saveAdjustmentPreset: async (payload) => {
    const presets = demoAdjustmentPresets();
    const name = String(payload.name || '').trim();
    const existingIndex = presets.findIndex((preset) =>
      (payload.id && preset.id === payload.id) ||
      String(preset.name || '').toLocaleLowerCase('ko-KR') === name.toLocaleLowerCase('ko-KR'));
    const existing = existingIndex >= 0 ? presets[existingIndex] : null;
    const saved = {
      ...payload,
      id: existing?.id || `preset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      updatedAt: Date.now()
    };
    if (existingIndex >= 0) presets.splice(existingIndex, 1, saved);
    else presets.push(saved);
    presets.sort((left, right) => right.updatedAt - left.updatedAt);
    writeDemoAdjustmentPresets(presets);
    return { presets, savedId: saved.id };
  },
  deleteAdjustmentPreset: async (presetId) => {
    const presets = demoAdjustmentPresets().filter((preset) => preset.id !== presetId);
    writeDemoAdjustmentPresets(presets);
    return presets;
  },
  libraryState: async () => ({
    projectName: '브라우저 미리보기',
    projectKey: 'demo',
    page: 'fusion',
    captureFormat: 'jpeg',
    outputFolder: { ...demoOutputFolder },
    sources: demoSources
  }),
  setOutputFolderOptions: async ({ useSubfolder }) => {
    demoOutputFolder.useSubfolder = useSubfolder !== false;
    demoOutputFolder.path = demoOutputFolder.useSubfolder
      ? `${demoOutputFolder.basePath}/EXIF Framed`
      : demoOutputFolder.basePath;
    return bridge.libraryState();
  },
  chooseFolder: async () => bridge.libraryState(),
  chooseFiles: async () => ({
    library: await bridge.libraryState(),
    sourceId: demoSources[0].id,
    acceptedPaths: demoImages.slice(0, 4).map((image) => image.path),
    rejectedCount: 0
  }),
  chooseCustomLogo: async () => ({ canceled: true }),
  importFiles: async () => ({
    library: await bridge.libraryState(),
    sourceId: demoSources[0].id,
    acceptedPaths: demoImages.slice(0, 4).map((image) => image.path),
    rejectedCount: 0
  }),
  getPathForFile: (file) => file.path || file.name,
  removeSource: async () => bridge.libraryState(),
  scanSource: async (sourceId) => ({
    source: demoSources.find((source) => source.id === sourceId) || demoSources[0],
    images: demoImages,
    truncated: false
  }),
  loadThumbnail: async () => ({
    dataUrl: 'assets/demo-landscape.png',
    width: 1536,
    height: 1024,
    hasExif: true
  }),
  loadImage: async (filePath) => ({
    path: filePath,
    dataUrl: 'assets/demo-landscape.png',
    width: 1536,
    height: 1024,
    metadata: {
      make: 'NIKON CORPORATION',
      model: 'NIKON Z5II',
      lens: 'NIKKOR Z 24-120mm f/4 S',
      brand: 'NIKON',
      iso: 'ISO800',
      focalLength: '58mm',
      aperture: 'F4',
      shutter: '1/400s',
      date: '2025/10/30 12:17:07'
    }
  }),
  saveRenderedImage: async ({ sourcePath, presetId, outputFormat }) => ({
    outputPath: `${sourcePath}_${presetId}.${{
      jpeg: 'jpg', png: 'png', tiff: 'tiff'
    }[outputFormat] || 'jpg'}`,
    bytes: 2400000,
    exifPreserved: true,
    metadataPreserved: true
  }),
  openOutputFolder: async () => true,
  openSource: async () => true,
  revealImage: async () => true,
  openBlehaTV: async () => true,
  onLibraryChanged: () => {},
  cleanup: async () => true
};

// Windows에는 TIFF로 저장할 도구가 없어 TIFF 선택지를 숨깁니다.
const IS_WINDOWS = bridge.platform === 'win32';
const TIFF_EXPORT_SUPPORTED = !IS_WINDOWS;

function applyPlatformAdjustments() {
  if (!IS_WINDOWS) return;
  document.querySelectorAll('option[value="tiff"]').forEach((option) => option.remove());
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeValue.includes('JPEG·PNG·TIFF')) {
      node.nodeValue = node.nodeValue.replaceAll('JPEG·PNG·TIFF', 'JPEG·PNG');
    }
  }
  document.querySelectorAll('[title*="JPEG·PNG·TIFF"]').forEach((element) => {
    element.title = element.title.replaceAll('JPEG·PNG·TIFF', 'JPEG·PNG');
  });
}

const state = {
  view: 'editor',
  captureFormat: 'jpeg',
  library: null,
  sources: [],
  selectedSourceId: null,
  images: [],
  workImages: [],
  selectedImageIds: new Set(),
  dismissedImageIds: new Set(),
  imageSearch: '',
  imageSort: 'newest',
  presets: [],
  adjustmentPresets: [],
  selectedAdjustmentPresetId: '',
  adjustmentPresetBaselines: new Map(),
  framePresetBeforeAdjustmentPresetId: null,
  selectedPresetId: null,
  presetFilter: 'all',
  presetSearch: '',
  scanning: false,
  processing: false,
  previewIndex: 0,
  previewAspectRatio: 1,
  previewZoom: 1,
  previewPanX: 0,
  previewPanY: 0,
  previewBaseWidth: 0,
  previewBaseHeight: 0,
  photoApiReport: null,
  modalLocked: false,
  update: null,
  liveMode: false,
  adjustments: null,
  adjustmentsByImage: new Map(),
  presetByImage: new Map(),
  sourceMetadata: new Map(),
  metadataOverrides: new Map(),
  exportStatuses: new Map(),
  syncKnownImagesBySource: new Map(),
  lastOutputPath: ''
};

const elements = {};
let refreshTimer = null;
let previewToken = 0;
let fileDragDepth = 0;
let thumbnailObserver = null;
const logoCache = new Map();
const previewSourceCache = new Map();
const thumbnailPreviewCache = new Map();
const thumbnailRequests = new Map();
const MAX_RENDERER_THUMBNAILS = 500;


function setStatus(message, isError = false) {
  elements.statusText.textContent = message;
  elements.statusText.classList.toggle('error', isError);
}

function showAppModal(title, message, options = {}) {
  elements.appModalTitle.textContent = title;
  elements.appModalMessage.textContent = message;
  elements.appModalConfirmButton.textContent = options.confirmLabel || '확인';
  elements.appModalConfirmButton.onclick = () => hideAppModal(true);
  const imageSrc = String(options.imageSrc || '');
  elements.appModalImage.classList.toggle('hidden', !imageSrc);
  const modal = elements.appModalImage.closest('.app-modal');
  modal?.classList.toggle('has-image', Boolean(imageSrc));
  if (imageSrc) {
    elements.appModalImage.src = imageSrc;
    elements.appModalImage.alt = options.imageAlt || '';
  } else {
    elements.appModalImage.removeAttribute('src');
    elements.appModalImage.alt = '';
  }
  const candidates = Array.isArray(options.candidates) ? options.candidates : [];
  elements.appModalCandidates.replaceChildren();
  elements.appModalCandidates.classList.toggle('hidden', candidates.length === 0);
  modal?.classList.toggle('has-candidates', candidates.length > 0);
  for (const candidate of candidates) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'app-modal-candidate';
    const name = document.createElement('span');
    name.className = 'app-modal-candidate-name';
    name.textContent = candidate.fileName || '이름 없는 원본';
    const metadata = candidate.metadata || {};
    const camera = [metadata.make, metadata.model].filter(Boolean).join(' ');
    const exposure = [
      metadata.iso,
      metadata.focalLength,
      metadata.aperture,
      metadata.shutter
    ].filter(Boolean).join(' · ');
    const resolution = candidate.width && candidate.height
      ? `${candidate.width} × ${candidate.height}`
      : '';
    const detail = document.createElement('span');
    detail.className = 'app-modal-candidate-detail';
    detail.textContent = [camera, metadata.lens, exposure, resolution]
      .filter(Boolean)
      .join(' · ') || '촬영 정보 없음';
    button.append(name, detail);
    button.addEventListener('click', async () => {
      if (typeof options.onCandidate !== 'function') return;
      const buttons = [...elements.appModalCandidates.querySelectorAll('button')];
      buttons.forEach((item) => { item.disabled = true; });
      try {
        await options.onCandidate(candidate);
      } catch (error) {
        buttons.forEach((item) => { item.disabled = false; });
        setStatus(error.message || String(error), true);
      }
    });
    elements.appModalCandidates.appendChild(button);
  }
  const actions = Array.isArray(options.actions) ? options.actions : [];
  for (const [button, action] of [
    [elements.appModalSecondaryButton, actions[0]],
    [elements.appModalTertiaryButton, actions[1]]
  ]) {
    button.classList.toggle('hidden', !action);
    button.onclick = null;
    if (!action) continue;
    button.textContent = action.label;
    button.onclick = () => action.onSelect();
  }
  elements.appModalConfirmButton.classList.toggle('hidden', options.hideConfirm === true);
  state.modalLocked = options.locked === true;
  elements.appModalOverlay.classList.remove('hidden');
  elements.appModalOverlay.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => {
    (elements.appModalCandidates.querySelector('button') ||
      elements.appModalConfirmButton).focus();
  });
}

function hideAppModal(force = false) {
  if (state.modalLocked && !force) return;
  state.modalLocked = false;
  elements.appModalSecondaryButton.classList.add('hidden');
  elements.appModalTertiaryButton.classList.add('hidden');
  elements.appModalConfirmButton.classList.remove('hidden');
  elements.appModalOverlay.classList.add('hidden');
  elements.appModalOverlay.setAttribute('aria-hidden', 'true');
  elements.appModalCandidates.replaceChildren();
  elements.appModalCandidates.classList.add('hidden');
  elements.appModalCandidates.closest('.app-modal')?.classList.remove('has-candidates');
  elements.appModalConfirmButton.textContent = '확인';
  elements.temporaryFolderButton.focus();
}


function selectedSource() {
  return state.sources.find((source) => source.id === state.selectedSourceId) || null;
}

function selectedPreset() {
  return state.presets.find((preset) => preset.id === state.selectedPresetId) || null;
}

function presetForImage(image) {
  const presetId = image && state.presetByImage.get(image.id);
  return state.presets.find((preset) => preset.id === presetId)
    || selectedPreset()
    || state.presets[0]
    || null;
}

function adjustmentsForImage(image, preset = presetForImage(image)) {
  if (!image || !preset) return preset ? defaultAdjustments(preset) : null;
  let adjustments = state.adjustmentsByImage.get(image.id);
  if (!adjustments) {
    adjustments = defaultAdjustments(preset);
    state.adjustmentsByImage.set(image.id, adjustments);
  }
  return adjustments;
}

function activateImageSettings(image) {
  if (!image) return;
  const preset = presetForImage(image);
  if (!preset) return;
  state.selectedPresetId = preset.id;
  state.presetByImage.set(image.id, preset.id);
  state.adjustments = adjustmentsForImage(image, preset);
  elements.editorPresetName.textContent = preset.name;
  syncAdjustmentControls();
  syncFrameStyleButtons();
  syncInfoLayoutButtons();
}

function selectedImages() {
  const images = state.view === 'editor' ? state.workImages : state.images;
  return images.filter((image) => state.selectedImageIds.has(image.id));
}

function toggleAllEditorSelection() {
  const images = state.workImages;
  if (!images.length) return;
  const allSelected = images.every((image) => state.selectedImageIds.has(image.id));
  for (const image of images) {
    if (allSelected) state.selectedImageIds.delete(image.id);
    else state.selectedImageIds.add(image.id);
  }
  renderEditorFilmstrip();
  updateActionBar();
  setStatus(allSelected
    ? '이번 내보내기 선택을 모두 해제했습니다.'
    : `${images.length}개 사진을 모두 내보내기로 선택했습니다.`);
}

function moveEditorSelection(direction) {
  if (!state.workImages.length) return;
  const nextIndex = Math.max(
    0,
    Math.min(state.workImages.length - 1, state.previewIndex + direction)
  );
  if (nextIndex === state.previewIndex) return;
  state.previewIndex = nextIndex;
  const image = state.workImages[nextIndex];
  activateImageSettings(image);
  renderEditorPreview({ syncMetadata: true, revealFilmstrip: true });
  setStatus(`${nextIndex + 1}/${state.workImages.length} · ${image.name}`);
}

function removeImageFromWorklist(imageId) {
  const index = state.workImages.findIndex((image) => image.id === imageId);
  if (index < 0) return;
  const [removed] = state.workImages.splice(index, 1);
  state.selectedImageIds.delete(imageId);
  state.sourceMetadata.delete(imageId);
  state.metadataOverrides.delete(imageId);
  state.adjustmentsByImage.delete(imageId);
  state.presetByImage.delete(imageId);
  state.adjustmentPresetBaselines.delete(imageId);
  state.exportStatuses.delete(imageId);

  if (index < state.previewIndex) state.previewIndex -= 1;
  if (index === state.previewIndex) {
    state.previewIndex = Math.min(index, state.workImages.length - 1);
  }
  state.previewIndex = Math.max(0, state.previewIndex);
  renderEditorPreview({ syncMetadata: true, revealFilmstrip: true });
  updateActionBar();
  setStatus(`${removed.name}을 작업 목록에서 제거했습니다. 원본 파일은 그대로 유지됩니다.`);
}

function addImagesToWorklist(images) {
  const activeAdjustmentPreset = state.adjustmentPresets.find((preset) =>
    preset.id === state.selectedAdjustmentPresetId);
  const activeFramePreset = activeAdjustmentPreset
    ? state.presets.find((preset) => preset.id === activeAdjustmentPreset.framePresetId)
      || selectedPreset()
    : null;
  const baselineFramePreset = state.presets.find((preset) =>
    preset.id === state.framePresetBeforeAdjustmentPresetId)
    || state.presets[0]
    || selectedPreset();
  for (const image of images) {
    if (!image || !image.id) continue;
    const existingIndex = state.workImages.findIndex((item) => item.id === image.id);
    if (existingIndex === -1) {
      state.workImages.push(image);
    } else {
      state.workImages[existingIndex] = image;
    }
    if (activeAdjustmentPreset && !state.adjustmentPresetBaselines.has(image.id)) {
      const previousPreset = state.presets.find((preset) =>
        preset.id === state.presetByImage.get(image.id)) || baselineFramePreset;
      const previousAdjustments = state.adjustmentsByImage.get(image.id)
        || (previousPreset ? defaultAdjustments(previousPreset) : null);
      if (previousPreset && previousAdjustments) {
        state.adjustmentPresetBaselines.set(image.id, {
          presetId: previousPreset.id,
          adjustments: { ...previousAdjustments }
        });
      }
    }
    if (!state.presetByImage.has(image.id) && (activeFramePreset || state.selectedPresetId)) {
      state.presetByImage.set(image.id, activeFramePreset?.id || state.selectedPresetId);
    }
    if (!state.adjustmentsByImage.has(image.id)) {
      const preset = activeFramePreset || presetForImage(image) || selectedPreset();
      if (preset) {
        state.adjustmentsByImage.set(
          image.id,
          activeAdjustmentPreset
            ? normalizedPresetAdjustmentValues(preset, activeAdjustmentPreset.adjustments)
            : defaultAdjustments(preset)
        );
      }
    }
    if (!state.exportStatuses.has(image.id)) {
      state.exportStatuses.set(image.id, 'pending');
      // 불러온 사진은 바로 내보낼 수 있도록 기본 선택해 둔다.
      state.selectedImageIds.add(image.id);
    }
  }
}

function clearEditorWorklist() {
  state.workImages = [];
  state.selectedImageIds.clear();
  state.sourceMetadata.clear();
  state.metadataOverrides.clear();
  state.adjustmentsByImage.clear();
  state.presetByImage.clear();
  state.adjustmentPresetBaselines.clear();
  state.selectedAdjustmentPresetId = '';
  state.framePresetBeforeAdjustmentPresetId = null;
  state.exportStatuses.clear();
  state.previewIndex = 0;
  state.lastOutputPath = '';
  elements.editorPreviewImage.removeAttribute('src');
  elements.adjustmentPresetControl.value = '';
  elements.adjustmentPresetNameControl.value = '';
  syncAdjustmentPresetButtons();
  renderEditorPreview({ syncMetadata: true });
  setStatus('작업 목록을 비웠습니다. 사진을 새로 추가해주세요.');
  updateActionBar();
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  return `${Math.round(bytes / 1024)}KB`;
}

function imageThumbnailKey(image) {
  return [
    image?.path || '',
    image?.modified || 0,
    image?.changed || 0,
    image?.bytes || 0
  ].join(':');
}

function rememberRendererThumbnail(key, result) {
  thumbnailPreviewCache.delete(key);
  thumbnailPreviewCache.set(key, result);
  while (thumbnailPreviewCache.size > MAX_RENDERER_THUMBNAILS) {
    thumbnailPreviewCache.delete(thumbnailPreviewCache.keys().next().value);
  }
}

function updateImageSummaryLabels() {
  if (!elements.exifCount) return;
  const knownExif = state.images.filter((image) => image.hasExif === true).length;
  const pendingExif = state.images.filter((image) => image.hasExif === null).length;
  elements.exifCount.textContent = pendingExif
    ? `EXIF ${knownExif}개 · 확인 중 ${pendingExif}개`
    : `EXIF ${knownExif}개`;
}

function updateVisibleThumbnailElements(image, result, key) {
  for (const element of document.querySelectorAll('[data-thumbnail-key]')) {
    if (element.dataset.thumbnailKey !== key) continue;
    if (result.dataUrl) element.src = result.dataUrl;
    element.classList.remove('thumbnail-loading');
  }
  for (const card of document.querySelectorAll('[data-image-id]')) {
    if (card.dataset.imageId !== image.id) continue;
    const meta = card.querySelector('.image-meta');
    if (meta) {
      const dimensions = result.width && result.height
        ? `${result.width}×${result.height}`
        : '크기 확인 실패';
      meta.textContent = `${image.extension} · ${dimensions} · ${formatBytes(image.bytes)}`;
    }
    const badge = card.querySelector('.exif-badge');
    if (badge) {
      badge.textContent = result.hasExif ? 'EXIF' : 'NO EXIF';
      badge.classList.toggle('missing', !result.hasExif);
      badge.classList.remove('pending');
    }
  }
  updateImageSummaryLabels();
}

function applyThumbnailResult(image, result, key) {
  if (imageThumbnailKey(image) !== key) return;
  const records = [...state.images, ...state.workImages];
  for (const record of records) {
    if (record.id !== image.id || imageThumbnailKey(record) !== key) continue;
    record.thumbnail = result.dataUrl || '';
    record.width = Number(result.width) || 0;
    record.height = Number(result.height) || 0;
    record.hasExif = Boolean(result.hasExif);
  }
  rememberRendererThumbnail(key, result);
  updateVisibleThumbnailElements(image, result, key);
}

async function requestImageThumbnail(image) {
  const key = imageThumbnailKey(image);
  const cached = thumbnailPreviewCache.get(key);
  if (cached) {
    rememberRendererThumbnail(key, cached);
    applyThumbnailResult(image, cached, key);
    return cached;
  }
  if (thumbnailRequests.has(key)) return thumbnailRequests.get(key);
  const request = bridge.loadThumbnail(image.path)
    .then((result) => {
      applyThumbnailResult(image, result || {}, key);
      return result;
    })
    .catch(() => {
      for (const element of document.querySelectorAll('[data-thumbnail-key]')) {
        if (element.dataset.thumbnailKey !== key) continue;
        element.classList.remove('thumbnail-loading');
        element.classList.add('thumbnail-error');
      }
      return null;
    })
    .finally(() => thumbnailRequests.delete(key));
  thumbnailRequests.set(key, request);
  return request;
}

function ensureThumbnailObserver() {
  if (thumbnailObserver || !('IntersectionObserver' in window)) {
    return thumbnailObserver;
  }
  thumbnailObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      thumbnailObserver.unobserve(entry.target);
      const image = [...state.images, ...state.workImages].find((candidate) =>
        candidate.id === entry.target.dataset.thumbnailImageId &&
        imageThumbnailKey(candidate) === entry.target.dataset.thumbnailKey);
      if (image) requestImageThumbnail(image);
    }
  }, { rootMargin: '600px 300px' });
  return thumbnailObserver;
}

function attachLazyThumbnail(image, element) {
  const key = imageThumbnailKey(image);
  element.dataset.thumbnailImageId = image.id;
  element.dataset.thumbnailKey = key;
  const cached = thumbnailPreviewCache.get(key);
  if (cached?.dataUrl) {
    element.src = cached.dataUrl;
    applyThumbnailResult(image, cached, key);
    return;
  }
  if (image.thumbnail) {
    element.src = image.thumbnail;
    rememberRendererThumbnail(key, {
      dataUrl: image.thumbnail,
      width: image.width || 0,
      height: image.height || 0,
      hasExif: Boolean(image.hasExif)
    });
    return;
  }
  element.removeAttribute('src');
  element.classList.add('thumbnail-loading');
  const observer = ensureThumbnailObserver();
  if (observer) observer.observe(element);
  else requestImageThumbnail(image);
}

function formatDate(timestamp) {
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(timestamp));
}

function loadDomImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('렌더링할 이미지를 불러오지 못했습니다.'));
    image.src = source;
  });
}

function loadBrandLogo(brand, customLogo = null) {
  const source = brand === 'CUSTOM'
    ? customLogo?.dataUrl
    : BRAND_ASSETS.get(brand);
  if (!source) return Promise.resolve(null);
  const cacheKey = brand === 'CUSTOM'
    ? `custom:${customLogo?.id || customLogo?.path || customLogo?.name || source}`
    : source;
  if (!logoCache.has(cacheKey)) {
    logoCache.set(cacheKey, loadDomImage(source).catch(() => null));
  }
  return logoCache.get(cacheKey);
}

async function loadRenderSource(imageRecord, preview) {
  if (imageRecord.resolvePhoto) {
    // 라이브 항목은 내보낼 때 Resolve에서 원본 해상도를 다시 받아온다.
    // 한 번 가져온 항목은 받아둔 픽셀을 그대로 쓴다.
    if (imageRecord.isLive && !preview) {
      const fresh = await bridge.photoSnapshot({ maxDimension: 0 });
      return { loaded: fresh, sourceImage: await loadDomImage(fresh.dataUrl) };
    }
    const snapshot = imageRecord.snapshot
      || await bridge.photoSnapshot({ maxDimension: preview ? 1200 : 0 });
    return { loaded: snapshot, sourceImage: await loadDomImage(snapshot.dataUrl) };
  }
  if (!preview) {
    const loaded = await bridge.loadImage(imageRecord.path, {});
    return { loaded, sourceImage: await loadDomImage(loaded.dataUrl) };
  }

  const key = `${imageRecord.path}:${imageRecord.modified || 0}`;
  if (!previewSourceCache.has(key)) {
    const pending = bridge.loadImage(imageRecord.path, { maxDimension: 1200 })
      .then(async (loaded) => ({
        loaded,
        sourceImage: await loadDomImage(loaded.dataUrl)
      }))
      .catch((error) => {
        previewSourceCache.delete(key);
        throw error;
      });
    previewSourceCache.set(key, pending);
    while (previewSourceCache.size > 12) {
      previewSourceCache.delete(previewSourceCache.keys().next().value);
    }
  }
  return previewSourceCache.get(key);
}

const PREVIEW_MIN_ZOOM = 0.4;
const PREVIEW_MAX_ZOOM = 2.5;
let previewTransformQueued = false;

function previewStageSize() {
  const stage = elements.editorStage;
  const surfaceStyle = window.getComputedStyle(elements.editorPreviewSurface);
  return {
    width: Math.max(1, stage.clientWidth -
      parseFloat(surfaceStyle.paddingLeft) - parseFloat(surfaceStyle.paddingRight)),
    height: Math.max(1, stage.clientHeight -
      parseFloat(surfaceStyle.paddingTop) - parseFloat(surfaceStyle.paddingBottom))
  };
}

// 화면에 꼭 맞는 "기준 크기"만 px 로 정한다. 이후 확대·축소는 transform 이므로
// 이 함수는 창 크기나 사진이 바뀔 때만 호출된다.
function fitEditorPreviewImage() {
  if (!elements.editorPreviewImage || !elements.editorStage) return;
  const available = previewStageSize();
  const ratio = Math.max(0.01, state.previewAspectRatio || 1);
  let width = available.width;
  let height = width / ratio;
  if (height > available.height) {
    height = available.height;
    width = height * ratio;
  }
  state.previewBaseWidth = width;
  state.previewBaseHeight = height;
  elements.editorPreviewImage.style.width = `${Math.round(width)}px`;
  elements.editorPreviewImage.style.height = `${Math.round(height)}px`;
  clampPreviewPan();
  applyPreviewTransform();
}

// 사진이 화면 밖으로 완전히 빠져나가지 않도록 여유를 두고 제한한다.
function clampPreviewPan() {
  const available = previewStageSize();
  const zoom = state.previewZoom || 1;
  const slackX = Math.max(0, (state.previewBaseWidth * zoom - available.width) / 2) +
    available.width * 0.25;
  const slackY = Math.max(0, (state.previewBaseHeight * zoom - available.height) / 2) +
    available.height * 0.25;
  state.previewPanX = Math.max(-slackX, Math.min(slackX, state.previewPanX || 0));
  state.previewPanY = Math.max(-slackY, Math.min(slackY, state.previewPanY || 0));
}

// 한 프레임에 한 번만 적용한다. 연속된 휠·드래그 이벤트가 합쳐진다.
function applyPreviewTransform() {
  if (previewTransformQueued) return;
  previewTransformQueued = true;
  requestAnimationFrame(() => {
    previewTransformQueued = false;
    if (!elements.editorPreviewFrame) return;
    const zoom = state.previewZoom || 1;
    elements.editorPreviewFrame.style.transform =
      `translate3d(${Math.round(state.previewPanX || 0)}px, ` +
      `${Math.round(state.previewPanY || 0)}px, 0) scale(${zoom})`;
    const percent = Math.round(zoom * 100);
    elements.previewZoomControl.value = String(
      Math.max(PREVIEW_MIN_ZOOM * 100, Math.min(PREVIEW_MAX_ZOOM * 100, percent))
    );
    elements.previewZoomValue.value = `${percent}%`;
  });
}

// anchor 는 무대 중심을 원점으로 한 좌표. 주면 그 지점이 제자리에 고정된다.
function setPreviewZoom(percent, anchor = null) {
  const previousZoom = state.previewZoom || 1;
  const nextZoom = Math.max(
    PREVIEW_MIN_ZOOM,
    Math.min(PREVIEW_MAX_ZOOM, percent / 100)
  );
  if (anchor && previousZoom > 0) {
    const scale = nextZoom / previousZoom;
    state.previewPanX = (state.previewPanX || 0) * scale + anchor.x * (1 - scale);
    state.previewPanY = (state.previewPanY || 0) * scale + anchor.y * (1 - scale);
  }
  state.previewZoom = nextZoom;
  clampPreviewPan();
  applyPreviewTransform();
}

function stageAnchorFromEvent(event) {
  const rect = elements.editorStage.getBoundingClientRect();
  return {
    x: event.clientX - rect.left - rect.width / 2,
    y: event.clientY - rect.top - rect.height / 2
  };
}

function movePreviewBy(deltaX, deltaY) {
  state.previewPanX = (state.previewPanX || 0) + deltaX;
  state.previewPanY = (state.previewPanY || 0) + deltaY;
  clampPreviewPan();
  applyPreviewTransform();
}

function resetPreviewView() {
  state.previewZoom = 1;
  state.previewPanX = 0;
  state.previewPanY = 0;
  fitEditorPreviewImage();
}

function inferBrand(make, model) {
  const search = `${make || ''} ${model || ''}`.toUpperCase();
  return BRAND_DEFINITIONS.find((brand) =>
    brand.terms.some((term) => search.includes(term)))?.id || '';
}

function resolvedMetadata(sourceMetadata = {}, override = null) {
  const result = { ...sourceMetadata };
  if (override) {
    for (const key of METADATA_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(override, key)) result[key] = override[key];
    }
  }
  const brandMode = override?.brandMode || 'auto';
  if (brandMode === 'none') {
    result.brand = '';
  } else if (brandMode === 'custom') {
    result.brand = override?.customLogo?.dataUrl ? 'CUSTOM' : '';
    result.customLogo = override?.customLogo || null;
  } else if (brandMode !== 'auto') {
    result.brand = brandMode;
  } else {
    result.brand = inferBrand(result.make, result.model) || sourceMetadata.brand || '';
  }
  return result;
}

function orientationFor(width, height) {
  const ratio = width / Math.max(1, height);
  if (ratio > 1.12) return 'landscape';
  if (ratio < 0.88) return 'portrait';
  return 'square';
}

function cameraLabel(metadata) {
  const make = String(metadata.make || '').trim();
  const model = String(metadata.model || '').trim();
  if (!make) return model;
  if (!model) return make;
  const makeToken = make.toUpperCase().split(/\s+/)[0];
  return model.toUpperCase().includes(make.toUpperCase()) ||
    model.toUpperCase().startsWith(makeToken)
    ? model
    : `${make} ${model}`;
}

function cameraModelLabel(metadata) {
  const make = String(metadata.make || '').trim();
  let model = String(metadata.model || '').trim();
  if (!model) return cameraLabel(metadata);
  const prefixes = [make, make.split(/\s+/)[0]].filter(Boolean);
  for (const prefix of prefixes) {
    if (model.toUpperCase().startsWith(`${prefix.toUpperCase()} `)) {
      model = model.slice(prefix.length).trim();
      break;
    }
  }
  return model || cameraLabel(metadata);
}

function drawTextPair(context, options) {
  const {
    left, right, top, width, mainSize, smallSize, foreground, secondary
  } = options;
  context.textBaseline = 'top';
  const leftTop = Number.isFinite(left.top) ? left.top : top;
  const rightTop = Number.isFinite(right.top) ? right.top : top;
  context.fillStyle = foreground;
  context.font = `700 ${mainSize}px ${FRAME_FONT}`;
  context.textAlign = 'left';
  context.fillText(
    left.main || (left.allowFallback === false ? '' : 'EXIF 정보 없음'),
    left.x,
    leftTop
  );
  context.textAlign = right.align || 'right';
  context.fillText(right.main || '', right.x || width, rightTop);

  context.fillStyle = secondary;
  context.font = `500 ${smallSize}px ${FRAME_FONT}`;
  context.textAlign = 'left';
  context.fillText(left.small || '', left.x, leftTop + mainSize * 1.35);
  context.textAlign = right.align || 'right';
  context.fillText(right.small || '', right.x || width, rightTop + mainSize * 1.35);
}

function defaultAdjustments(preset) {
  return {
    infoLayout: 'reference',
    textScale: 1,
    secondaryScale: 1,
    textOffsetY: 0.5,
    frameScale: 1,
    bandScale: 1,
    logoScale: 1,
    logoOffsetX: 0,
    logoOffsetXAuto: true,
    logoOffsetY: 0,
    background: preset.colors.background,
    foreground: preset.colors.foreground,
    showExif: true,
    showDate: true,
    showLens: true,
    showLogo: true,
    outputFormat: 'source',
    jpegQuality: 0.95
  };
}

function defaultLogoOffsetX(brand, infoLayout = 'reference') {
  if (infoLayout === 'center') return 0;
  return DEFAULT_RIGHT_LOGO_BRANDS.has(String(brand || '').toUpperCase()) ? 1 : 0;
}

function colorWithAlpha(color, alpha) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(color || ''));
  if (!match) return color;
  const value = Number.parseInt(match[1], 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

function isDarkColor(color) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(color || ''));
  if (!match) return false;
  const value = Number.parseInt(match[1], 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return (red * 299 + green * 587 + blue * 114) / 1000 < 112;
}

// 프레임 글씨는 앱에 넣은 Pretendard로 그려 맥·윈도우 결과물을 같게 맞춥니다.
const FRAME_FONT = '"Pretendard", -apple-system, BlinkMacSystemFont, "Segoe UI", "Malgun Gothic", sans-serif';
let frameFontsReady = null;

// 캔버스는 글꼴이 다 내려올 때까지 기다려주지 않아서, 처음 그리기 전에 한 번 불러둡니다.
function ensureFrameFonts() {
  if (!frameFontsReady) {
    frameFontsReady = document.fonts
      ? Promise.all(['500', '700'].map((weight) => document.fonts.load(`${weight} 32px "Pretendard"`)))
        .catch(() => {})
      : Promise.resolve();
  }
  return frameFontsReady;
}

async function renderFramedDataUrl(
  imageRecord,
  preset,
  {
    preview = false,
    adjustments = defaultAdjustments(preset),
    metadataOverride = null,
    targetCanvas = null
  } = {}
) {
  const [{ loaded, sourceImage }] = await Promise.all([
    loadRenderSource(imageRecord, preview),
    ensureFrameFonts()
  ]);
  const width = loaded.width || sourceImage.naturalWidth;
  const height = loaded.height || sourceImage.naturalHeight;
  if (!width || !height) throw new Error('이미지 해상도를 확인하지 못했습니다.');

  const orientation = orientationFor(width, height);
  const layout = preset.layout[orientation] || preset.layout.unknown;
  const mode = preset.previewClass;
  const maxDimension = Math.max(width, height);
  const padding = Math.max(
    8,
    Math.round(maxDimension * layout.outerPadding * adjustments.frameScale)
  );
  const hasBand = !['mat', 'plain', 'overlay'].includes(mode) && preset.showExif;
  const band = hasBand
    ? Math.max(48, Math.round(height * layout.bandRatio * adjustments.bandScale))
    : 0;
  const bandAtTop = mode === 'top';
  const outputWidth = width + padding * 2;
  const outputHeight = height + padding * 2 + band;
  const imageX = padding;
  const imageY = padding + (bandAtTop ? band : 0);
  // 화면용은 DOM 의 캔버스에 직접 그린다. width 를 다시 넣으면 내용도 지워진다.
  const canvas = targetCanvas || document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Canvas 출력 엔진을 초기화하지 못했습니다.');

  const background = adjustments.background || preset.colors.background;
  const foreground = adjustments.foreground || preset.colors.foreground;
  const secondary = colorWithAlpha(foreground, 0.64);
  context.fillStyle = background;
  context.fillRect(0, 0, outputWidth, outputHeight);
  context.drawImage(sourceImage, imageX, imageY, width, height);

  const sourceMetadata = loaded.metadata || {};
  const metadata = resolvedMetadata(sourceMetadata, metadataOverride);
  const settings = adjustments.showExif ? [
    metadata.iso,
    metadata.focalLength,
    metadata.aperture,
    metadata.shutter
  ].filter(Boolean).join(' ') : '';
  const camera = cameraLabel(metadata);
  const lens = adjustments.showLens ? String(metadata.lens || '').trim() : '';
  const logoVisible = Boolean(
    preset.showLogo && adjustments.showLogo && metadata.brand &&
    (metadata.brand !== 'CUSTOM' || metadata.customLogo?.dataUrl)
  );
  const cameraDisplay = !lens && logoVisible && String(metadata.model || '').trim()
    ? cameraModelLabel(metadata)
    : camera;
  const textBase = Math.max(
    maxDimension * 0.0165,
    hasBand ? band * 0.23 : 0
  );
  let mainSize = Math.max(
    18,
    Math.round(textBase * layout.textScale * adjustments.textScale)
  );
  let smallSize = Math.max(
    12,
    Math.round(mainSize * 0.68 * adjustments.secondaryScale)
  );
  const fontOf = (weight, size) =>
    `${weight} ${size}px ${FRAME_FONT}`;
  const widthOf = (weight, size, text) => {
    if (!text) return 0;
    context.font = fontOf(weight, size);
    return context.measureText(text).width;
  };

  if (mode === 'overlay' && preset.showExif) {
    const gradientHeight = Math.max(130, Math.round(height * 0.2));
    const gradient = context.createLinearGradient(
      0,
      imageY + height - gradientHeight,
      0,
      imageY + height
    );
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(1, 'rgba(0,0,0,0.76)');
    context.fillStyle = gradient;
    context.fillRect(imageX, imageY + height - gradientHeight, width, gradientHeight);
    drawTextPair(context, {
      left: {
        main: settings,
        small: adjustments.showDate ? metadata.date : '',
        x: imageX + padding,
        allowFallback: adjustments.showExif
      },
      right: {
        main: cameraDisplay,
        small: lens,
        x: imageX + width - padding
      },
      top: imageY + height - mainSize * 2.9,
      width: imageX + width - padding,
      mainSize,
      smallSize,
      foreground,
      secondary: colorWithAlpha(foreground, 0.72)
    });
  } else if (hasBand) {
    const bandTop = bandAtTop ? padding : padding + height;
    const leftSmallText = adjustments.showDate ? metadata.date : '';
    const textOffsetY = Math.max(
      -1,
      Math.min(1, Number(adjustments.textOffsetY) || 0)
    );
    // 글자 크기가 아래 맞춤 과정에서 줄어들 수 있으므로 세로 위치는 그 뒤에 정한다.
    let leftTextTop = bandTop;
    let rightTextTop = bandTop;
    let textShiftY = 0;
    const placeTextRows = () => {
      const leftGroupHeight = leftSmallText ? mainSize * 1.35 + smallSize : mainSize;
      const rightGroupHeight = lens ? mainSize * 1.35 + smallSize : mainSize;
      const travel = Math.max(0, (band - Math.max(leftGroupHeight, rightGroupHeight)) / 2);
      textShiftY = travel * textOffsetY;
      leftTextTop = bandTop + Math.max(0, (band - leftGroupHeight) / 2) + textShiftY;
      rightTextTop = bandTop + Math.max(0, (band - rightGroupHeight) / 2) + textShiftY;
    };
    placeTextRows();
    const infoLayout = adjustments.infoLayout === 'center' ? 'center' : 'reference';
    let referenceTextX = null;
    let leftBlockWidth = 0;
    let rightBlockWidth = 0;
    let logoRoom = 0;
    if (infoLayout === 'reference') {
      // 좌(촬영값)·우(카메라·렌즈)와 가운데 로고가 서로 침범하지 않을 때까지
      // 글자 크기를 조금씩 줄인다. 긴 렌즈 이름이 들어와도 겹치지 않는다.
      const available = outputWidth - padding * 2;
      for (let attempt = 0; attempt < 14; attempt += 1) {
        leftBlockWidth = Math.max(
          widthOf(700, mainSize, settings || (adjustments.showExif ? 'EXIF 정보 없음' : '')),
          widthOf(500, smallSize, leftSmallText)
        );
        rightBlockWidth = Math.max(
          widthOf(700, mainSize, cameraDisplay),
          widthOf(500, smallSize, lens)
        );
        const gap = Math.max(14, mainSize * 0.7);
        logoRoom = logoVisible ? mainSize * 2.4 : 0;
        const needed = leftBlockWidth + rightBlockWidth + logoRoom + gap * (logoVisible ? 2 : 1);
        if (needed <= available || mainSize <= 11) break;
        mainSize = Math.max(11, Math.round(mainSize * 0.94));
        smallSize = Math.max(9, Math.round(smallSize * 0.94));
      }
      // 11px 까지 줄여도 안 들어가는 극단적인 경우에는, 글자끼리 겹치느니
      // 오른쪽 끝으로 넘치게 둔다. 겹친 글자는 아예 읽을 수 없기 때문이다.
      referenceTextX = Math.max(
        padding + leftBlockWidth + Math.max(14, mainSize * 0.7),
        outputWidth - padding - rightBlockWidth
      );
      placeTextRows();
    }
    drawTextPair(context, {
      left: {
        main: settings,
        small: leftSmallText,
        x: padding,
        top: leftTextTop,
        allowFallback: adjustments.showExif
      },
      right: {
        main: cameraDisplay,
        small: lens,
        x: referenceTextX ?? outputWidth - padding,
        align: referenceTextX === null ? 'right' : 'left',
        top: rightTextTop
      },
      top: leftTextTop,
      width: outputWidth - padding,
      mainSize,
      smallSize,
      foreground,
      secondary
    });

    if (logoVisible) {
      const requestedLogoOffsetX = adjustments.logoOffsetXAuto
        ? defaultLogoOffsetX(metadata.brand, infoLayout)
        : adjustments.logoOffsetX;
      const logoOffsetX = Math.max(
        -1,
        Math.min(1, Number(requestedLogoOffsetX) || 0)
      );
      const logoOffsetY = Math.max(
        -1,
        Math.min(1, Number(adjustments.logoOffsetY) || 0)
      );
      let referenceRegion = null;
      if (infoLayout === 'reference') {
        const groupGap = Math.max(12, mainSize * 0.82);
        const separatorX = referenceTextX - groupGap;
        // 예전에는 화면 폭의 52% 를 기준으로 삼아, 좌측 글자가 길면 그 위를 덮었다.
        const left = padding + leftBlockWidth + groupGap;
        const right = separatorX - groupGap;
        // 자리가 사실상 없으면 1px 로고를 그리느니 로고를 접는다.
        if (right - left < mainSize * 1.2) {
          referenceRegion = null;
        } else {
          referenceRegion = { left, right, separatorX };
        }

      }
      if (referenceRegion) {
        const separatorX = referenceRegion.separatorX;
        const band22 = bandTop + band * 0.22 + textShiftY;
        const band78 = bandTop + band * 0.78 + textShiftY;
        context.save();
        context.strokeStyle = colorWithAlpha(foreground, 0.24);
        context.lineWidth = Math.max(1, Math.round(mainSize * 0.055));
        context.beginPath();
        context.moveTo(separatorX, band22);
        context.lineTo(separatorX, band78);
        context.stroke();
        context.restore();
      }
      const logoImage = await loadBrandLogo(metadata.brand, metadata.customLogo);
      if (logoImage) {
        const ratio = logoImage.naturalWidth / Math.max(1, logoImage.naturalHeight);
        const baseLogoBoxWidth = Math.min(
          outputWidth * 0.2,
          band * 4.2
        );
        const baseLogoBoxHeight = Math.min(
          band * 0.46,
          mainSize * 2.1
        );
        const logoBoxWidth = Math.min(
          outputWidth * 0.26,
          baseLogoBoxWidth * adjustments.logoScale
        );
        const logoBoxHeight = Math.min(
          band * 0.72,
          baseLogoBoxHeight * adjustments.logoScale
        );
        let logoHeight = Math.max(
          1,
          Math.min(logoBoxHeight, logoBoxWidth / Math.max(0.01, ratio))
        );
        let logoWidth = logoHeight * ratio;
        let centeredLogoX = outputWidth / 2 - logoWidth / 2;
        let maxLogoOffsetX = Math.max(
          0,
          (outputWidth - padding * 2 - logoWidth) / 2
        );
        let referenceLogoBounds = null;
        if (referenceRegion) {
          const regionWidth = Math.max(1, referenceRegion.right - referenceRegion.left);
          const fitScale = Math.min(1, regionWidth / Math.max(1, logoWidth));
          logoWidth *= fitScale;
          logoHeight *= fitScale;
          const travel = Math.max(0, regionWidth - logoWidth);
          const defaultPosition = REFERENCE_LOGO_RIGHT_BIASED.has(metadata.brand)
            ? 1
            : 0.5;
          centeredLogoX = referenceRegion.left + travel * defaultPosition;
          referenceLogoBounds = {
            min: referenceRegion.left,
            max: referenceRegion.right - logoWidth
          };
        }
        const centeredLogoY = bandTop + (band - logoHeight) / 2;
        const maxLogoOffsetY = Math.max(0, (band - logoHeight) / 2);
        const logoX = referenceLogoBounds
          ? logoOffsetX < 0
            ? centeredLogoX + (centeredLogoX - referenceLogoBounds.min) * logoOffsetX
            : centeredLogoX + (referenceLogoBounds.max - centeredLogoX) * logoOffsetX
          : centeredLogoX + maxLogoOffsetX * logoOffsetX;
        const logoY = Math.max(
          bandTop,
          Math.min(
            bandTop + band - logoHeight,
            centeredLogoY + textShiftY + maxLogoOffsetY * logoOffsetY
          )
        );
        const useWhiteLogo = isDarkColor(background)
          && WHITE_ON_DARK_LOGOS.has(metadata.brand);
        context.save();
        if (useWhiteLogo) context.filter = 'brightness(0) invert(1)';
        context.drawImage(logoImage, logoX, logoY, logoWidth, logoHeight);
        context.restore();
      } else if (metadata.brand !== 'CUSTOM') {
        context.fillStyle = foreground;
        context.font = `800 ${Math.max(10, mainSize * 0.8)}px sans-serif`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        const textX = referenceRegion
          ? (referenceRegion.left + referenceRegion.right) / 2 +
            (referenceRegion.right - referenceRegion.left) * 0.5 * logoOffsetX
          : outputWidth / 2 + Math.max(0, outputWidth / 2 - padding) * logoOffsetX;
        const textY = bandTop + band / 2 + textShiftY + band * 0.35 * logoOffsetY;
        context.fillText(metadata.brand, textX, textY);
      }
    }
  }

  const sourceExtension = String(imageRecord.extension || '').toUpperCase();
  const sourceFormat = ['TIF', 'TIFF'].includes(sourceExtension)
    ? 'tiff'
    : sourceExtension === 'PNG'
      ? 'png'
      : 'jpeg';
  const outputFormat = adjustments.outputFormat === 'source'
    ? sourceFormat
    : adjustments.outputFormat;
  const mime = preview || outputFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = preview ? 0.92 : adjustments.jpegQuality;
  return {
    dataUrl: targetCanvas ? '' : canvas.toDataURL(mime, quality),
    metadata,
    sourceMetadata,
    outputFormat,
    width: outputWidth,
    height: outputHeight
  };
}

function visibleImages() {
  const query = state.imageSearch.trim().toLowerCase();
  const images = state.images.filter((image) => {
    const haystack = `${image.name} ${image.relativeFolder}`.toLowerCase();
    return !state.dismissedImageIds.has(image.id)
      && (!query || haystack.includes(query));
  });

  return images.sort((left, right) => {
    if (state.imageSort === 'oldest') return left.modified - right.modified;
    if (state.imageSort === 'name') return left.name.localeCompare(right.name);
    return right.modified - left.modified;
  });
}

function visiblePresets() {
  return state.presets;
}

function updateActionBar() {
  const selectedCount = state.view === 'editor'
    ? selectedImages().length
    : state.selectedImageIds.size;
  const preset = selectedPreset();
  elements.openOutputFolderButton.classList.toggle('hidden', !state.lastOutputPath);
  elements.removeSelectedButton.disabled = selectedCount === 0;

  if (state.processing) {
    elements.primaryActionButton.textContent = '출력 중…';
    elements.primaryActionButton.disabled = true;
    return;
  }

  if (state.view === 'library') {
    elements.actionTitle.textContent = selectedCount
      ? `${selectedCount}개 이미지 선택`
      : '이미지를 선택하세요';
    elements.primaryActionButton.textContent = '프레임 편집';
    elements.primaryActionButton.disabled = selectedCount === 0;
    return;
  }

  if (state.view === 'preset') {
    elements.actionTitle.textContent = preset
      ? `${preset.name} · ${selectedCount}개 이미지`
      : '프레임을 선택하세요';
    elements.primaryActionButton.textContent = selectedCount
      ? '미리보기 및 조정'
      : '이미지로 돌아가기';
    elements.primaryActionButton.disabled = !preset && selectedCount > 0;
    return;
  }

  elements.actionTitle.textContent = selectedCount
    ? `${selectedCount}장을 내보낼 준비가 됐습니다`
    : state.workImages.length
      ? '필름스트립의 체크로 내보낼 사진을 고르세요'
      : '사진을 추가하면 여기에서 내보낼 수 있습니다';
  elements.primaryActionButton.textContent = selectedCount
    ? `선택한 사진 내보내기 (${selectedCount}장)`
    : '선택한 사진 내보내기';
  elements.primaryActionButton.disabled = !preset || selectedCount === 0;
}

function sourceSectionLabel(type) {
  return {
    project: '현재 프로젝트',
    favorite: '즐겨찾기',
    temporary: '임시 폴더',
    recent: '최근 사용'
  }[type] || type;
}

function syncOutputFolderControl() {
  const outputFolder = state.library?.outputFolder || null;
  elements.outputFolderLabel.textContent = outputFolder?.customized
    ? '사용자 지정 폴더'
    : '프로젝트 출력 폴더';
  const outputPath = outputFolder?.path || '';
  // 앞부분은 누구나 아는 경로이고 정작 궁금한 건 끝이라, 뒤에서부터 보여준다.
  elements.outputFolderPath.textContent = outputPath
    ? outputPath.split(/[\\/]/).filter(Boolean).slice(-2).join(' / ')
    : '첫 출력 시 Pictures/EXIF 프레임에 생성됩니다.';
  elements.outputFolderPath.title = outputFolder?.path || '';
  elements.outputSubfolderControl.checked = outputFolder?.useSubfolder !== false;
  elements.projectFolderButton.textContent = '변경…';
}

function renderSources() {
  elements.sourceSections.replaceChildren();
  for (const type of ['project', 'favorite', 'temporary', 'recent']) {
    const sources = state.sources.filter((source) => source.type === type);
    if (!sources.length) continue;

    const section =
      elements.sourceSectionTemplate.content.firstElementChild.cloneNode(true);
    section.querySelector('h3').textContent = sourceSectionLabel(type);
    const list = section.querySelector('.source-list');

    for (const source of sources) {
      const item = elements.sourceItemTemplate.content.firstElementChild.cloneNode(true);
      item.classList.toggle('selected', source.id === state.selectedSourceId);
      item.querySelector('.source-icon').textContent = source.type === 'project'
        ? '▣'
        : source.type === 'favorite'
          ? '★'
          : source.type === 'files'
            ? '▤'
            : '▱';
      item.querySelector('strong').textContent = source.label;
      item.querySelector('small').textContent = source.path;
      item.querySelector('.watch-dot').classList.toggle('off', !source.watch);

      item.querySelector('.source-select').addEventListener('click', async () => {
        state.selectedSourceId = source.id;
        state.selectedImageIds.clear();
        renderSources();
        await loadImages();
      });

      item.querySelector('.source-remove').addEventListener('click', async () => {
        try {
          state.library = await bridge.removeSource(source.id);
          state.sources = state.library.sources;
          if (!state.sources.some((entry) => entry.id === state.selectedSourceId)) {
            state.selectedSourceId = state.sources[0]?.id || null;
          }
          state.selectedImageIds.clear();
          renderSources();
          await loadImages();
        } catch (error) {
          setStatus(error.message || String(error), true);
        }
      });
      list.appendChild(item);
    }
    elements.sourceSections.appendChild(section);
  }
  syncOutputFolderControl();
}

function imageCard(image) {
  const card = elements.imageCardTemplate.content.firstElementChild.cloneNode(true);
  card.dataset.imageId = image.id;
  const selected = state.selectedImageIds.has(image.id);
  card.classList.toggle('selected', selected);

  const thumbnail = card.querySelector('.image-thumb');
  attachLazyThumbnail(image, thumbnail);
  thumbnail.alt = image.name;
  card.querySelector('.image-name').textContent = image.name;
  const dimensions = image.width && image.height
    ? `${image.width}×${image.height}`
    : '크기 확인 중';
  card.querySelector('.image-meta').textContent =
    `${image.extension} · ${dimensions} · ${formatBytes(image.bytes)}`;
  card.querySelector('.image-folder').textContent =
    `${image.relativeFolder === '.' ? '현재 폴더' : image.relativeFolder} · ${formatDate(image.modified)}`;
  const exifBadge = card.querySelector('.exif-badge');
  exifBadge.textContent = image.hasExif === null
    ? '확인 중'
    : image.hasExif ? 'EXIF' : 'NO EXIF';
  exifBadge.classList.toggle('missing', image.hasExif === false);
  exifBadge.classList.toggle('pending', image.hasExif === null);

  card.querySelector('.image-select').addEventListener('click', () => {
    if (state.selectedImageIds.has(image.id)) {
      state.selectedImageIds.delete(image.id);
    } else {
      state.selectedImageIds.add(image.id);
    }
    renderImages();
  });

  card.querySelector('.reveal-button').addEventListener('click', () => {
    bridge.revealImage(image.path).catch((error) =>
      setStatus(error.message || String(error), true));
  });
  return card;
}

function renderImages() {
  const images = visibleImages();
  elements.imageGrid.replaceChildren(...images.map(imageCard));
  elements.imageCount.textContent = `${images.length}개 이미지`;
  updateImageSummaryLabels();
  elements.imageEmptyState.classList.toggle('hidden', images.length !== 0);
  const allSelected = images.length > 0
    && images.every((image) => state.selectedImageIds.has(image.id));
  elements.selectAllButton.textContent = allSelected ? '전체 해제' : '전체 선택';
  elements.selectAllButton.disabled = images.length === 0;
  updateActionBar();
}

function toggleSelectAllImages() {
  const images = visibleImages();
  const allSelected = images.length > 0
    && images.every((image) => state.selectedImageIds.has(image.id));
  for (const image of images) {
    if (allSelected) state.selectedImageIds.delete(image.id);
    else state.selectedImageIds.add(image.id);
  }
  renderImages();
}

function removeSelectedImagesFromList() {
  const selected = [...state.selectedImageIds];
  if (!selected.length) return;
  for (const id of selected) state.dismissedImageIds.add(id);
  state.selectedImageIds.clear();
  renderImages();
  setStatus(`${selected.length}개 사진을 목록에서 숨겼습니다. 원본 파일은 삭제되지 않았습니다.`);
}

function presetCard(preset) {
  const card = elements.presetCardTemplate.content.firstElementChild.cloneNode(true);
  const preview = card.querySelector('.frame-preview');
  card.classList.toggle('selected', preset.id === state.selectedPresetId);
  preview.dataset.variant = preset.previewClass;
  preview.style.setProperty('--frame-bg', preset.colors.background);
  preview.style.setProperty('--frame-fg', preset.colors.foreground);
  preview.style.setProperty('--frame-secondary', preset.colors.secondary);
  preview.style.setProperty('--frame-width', `${preset.frameWidth * 100}%`);
  card.querySelector('.preset-name').textContent = preset.name;

  const tags = card.querySelector('.tag-list');
  for (const tag of preset.tags) {
    const element = document.createElement('span');
    element.textContent = `#${tag}`;
    tags.appendChild(element);
  }

  card.querySelector('.card-select').addEventListener('click', () => {
    const changed = state.selectedPresetId !== preset.id;
    state.selectedPresetId = preset.id;
    if (changed) state.adjustments = defaultAdjustments(preset);
    renderPresets();
    setStatus(`${preset.name} 프레임을 선택했습니다.`);
  });
  return card;
}

function renderPresets() {
  const presets = visiblePresets();
  elements.presetGrid.replaceChildren(...presets.map(presetCard));
  elements.presetCount.textContent = `${presets.length}개`;
  elements.presetEmptyState.classList.toggle('hidden', presets.length !== 0);
  updateActionBar();
}

function showView() {
  state.view = 'editor';
  elements.libraryView.classList.add('hidden');
  elements.libraryView.setAttribute('aria-hidden', 'true');
  elements.presetView.classList.add('hidden');
  elements.presetView.setAttribute('aria-hidden', 'true');
  elements.editorView.classList.remove('hidden');
  elements.editorView.removeAttribute('aria-hidden');
  elements.libraryTabButton.classList.remove('active');
  elements.presetTabButton.classList.add('active');
  window.scrollTo(0, 0);
  updateActionBar();
}

async function loadImages({ quiet = false } = {}) {
  const source = selectedSource();
  elements.refreshButton.disabled = !source;
  elements.openSourceButton.disabled = !source;
  if (!source) {
    state.images = [];
    elements.sourceTitle.textContent = '폴더를 선택하세요';
    elements.sourcePath.textContent =
      'Resolve 출력 폴더 또는 외부 폴더를 추가할 수 있습니다.';
    elements.watchBadge.textContent = '감시 대기';
    elements.watchBadge.classList.add('off');
    renderImages();
    return;
  }

  state.scanning = true;
  if (!quiet) setStatus(`${source.label} 폴더를 읽는 중…`);
  elements.sourceTitle.textContent = source.label;
  elements.sourcePath.textContent = source.path;
  elements.watchBadge.textContent = source.watch ? '자동 감시 중' : '수동 새로고침';
  elements.watchBadge.classList.toggle('off', !source.watch);

  try {
    const result = await bridge.scanSource(source.id);
    state.images = result.images;
    const availableIds = new Set(result.images.map((image) => image.id));
    const workImageIds = new Set(state.workImages.map((image) => image.id));
    state.selectedImageIds = new Set(
      [...state.selectedImageIds].filter((id) =>
        availableIds.has(id) || workImageIds.has(id))
    );
    elements.scanNotice.textContent = result.truncated
      ? '최대 표시 개수에 도달했습니다.'
      : '';
    renderImages();
    if (!quiet) setStatus(`${state.images.length}개 이미지를 찾았습니다.`);
  } catch (error) {
    state.images = [];
    renderImages();
    setStatus(error.message || String(error), true);
  } finally {
    state.scanning = false;
  }
}

async function refreshLibrary({ quiet = false } = {}) {
  try {
    state.library = await bridge.libraryState();
    state.sources = state.library.sources;
    updateSyncFolderButton();
    elements.projectLabel.textContent = state.library.projectName;
    elements.pageBadge.textContent = `PAGE ${(state.library.page || '—').toUpperCase()}`;
    if (!state.sources.some((source) => source.id === state.selectedSourceId)) {
      state.selectedSourceId =
        state.sources.find((source) => source.type === 'project')?.id
        || state.sources[0]?.id
        || null;
    }
    renderSources();
    await loadImages({ quiet });
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
}

async function addFolder(type) {
  try {
    state.library = await bridge.chooseFolder(type);
    state.sources = state.library.sources;
    const candidates = state.sources.filter((source) => source.type === type);
    state.selectedSourceId = candidates[candidates.length - 1]?.id
      || state.selectedSourceId;
    renderSources();
    await loadImages();
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
}

async function chooseProjectOutputFolder() {
  if (state.processing) return;
  elements.projectFolderButton.disabled = true;
  elements.outputSubfolderControl.disabled = true;
  try {
    const library = await bridge.chooseFolder('output');
    if (library.folderSelectionCanceled) {
      setStatus('저장 위치 변경을 취소했습니다.');
      return;
    }
    state.library = library;
    state.sources = library.sources;
    renderSources();
    syncOutputFolderControl();
    setStatus(`저장 위치를 ${library.outputFolder.path}(으)로 변경했습니다.`);
  } catch (error) {
    setStatus(error.message || String(error), true);
  } finally {
    elements.projectFolderButton.disabled = false;
    elements.outputSubfolderControl.disabled = false;
  }
}

async function updateOutputSubfolderOption() {
  if (state.processing) return;
  const useSubfolder = elements.outputSubfolderControl.checked;
  elements.outputSubfolderControl.disabled = true;
  elements.projectFolderButton.disabled = true;
  try {
    state.library = await bridge.setOutputFolderOptions({ useSubfolder });
    state.sources = state.library.sources;
    syncOutputFolderControl();
    setStatus(useSubfolder
      ? '출력물을 EXIF Framed 하위 폴더에 저장합니다.'
      : '출력물을 선택한 프로젝트 폴더에 바로 저장합니다.');
  } catch (error) {
    elements.outputSubfolderControl.checked = !useSubfolder;
    setStatus(error.message || String(error), true);
  } finally {
    elements.outputSubfolderControl.disabled = false;
    elements.projectFolderButton.disabled = false;
  }
}

async function importComputerFiles(filePaths = null) {
  if (state.processing) return;
  state.processing = true;
  elements.temporaryFolderButton.disabled = true;
  elements.syncFolderButton.disabled = true;
  updateActionBar();
  setStatus('사진을 불러오는 중…');

  try {
    const result = filePaths
      ? await bridge.importFiles(filePaths)
      : await bridge.chooseFiles();
    if (result.canceled) {
      setStatus('사진 불러오기를 취소했습니다.');
      return;
    }

    state.library = result.library;
    state.sources = result.library.sources;
    state.selectedSourceId = result.sourceId || state.selectedSourceId;
    renderSources();
    await loadImages({ quiet: true });

    const acceptedPaths = new Set(result.acceptedPaths || []);
    const importedImages = [];
    for (const image of state.images) {
      if (!acceptedPaths.has(image.path)) continue;
      state.dismissedImageIds.delete(image.id);
      importedImages.push(image);
    }
    addImagesToWorklist(importedImages);
    renderImages();
    showView();
    if (importedImages.length) {
      const lastImportedId = importedImages[importedImages.length - 1].id;
      const importedIndex = state.workImages.findIndex((image) => image.id === lastImportedId);
      state.previewIndex = importedIndex >= 0 ? importedIndex : 0;
    }
    renderEditorPreview({ syncMetadata: true, revealFilmstrip: true });

    const acceptedCount = acceptedPaths.size;
    const rejectedCount = Number(result.rejectedCount || 0);
    if (!acceptedCount && !rejectedCount) {
      setStatus('새로 추가된 사진이 없습니다. 이미 목록에 있는 파일일 수 있습니다.');
    } else {
      setStatus(
        `${acceptedCount}개 사진을 불러왔습니다.${rejectedCount ? ` · 지원하지 않거나 초과한 항목 ${rejectedCount}개` : ''}`
          + (result.tiffRejectedCount
            ? ' · Windows에서는 TIFF를 직접 열 수 없습니다. 리졸브에 올린 뒤 다빈치에서 가져오기를 써 주세요.'
            : ''),
        acceptedCount === 0
      );
    }
  } catch (error) {
    setStatus(error.message || String(error), true);
  } finally {
    state.processing = false;
    elements.temporaryFolderButton.disabled = false;
    elements.syncFolderButton.disabled = false;
    updateActionBar();
  }
}

function updateSyncFolderButton() {
  const source = state.sources.find((item) => item.type === 'sync');
  if (!elements.syncFolderButton || !elements.syncFolderButtonLabel) return;
  elements.syncFolderButton.classList.toggle('active', Boolean(source));
  elements.syncFolderButton.setAttribute('aria-pressed', String(Boolean(source)));
  elements.syncFolderButtonLabel.textContent = source
    ? source.path.split(/[\\/]/).filter(Boolean).pop() || '감시 중'
    : '폴더 감시';
  elements.syncFolderButton.title = source
    ? `${source.path}\n새 사진이 저장되면 작업 목록에 자동으로 추가합니다.`
    : '선택한 폴더의 사진을 계속 감시해 작업 목록에 자동으로 추가합니다';
}

async function refreshSynchronizedFolders({ announce = false, forceAll = false } = {}) {
  const syncSources = state.sources.filter((source) => source.type === 'sync');
  const activeIds = new Set(syncSources.map((source) => source.id));
  for (const sourceId of state.syncKnownImagesBySource.keys()) {
    if (!activeIds.has(sourceId)) state.syncKnownImagesBySource.delete(sourceId);
  }
  updateSyncFolderButton();
  if (!syncSources.length) return [];

  const worklistWasEmpty = state.workImages.length === 0;
  const refreshed = [];
  const newlyAdded = [];
  const activeImageId = currentEditorImage()?.id || '';
  for (const source of syncSources) {
    const result = source.id === state.selectedSourceId
      ? { images: state.images }
      : await bridge.scanSource(source.id);
    const previousImages = state.syncKnownImagesBySource.get(source.id);
    const currentImages = new Map(result.images.map((image) => [
      image.id,
      `${image.modified || 0}:${image.changed || 0}:${image.bytes || 0}`
    ]));
    const changedImages = forceAll || !previousImages
      ? result.images
      : result.images.filter((image) =>
        previousImages.get(image.id) !== currentImages.get(image.id));
    for (const image of changedImages) {
      if (!state.workImages.some((item) => item.id === image.id)) {
        newlyAdded.push(image);
      }
      state.sourceMetadata.delete(image.id);
      state.metadataOverrides.delete(image.id);
      state.exportStatuses.set(image.id, 'pending');
    }
    state.syncKnownImagesBySource.set(source.id, currentImages);
    addImagesToWorklist(changedImages);
    refreshed.push(...changedImages);
  }

  if (!refreshed.length) return refreshed;
  if (worklistWasEmpty) {
    state.previewIndex = 0;
    activateImageSettings(state.workImages[0]);
    await renderEditorPreview({ syncMetadata: true, revealFilmstrip: true });
  } else if (refreshed.some((image) => image.id === activeImageId)) {
    await renderEditorPreview({ syncMetadata: true, revealFilmstrip: true });
  } else {
    renderEditorFilmstrip({ revealActive: false });
    updateActionBar();
  }
  if (announce) {
    const updatedCount = refreshed.length - newlyAdded.length;
    setStatus([
      newlyAdded.length ? `새 사진 ${newlyAdded.length}개 추가` : '',
      updatedCount ? `덮어쓴 사진 ${updatedCount}개 갱신` : ''
    ].filter(Boolean).join(' · '));
  }
  return refreshed;
}

// 이미 감시 중이면 해제한다. 켜고 끄는 토글이어야 버튼 모양과 동작이 맞는다.
async function toggleSynchronizedFolder() {
  const active = state.sources.find((source) => source.type === 'sync');
  if (!active) {
    await chooseSynchronizedFolder();
    return;
  }
  try {
    state.library = await bridge.removeSource(active.id);
    state.sources = state.library.sources;
    state.syncKnownImagesBySource.clear();
    if (!state.sources.some((source) => source.id === state.selectedSourceId)) {
      state.selectedSourceId = state.sources[0]?.id || null;
    }
    updateSyncFolderButton();
    renderSources();
    await loadImages({ quiet: true });
    setStatus('폴더 감시를 껐습니다. 작업 목록의 사진은 그대로 있습니다.');
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
}

async function chooseSynchronizedFolder() {
  if (state.processing) return;
  state.processing = true;
  elements.temporaryFolderButton.disabled = true;
  elements.syncFolderButton.disabled = true;
  setStatus('동기화할 폴더를 선택해주세요.');
  try {
    const previousSourceId = state.sources.find((source) => source.type === 'sync')?.id;
    state.library = await bridge.chooseFolder('sync');
    if (state.library.folderSelectionCanceled) {
      setStatus('폴더 동기화 선택을 취소했습니다.');
      return;
    }
    state.sources = state.library.sources;
    const syncSource = state.sources.find((source) => source.type === 'sync');
    if (!syncSource) {
      setStatus('폴더 동기화를 취소했습니다.');
      return;
    }
    state.selectedSourceId = syncSource.id;
    if (previousSourceId !== syncSource.id) {
      state.syncKnownImagesBySource.clear();
    }
    renderSources();
    await loadImages({ quiet: true });
    const added = await refreshSynchronizedFolders({ forceAll: true });
    showView();
    setStatus(
      `${syncSource.label} · ${added.length}개 사진을 추가했습니다. 이후 저장되는 사진도 자동으로 나타납니다.`
    );
  } catch (error) {
    setStatus(error.message || String(error), true);
  } finally {
    state.processing = false;
    elements.temporaryFolderButton.disabled = false;
    elements.syncFolderButton.disabled = false;
    updateActionBar();
  }
}

function hasDraggedFiles(event) {
  return Array.from(event.dataTransfer?.types || []).includes('Files');
}

function setFileDropOverlay(visible) {
  elements.fileDropOverlay.classList.toggle('hidden', !visible);
  elements.fileDropOverlay.setAttribute('aria-hidden', String(!visible));
}

function setupFileDrop() {
  window.addEventListener('dragenter', (event) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    fileDragDepth += 1;
    setFileDropOverlay(true);
  });
  window.addEventListener('dragover', (event) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', (event) => {
    if (!fileDragDepth) return;
    event.preventDefault();
    fileDragDepth = Math.max(0, fileDragDepth - 1);
    if (!fileDragDepth) setFileDropOverlay(false);
  });
  window.addEventListener('drop', (event) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    fileDragDepth = 0;
    setFileDropOverlay(false);
    const filePaths = Array.from(event.dataTransfer.files || [])
      .map((file) => {
        try {
          return bridge.getPathForFile(file);
        } catch {
          return '';
        }
      })
      .filter(Boolean);
    showView();
    importComputerFiles(filePaths);
  });
  window.addEventListener('blur', () => {
    fileDragDepth = 0;
    setFileDropOverlay(false);
  });
}

const rangeAdjustments = [
  ['textScaleControl', 'textScale', 'textScaleValue'],
  ['secondaryScaleControl', 'secondaryScale', 'secondaryScaleValue'],
  ['textOffsetYControl', 'textOffsetY', 'textOffsetYValue'],
  ['frameScaleControl', 'frameScale', 'frameScaleValue'],
  ['bandScaleControl', 'bandScale', 'bandScaleValue'],
  ['logoScaleControl', 'logoScale', 'logoScaleValue'],
  ['logoOffsetXControl', 'logoOffsetX', 'logoOffsetXValue'],
  ['logoOffsetYControl', 'logoOffsetY', 'logoOffsetYValue']
];

const metadataControls = [
  ['metadataMakeControl', 'make'],
  ['metadataModelControl', 'model'],
  ['metadataLensControl', 'lens'],
  ['metadataIsoControl', 'iso'],
  ['metadataFocalLengthControl', 'focalLength'],
  ['metadataApertureControl', 'aperture'],
  ['metadataShutterControl', 'shutter'],
  ['metadataDateControl', 'date']
];

function adjustmentValuesForStorage() {
  const values = {};
  for (const key of ADJUSTMENT_PRESET_KEYS) {
    values[key] = state.adjustments[key];
  }
  return values;
}

function renderAdjustmentPresetOptions(selectedId = '') {
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = state.adjustmentPresets.length
    ? '선택 없음'
    : '저장된 프리셋 없음';
  const options = state.adjustmentPresets.map((preset) => {
    const option = document.createElement('option');
    option.value = preset.id;
    option.textContent = preset.name;
    return option;
  });
  elements.adjustmentPresetControl.replaceChildren(placeholder, ...options);
  elements.adjustmentPresetControl.value = selectedId;
  syncAdjustmentPresetButtons();
}

function syncAdjustmentPresetButtons() {
  const selectedId = elements.adjustmentPresetControl.value;
  elements.saveAdjustmentPresetButton.disabled =
    !state.adjustments || !elements.adjustmentPresetNameControl.value.trim();
  elements.deleteAdjustmentPresetButton.disabled = !selectedId;
}

function normalizedPresetAdjustmentValues(preset, values = {}) {
  const defaults = defaultAdjustments(preset);
  const clamp = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
  };
  const color = (value, fallback) =>
    /^#[0-9a-f]{6}$/i.test(String(value || '')) ? String(value).toLowerCase() : fallback;
  return {
    ...defaults,
    infoLayout: values.infoLayout === 'center' ? 'center' : 'reference',
    textScale: clamp(values.textScale, 0.7, 1.8, defaults.textScale),
    secondaryScale: clamp(values.secondaryScale, 0.7, 1.6, defaults.secondaryScale),
    textOffsetY: clamp(values.textOffsetY, -1, 1, defaults.textOffsetY),
    frameScale: clamp(values.frameScale, 0.5, 1.8, defaults.frameScale),
    bandScale: clamp(values.bandScale, 0.7, 1.7, defaults.bandScale),
    logoScale: clamp(values.logoScale, 0.5, 1.7, defaults.logoScale),
    logoOffsetX: clamp(values.logoOffsetX, -1, 1, defaults.logoOffsetX),
    logoOffsetXAuto: false,
    logoOffsetY: clamp(values.logoOffsetY, -1, 1, defaults.logoOffsetY),
    background: color(values.background, defaults.background),
    foreground: color(values.foreground, defaults.foreground),
    showExif: typeof values.showExif === 'boolean' ? values.showExif : defaults.showExif,
    showDate: typeof values.showDate === 'boolean' ? values.showDate : defaults.showDate,
    showLens: typeof values.showLens === 'boolean' ? values.showLens : defaults.showLens,
    showLogo: typeof values.showLogo === 'boolean' ? values.showLogo : defaults.showLogo,
    outputFormat: ['source', 'jpeg', 'png', ...(TIFF_EXPORT_SUPPORTED ? ['tiff'] : [])].includes(values.outputFormat)
      ? values.outputFormat
      : defaults.outputFormat,
    jpegQuality: clamp(values.jpegQuality, 0.7, 1, defaults.jpegQuality)
  };
}

function applyAdjustmentPreset(presetId) {
  const savedPreset = state.adjustmentPresets.find((preset) => preset.id === presetId);
  if (!savedPreset) return;
  const framePreset = state.presets.find((preset) => preset.id === savedPreset.framePresetId)
    || selectedPreset();
  if (!framePreset) return;
  const image = currentEditorImage();
  const targetImages = state.workImages.length
    ? state.workImages
    : image ? [image] : [];
  if (!state.selectedAdjustmentPresetId) {
    state.framePresetBeforeAdjustmentPresetId = state.selectedPresetId;
    state.adjustmentPresetBaselines.clear();
    for (const targetImage of targetImages) {
      const previousPreset = presetForImage(targetImage) || selectedPreset();
      const previousAdjustments = adjustmentsForImage(targetImage, previousPreset);
      if (!previousPreset || !previousAdjustments) continue;
      state.adjustmentPresetBaselines.set(targetImage.id, {
        presetId: previousPreset.id,
        adjustments: { ...previousAdjustments }
      });
    }
  }
  state.selectedAdjustmentPresetId = savedPreset.id;
  state.selectedPresetId = framePreset.id;
  for (const targetImage of targetImages) {
    const adjustments = normalizedPresetAdjustmentValues(
      framePreset,
      savedPreset.adjustments
    );
    state.presetByImage.set(targetImage.id, framePreset.id);
    state.adjustmentsByImage.set(targetImage.id, adjustments);
  }
  state.adjustments = image
    ? state.adjustmentsByImage.get(image.id)
    : normalizedPresetAdjustmentValues(framePreset, savedPreset.adjustments);
  elements.editorPresetName.textContent = framePreset.name;
  elements.adjustmentPresetNameControl.value = savedPreset.name;
  setCustomColorPanel(false);
  syncAdjustmentControls();
  syncFrameStyleButtons();
  syncInfoLayoutButtons();
  syncAdjustmentPresetButtons();
  queueEditorPreview();
  setStatus(`${savedPreset.name} 설정 프리셋을 작업 사진 ${targetImages.length}개에 적용했습니다.`);
}

function restoreSettingsBeforeAdjustmentPreset() {
  if (!state.selectedAdjustmentPresetId && !state.adjustmentPresetBaselines.size) {
    return 0;
  }
  const fallbackPreset = state.presets.find((preset) =>
    preset.id === state.framePresetBeforeAdjustmentPresetId)
    || state.presets[0]
    || selectedPreset();
  let restoredCount = 0;
  for (const image of state.workImages) {
    const baseline = state.adjustmentPresetBaselines.get(image.id);
    const framePreset = state.presets.find((preset) => preset.id === baseline?.presetId)
      || fallbackPreset;
    if (!framePreset) continue;
    state.presetByImage.set(image.id, framePreset.id);
    state.adjustmentsByImage.set(
      image.id,
      baseline?.adjustments
        ? { ...baseline.adjustments }
        : defaultAdjustments(framePreset)
    );
    restoredCount += 1;
  }
  state.selectedAdjustmentPresetId = '';
  state.adjustmentPresetBaselines.clear();
  state.framePresetBeforeAdjustmentPresetId = null;
  const image = currentEditorImage();
  if (image) {
    activateImageSettings(image);
    renderEditorFilmstrip({ revealActive: false });
    queueEditorPreview();
  } else if (fallbackPreset) {
    state.selectedPresetId = fallbackPreset.id;
    state.adjustments = defaultAdjustments(fallbackPreset);
    syncAdjustmentControls();
    syncFrameStyleButtons();
    syncInfoLayoutButtons();
  }
  return restoredCount;
}

async function saveCurrentAdjustmentPreset() {
  const name = elements.adjustmentPresetNameControl.value.trim();
  const framePreset = selectedPreset();
  if (!name || !framePreset || !state.adjustments) return;
  const existing = state.adjustmentPresets.find((preset) =>
    String(preset.name || '').toLocaleLowerCase('ko-KR') === name.toLocaleLowerCase('ko-KR'));
  try {
    const result = await bridge.saveAdjustmentPreset({
      id: existing?.id || '',
      name,
      framePresetId: framePreset.id,
      adjustments: adjustmentValuesForStorage()
    });
    state.adjustmentPresets = Array.isArray(result?.presets) ? result.presets : [];
    const savedId = result?.savedId || existing?.id || '';
    renderAdjustmentPresetOptions(savedId);
    if (savedId) applyAdjustmentPreset(savedId);
    setStatus(`${name} 설정 프리셋을 저장하고 작업 사진 ${state.workImages.length}개에 적용했습니다.`);
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
}

async function deleteSelectedAdjustmentPreset() {
  const presetId = elements.adjustmentPresetControl.value;
  const preset = state.adjustmentPresets.find((item) => item.id === presetId);
  if (!preset || !window.confirm(`‘${preset.name}’ 설정 프리셋을 삭제할까요?`)) return;
  try {
    state.adjustmentPresets = await bridge.deleteAdjustmentPreset(presetId);
    const restoredCount = restoreSettingsBeforeAdjustmentPreset();
    elements.adjustmentPresetNameControl.value = '';
    renderAdjustmentPresetOptions();
    setStatus(`${preset.name} 설정 프리셋을 삭제하고 사진 ${restoredCount}개의 이전 설정을 복원했습니다.`);
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
}

function currentEditorImage() {
  return state.workImages[state.previewIndex] || null;
}

function syncMetadataControls(image, sourceMetadata) {
  if (!image) return;
  const override = state.metadataOverrides.get(image.id) || null;
  const metadata = resolvedMetadata(sourceMetadata, override);
  for (const [controlId, key] of metadataControls) {
    elements[controlId].value = metadata[key] || '';
  }
  const brandMode = override?.brandMode || 'auto';
  elements.metadataBrandControl.value = brandMode;
  syncCustomLogoControls(image, override);
  const detectedBrand = inferBrand(sourceMetadata.make, sourceMetadata.model)
    || sourceMetadata.brand
    || '';
  const automaticOption = elements.metadataBrandControl.querySelector('[value="auto"]');
  if (automaticOption) {
    automaticOption.textContent = detectedBrand
      ? `EXIF 자동 (${detectedBrand})`
      : 'EXIF 자동';
  }
  elements.metadataImageLabel.textContent = `${state.previewIndex + 1} / ${state.workImages.length} · ${image.name}`;
}

function syncCustomLogoControls(image = currentEditorImage(), override = null) {
  const currentOverride = override || (image ? state.metadataOverrides.get(image.id) : null);
  const isCustom = elements.metadataBrandControl.value === 'custom';
  const customLogo = currentOverride?.customLogo || null;
  elements.customLogoRow.classList.toggle('hidden', !isCustom);
  elements.customLogoName.textContent = customLogo?.name || '선택된 로고 없음 · PNG 권장';
  elements.customLogoButton.textContent = customLogo ? '로고 변경…' : '로고 이미지 선택…';
}

function readMetadataControls() {
  const image = currentEditorImage();
  if (!image) return;
  const previousOverride = state.metadataOverrides.get(image.id) || {};
  const override = {
    ...previousOverride,
    brandMode: elements.metadataBrandControl.value
  };
  for (const [controlId, key] of metadataControls) {
    override[key] = elements[controlId].value.trim();
  }
  state.metadataOverrides.set(image.id, override);
  queueEditorPreview();
}

async function chooseCustomLogoForCurrentImage() {
  const image = currentEditorImage();
  if (!image) return false;
  try {
    const result = await bridge.chooseCustomLogo();
    if (!result || result.canceled || !result.dataUrl) return false;
    const previousOverride = state.metadataOverrides.get(image.id) || {};
    state.metadataOverrides.set(image.id, {
      ...previousOverride,
      brandMode: 'custom',
      customLogo: result
    });
    elements.metadataBrandControl.value = 'custom';
    syncCustomLogoControls(image);
    queueEditorPreview();
    setStatus(`${image.name}에 커스텀 로고 ${result.name}을 적용했습니다.`);
    return true;
  } catch (error) {
    setStatus(error.message || String(error), true);
    return false;
  }
}

const CENTERED_ADJUSTMENTS = new Set(['textOffsetY', 'logoOffsetX', 'logoOffsetY']);

function formatAdjustmentValue(key, percent) {
  if (!CENTERED_ADJUSTMENTS.has(key)) return `${percent}%`;
  return percent > 0 ? `+${percent}` : String(percent);
}

function syncAdjustmentControls() {
  const preset = selectedPreset();
  if (!preset) return;
  if (!state.adjustments) state.adjustments = defaultAdjustments(preset);

  for (const [controlId, key, outputId] of rangeAdjustments) {
    const percent = Math.round(state.adjustments[key] * 100);
    elements[controlId].value = String(percent);
    elements[outputId].value = formatAdjustmentValue(key, percent);
  }
  elements.backgroundColorControl.value = state.adjustments.background;
  elements.foregroundColorControl.value = state.adjustments.foreground;
  elements.showExifControl.checked = state.adjustments.showExif;
  elements.showDateControl.checked = state.adjustments.showDate;
  elements.showLensControl.checked = state.adjustments.showLens;
  elements.showLogoControl.checked = state.adjustments.showLogo;
  elements.outputFormatControl.value = state.adjustments.outputFormat;
  const jpegQuality = Math.round(state.adjustments.jpegQuality * 100);
  elements.jpegQualityControl.value = String(jpegQuality);
  elements.jpegQualityValue.value = `${jpegQuality}%`;
  const logoControlsDisabled = !preset.showLogo || !state.adjustments.showLogo;
  elements.logoScaleControl.disabled = logoControlsDisabled;
  elements.logoOffsetXControl.disabled = logoControlsDisabled;
  elements.logoOffsetYControl.disabled = logoControlsDisabled;
  elements.showLogoControl.disabled = !preset.showLogo;
  elements.bandScaleControl.disabled = !preset.showExif;
  elements.jpegQualityControl.disabled = !['source', 'jpeg'].includes(
    state.adjustments.outputFormat
  );
}

function syncAutomaticLogoOffset(image, metadata) {
  const adjustments = image ? state.adjustmentsByImage.get(image.id) : null;
  if (!adjustments?.logoOffsetXAuto) return;
  adjustments.logoOffsetX = defaultLogoOffsetX(metadata?.brand, adjustments.infoLayout);
  if (image.id === currentEditorImage()?.id) {
    state.adjustments = adjustments;
    const percent = Math.round(adjustments.logoOffsetX * 100);
    elements.logoOffsetXControl.value = String(percent);
    elements.logoOffsetXValue.value = formatAdjustmentValue('logoOffsetX', percent);
  }
}

function setCustomColorPanel(open) {
  elements.customColorPanel.classList.toggle('hidden', !open);
  elements.customFrameButton.setAttribute('aria-expanded', String(open));
  syncFrameStyleButtons();
}

function syncFrameStyleButtons() {
  const presetId = state.selectedPresetId;
  const preset = selectedPreset();
  const colorsMatchPreset = Boolean(
    preset && state.adjustments &&
    state.adjustments.background.toLowerCase() === preset.colors.background.toLowerCase() &&
    state.adjustments.foreground.toLowerCase() === preset.colors.foreground.toLowerCase()
  );
  const customOpen = !elements.customColorPanel.classList.contains('hidden');
  const customActive = customOpen || !colorsMatchPreset;
  elements.whiteFrameButton.classList.toggle(
    'active', !customActive && presetId === 'classic-white'
  );
  elements.blackFrameButton.classList.toggle(
    'active', !customActive && presetId === 'minimal-black'
  );
  elements.customFrameButton.classList.toggle('active', customActive);
  if (state.adjustments) {
    elements.customBackgroundSwatch.style.background = state.adjustments.background;
    elements.customForegroundSwatch.style.background = state.adjustments.foreground;
  }
}

function syncInfoLayoutButtons() {
  const infoLayout = state.adjustments?.infoLayout === 'center' ? 'center' : 'reference';
  elements.referenceLayoutButton.classList.toggle('active', infoLayout === 'reference');
  elements.centerLayoutButton.classList.toggle('active', infoLayout === 'center');
}

function selectInfoLayout(infoLayout) {
  if (!state.adjustments || !['reference', 'center'].includes(infoLayout)) return;
  if (state.adjustments.infoLayout === infoLayout) return;
  state.adjustments.infoLayout = infoLayout;
  const image = currentEditorImage();
  const sourceMetadata = state.sourceMetadata.get(image?.id) || {};
  const metadata = resolvedMetadata(
    sourceMetadata,
    image ? state.metadataOverrides.get(image.id) || null : null
  );
  state.adjustments.logoOffsetX = defaultLogoOffsetX(metadata.brand, infoLayout);
  state.adjustments.logoOffsetXAuto = true;
  if (image) state.adjustmentsByImage.set(image.id, state.adjustments);
  syncAdjustmentControls();
  syncInfoLayoutButtons();
  queueEditorPreview();
  setStatus(infoLayout === 'reference'
    ? '기본 정보 배치를 적용했습니다.'
    : '중앙 로고 배치를 적용했습니다.');
}

function selectFrameStyle(presetId) {
  const preset = state.presets.find((item) => item.id === presetId);
  if (!preset) return;
  const alreadyApplied = state.selectedPresetId === presetId && state.adjustments &&
    state.adjustments.background.toLowerCase() === preset.colors.background.toLowerCase() &&
    state.adjustments.foreground.toLowerCase() === preset.colors.foreground.toLowerCase();
  setCustomColorPanel(false);
  if (alreadyApplied) return;
  const image = currentEditorImage();
  state.selectedPresetId = presetId;
  const previousAdjustments = state.adjustments || defaultAdjustments(preset);
  state.adjustments = {
    ...previousAdjustments,
    background: preset.colors.background,
    foreground: preset.colors.foreground
  };
  if (image) {
    state.presetByImage.set(image.id, presetId);
    state.adjustmentsByImage.set(image.id, state.adjustments);
  }
  elements.editorPresetName.textContent = preset.name;
  syncAdjustmentControls();
  syncFrameStyleButtons();
  syncInfoLayoutButtons();
  queueEditorPreview();
  setStatus(`${preset.name} 프레임으로 변경했습니다.`);
}

function readAdjustmentControls(changedControlId = '') {
  if (!state.adjustments) return;
  for (const [controlId, key, outputId] of rangeAdjustments) {
    const percent = Number(elements[controlId].value);
    state.adjustments[key] = percent / 100;
    elements[outputId].value = formatAdjustmentValue(key, percent);
  }
  state.adjustments.background = elements.backgroundColorControl.value;
  state.adjustments.foreground = elements.foregroundColorControl.value;
  state.adjustments.showExif = elements.showExifControl.checked;
  state.adjustments.showDate = elements.showDateControl.checked;
  state.adjustments.showLens = elements.showLensControl.checked;
  state.adjustments.showLogo = elements.showLogoControl.checked;
  state.adjustments.outputFormat = elements.outputFormatControl.value;
  state.adjustments.jpegQuality = Number(elements.jpegQualityControl.value) / 100;
  if (changedControlId === 'logoOffsetXControl') {
    state.adjustments.logoOffsetXAuto = false;
  }
  elements.jpegQualityValue.value = `${elements.jpegQualityControl.value}%`;
  elements.jpegQualityControl.disabled = !['source', 'jpeg'].includes(
    state.adjustments.outputFormat
  );
  const preset = selectedPreset();
  const logoControlsDisabled = !preset?.showLogo || !state.adjustments.showLogo;
  elements.logoScaleControl.disabled = logoControlsDisabled;
  elements.logoOffsetXControl.disabled = logoControlsDisabled;
  elements.logoOffsetYControl.disabled = logoControlsDisabled;
  const image = currentEditorImage();
  if (image) state.adjustmentsByImage.set(image.id, state.adjustments);
  if (changedControlId === 'backgroundColorControl' ||
      changedControlId === 'foregroundColorControl') {
    syncFrameStyleButtons();
  }
}

function resetAdjustmentValue(key) {
  const image = currentEditorImage();
  const preset = presetForImage(image) || selectedPreset();
  if (!state.adjustments || !preset) return;
  const defaults = defaultAdjustments(preset);
  if (!Object.prototype.hasOwnProperty.call(defaults, key)) return;
  state.adjustments[key] = defaults[key];
  if (key === 'logoOffsetX') {
    const sourceMetadata = state.sourceMetadata.get(image?.id) || {};
    const metadata = resolvedMetadata(
      sourceMetadata,
      image ? state.metadataOverrides.get(image.id) || null : null
    );
    state.adjustments.logoOffsetX = defaultLogoOffsetX(
      metadata.brand,
      state.adjustments.infoLayout
    );
    state.adjustments.logoOffsetXAuto = true;
  }
  if (image) state.adjustmentsByImage.set(image.id, state.adjustments);
  syncAdjustmentControls();
  queueEditorPreview();
  const labels = {
    textScale: '전체 글씨 크기',
    secondaryScale: '보조 글씨 크기',
    textOffsetY: '전체 글씨 위아래 위치',
    frameScale: '프레임 여백',
    bandScale: '정보 영역 높이',
    logoScale: '로고 크기',
    logoOffsetX: '로고 가로 위치',
    logoOffsetY: '로고 세로 위치',
    jpegQuality: 'JPEG 품질'
  };
  setStatus(`${labels[key] || '설정'}을 기본값으로 복원했습니다.`);
}

function renderEditorFilmstrip({ revealActive = false } = {}) {
  const images = state.workImages;
  const previousScroll = elements.editorFilmstripTrack.scrollLeft;
  const items = images.map((image, index) => {
    const item = document.createElement('div');
    const status = state.exportStatuses.get(image.id) || 'pending';
    const selectedForExport = state.selectedImageIds.has(image.id);
    item.className = `editor-filmstrip-item status-${status}`;
    item.classList.toggle('active', index === state.previewIndex);
    item.classList.toggle('selected-for-export', selectedForExport);
    item.setAttribute('role', 'option');
    item.tabIndex = 0;
    item.setAttribute('aria-selected', String(index === state.previewIndex));
    item.setAttribute('aria-label', `${index + 1}번 사진 ${image.name}`);

    const thumbWrap = document.createElement('span');
    thumbWrap.className = 'editor-filmstrip-thumb-wrap';
    const thumbnail = document.createElement('img');
    attachLazyThumbnail(image, thumbnail);
    thumbnail.alt = '';
    const badge = document.createElement('span');
    badge.className = 'editor-filmstrip-status';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = status === 'processing'
      ? '…'
      : status === 'done'
        ? '✓'
        : status === 'error'
          ? '!'
          : String(index + 1);
    thumbWrap.append(thumbnail, badge);

    const name = document.createElement('span');
    name.className = 'editor-filmstrip-name';
    name.textContent = image.name;

    const selectionButton = document.createElement('button');
    selectionButton.type = 'button';
    selectionButton.className = 'editor-filmstrip-select';
    selectionButton.classList.toggle('selected', selectedForExport);
    selectionButton.textContent = selectedForExport ? '✓' : '';
    selectionButton.title = selectedForExport ? '내보내기 선택 해제' : '내보내기로 선택';
    selectionButton.setAttribute('aria-label', selectionButton.title);
    selectionButton.setAttribute('aria-pressed', String(selectedForExport));
    selectionButton.addEventListener('click', (event) => {
      event.stopPropagation();
      if (selectedForExport) {
        state.selectedImageIds.delete(image.id);
      } else {
        state.selectedImageIds.add(image.id);
        if (state.exportStatuses.get(image.id) === 'done' ||
            state.exportStatuses.get(image.id) === 'error') {
          state.exportStatuses.set(image.id, 'pending');
        }
      }
      renderEditorFilmstrip();
      updateActionBar();
      setStatus(selectedForExport
        ? `${image.name}을 이번 내보내기에서 제외했습니다.`
        : `${image.name}을 이번 내보내기로 선택했습니다.`);
    });

    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'editor-filmstrip-remove';
    removeButton.textContent = '×';
    removeButton.title = '작업 목록에서 제거';
    removeButton.setAttribute('aria-label', `${image.name} 작업 목록에서 제거`);
    removeButton.addEventListener('click', (event) => {
      event.stopPropagation();
      removeImageFromWorklist(image.id);
    });

    const activate = () => {
      state.previewIndex = index;
      activateImageSettings(image);
      renderEditorPreview({ syncMetadata: true, revealFilmstrip: true });
    };
    item.append(thumbWrap, name, selectionButton, removeButton);
    item.addEventListener('click', activate);
    item.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      activate();
    });
    return item;
  });

  elements.editorFilmstripTrack.replaceChildren(...items);
  const selectedCount = selectedImages().length;
  const allSelected = images.length > 0 && selectedCount === images.length;
  elements.editorFilmstripCount.textContent = `${selectedCount}/${images.length}개 선택`;
  elements.editorToggleSelectionButton.textContent = allSelected ? '전체 선택 해제' : '전체 선택';
  elements.editorToggleSelectionButton.disabled = images.length === 0;
  elements.editorClearButton.disabled = images.length === 0;
  elements.editorFilmstripTrack.scrollLeft = previousScroll;
  if (revealActive) {
    requestAnimationFrame(() => {
      elements.editorFilmstripTrack.querySelector('.active')?.scrollIntoView({
        block: 'nearest',
        inline: 'center',
        behavior: 'smooth'
      });
    });
  }
}

async function renderEditorPreview({
  syncMetadata = false,
  showLoading = true,
  revealFilmstrip = false,
  adjustmentsOnly = false
} = {}) {
  const images = state.workImages;
  if (!images.length) {
    previewToken += 1;
    elements.editorLoading.classList.add('hidden');
    elements.editorPreviewFrame.classList.add('hidden');
    elements.editorEmptyState.classList.remove('hidden');
    elements.editorImageCount.textContent = '0 / 0';
    elements.previewZoomControl.disabled = true;
    elements.previewZoomOutButton.disabled = true;
    elements.previewZoomInButton.disabled = true;
    elements.previewZoomFitButton.disabled = true;
    renderEditorFilmstrip();
    updateActionBar();
    return;
  }
  state.previewIndex = Math.max(0, Math.min(state.previewIndex, images.length - 1));
  const image = images[state.previewIndex];
  const preset = presetForImage(image);
  if (!preset) return;
  // 슬라이더를 움직이는 중에는 건너뛴다. 컨트롤 값을 되써서 드래그와 부딪히고,
  // 필름스트립 DOM 을 통째로 다시 만드는 비용도 매 단계 들어간다.
  if (!adjustmentsOnly) activateImageSettings(image);
  const imageAdjustments = adjustmentsForImage(image, preset);
  elements.previewZoomControl.disabled = false;
  elements.previewZoomOutButton.disabled = false;
  elements.previewZoomInButton.disabled = false;
  elements.previewZoomFitButton.disabled = false;
  elements.editorEmptyState.classList.add('hidden');
  elements.editorPreviewFrame.classList.remove('hidden');
  const token = ++previewToken;
  const hadSourceMetadata = state.sourceMetadata.has(image.id);
  if (!adjustmentsOnly) renderEditorFilmstrip({ revealActive: revealFilmstrip });

  if (showLoading || !elements.editorPreviewImage.width) {
    elements.editorLoading.classList.remove('hidden');
  }
  elements.editorImageCount.textContent = `${state.previewIndex + 1} / ${images.length}`;

  try {
    const rendered = await renderFramedDataUrl(image, preset, {
      preview: true,
      adjustments: imageAdjustments,
      metadataOverride: state.metadataOverrides.get(image.id) || null,
      targetCanvas: elements.editorPreviewImage
    });
    if (token !== previewToken) return;
    state.sourceMetadata.set(image.id, rendered.sourceMetadata);
    if (!adjustmentsOnly) {
      syncAutomaticLogoOffset(image, rendered.metadata);
      if (syncMetadata || !hadSourceMetadata) {
        syncMetadataControls(image, rendered.sourceMetadata);
      }
    }
    state.previewAspectRatio = rendered.width && rendered.height
      ? rendered.width / rendered.height
      : 1;
    fitEditorPreviewImage();
    elements.editorLoading.classList.add('hidden');
  } catch (error) {
    if (token !== previewToken) return;
    elements.editorLoading.classList.add('hidden');
    setStatus(error.message || String(error), true);
  }
}

// 연속된 슬라이더 입력을 한 프레임에 한 번만 반영한다.
let previewFrameQueued = false;
function queueEditorPreview() {
  if (previewFrameQueued) return;
  previewFrameQueued = true;
  requestAnimationFrame(() => {
    previewFrameQueued = false;
    renderEditorPreview({ showLoading: false, adjustmentsOnly: true });
  });
}

function openEditor() {
  const preset = selectedPreset();
  if (!preset || !state.selectedImageIds.size) return;
  addImagesToWorklist(
    state.images.filter((image) => state.selectedImageIds.has(image.id))
  );
  if (!state.adjustments) state.adjustments = defaultAdjustments(preset);
  state.previewIndex = 0;
  state.exportStatuses = new Map(
    selectedImages().map((image) => [image.id, 'pending'])
  );
  elements.editorPresetName.textContent = preset.name;
  activateImageSettings(selectedImages()[0]);
  syncAdjustmentControls();
  syncFrameStyleButtons();
  showView();
  setStatus('미리보기를 확인하고 프레임 값을 조정하세요.');
  renderEditorPreview({ syncMetadata: true, revealFilmstrip: true });
}


// ──────────────────────────────────────────
// 업데이트 알림
// ──────────────────────────────────────────
function showUpdateModal(report) {
  const notes = (report.notes || []).filter(Boolean);
  const body = [
    `현재 ${report.currentVersion} → 새 버전 ${report.latestVersion}` +
      (report.releasedAt ? ` (${report.releasedAt})` : ''),
    notes.length ? `\n${notes.map((note) => `· ${note}`).join('\n')}` : '',
    report.required
      ? '\n이 버전은 꼭 업데이트해야 합니다.'
      : '\n다운로드 후 설치 프로그램을 실행하고 Resolve를 다시 시작해주세요.'
  ].filter(Boolean).join('\n');

  const download = () => {
    bridge.openUpdateDownload(report.downloadUrl || report.releaseNotesUrl)
      .then(() => { if (!report.required) hideAppModal(true); })
      .catch((error) => setStatus(error.message || String(error), true));
  };

  showAppModal(
    report.required ? '업데이트가 필요합니다' : `새 버전 ${report.latestVersion}`,
    body,
    {
      confirmLabel: '다운로드',
      locked: report.required,
      actions: report.required ? [] : [
        { label: '나중에', onSelect: () => hideAppModal(true) },
        {
          label: '이 버전 건너뛰기',
          onSelect: () => {
            bridge.skipUpdateVersion(report.latestVersion).catch(() => {});
            state.update = { ...report, skipped: true };
            syncUpdateBadge();
            hideAppModal(true);
          }
        }
      ]
    }
  );
  elements.appModalConfirmButton.onclick = download;
}

function hideUpdateToast() {
  elements.updateToast.classList.add('hidden');
}

// 평소 업데이트는 작은 토스트로만 알린다.
// 가운데를 막는 모달은 minimumVersion 미달일 때만 쓴다.
function showUpdateToast(report) {
  elements.updateToastTitle.textContent = `새 버전 ${report.latestVersion}`;
  elements.updateToastMeta.textContent =
    `현재 ${report.currentVersion}` + (report.releasedAt ? ` · ${report.releasedAt} 공개` : '');
  elements.updateToastNotes.replaceChildren(
    ...(report.notes || []).filter(Boolean).slice(0, 4).map((note) => {
      const item = document.createElement('li');
      item.textContent = note;
      return item;
    })
  );
  elements.updateToast.classList.remove('hidden');
}

function syncUpdateBadge() {
  const report = state.update;
  const visible = Boolean(report && report.status === 'update' && !report.skipped);
  elements.updateBadge.classList.toggle('hidden', !visible);
  if (!visible) return;
  elements.updateBadge.classList.toggle('required', Boolean(report.required));
  elements.updateBadgeLabel.textContent = report.required
    ? `업데이트 필요 ${report.latestVersion}`
    : `새 버전 ${report.latestVersion}`;
}

async function runUpdateCheck(force = false) {
  try {
    const report = await bridge.checkUpdate({ force });
    state.update = report;
    syncUpdateBadge();
    if (report.status === 'update' && report.required) {
      showUpdateModal(report);
    } else if (report.status === 'update' && !report.skipped) {
      showUpdateToast(report);
    } else if (force) {
      setStatus(report.status === 'current'
        ? `최신 버전입니다 (${report.currentVersion}).`
        : report.reason || '업데이트 정보를 확인하지 못했습니다.');
    }
  } catch (error) {
    console.log('[EXIF 프레임] 업데이트 확인 오류', error);
  }
}

// ──────────────────────────────────────────
// Resolve 라이브 연결
// ──────────────────────────────────────────
const LIVE_IMAGE_ID = 'resolve-live';
const LIVE_POLL_INTERVAL = 300;
const LIVE_SETTLE_DELAY = 250;
let livePollTimer = null;
let liveSettleTimer = null;
let liveFingerprint = '';
let liveBusy = false;

function resolvePhotoRecord(snapshot, id, isLive) {
  const sourcePath = snapshot.sourcePath || '';
  const extension = (sourcePath.split('.').pop() || 'JPG').toUpperCase();
  return {
    id,
    path: sourcePath,
    name: snapshot.name || '현재 사진',
    relativeFolder: 'Resolve',
    extension: extension.length > 5 ? 'JPG' : extension,
    modified: Date.now(),
    changed: Date.now(),
    bytes: 0,
    width: snapshot.width || 0,
    height: snapshot.height || 0,
    thumbnail: snapshot.dataUrl,
    hasExif: true,
    resolvePhoto: true,
    isLive: Boolean(isLive),
    photoUid: snapshot.photoUid || '',
    snapshot
  };
}

function showResolvePhoto(snapshot, id, isLive) {
  const record = resolvePhotoRecord(snapshot, id, isLive);
  state.sourceMetadata.delete(id);
  addImagesToWorklist([record]);
  const index = state.workImages.findIndex((image) => image.id === id);
  if (index >= 0) state.previewIndex = index;
  renderEditorPreview({ syncMetadata: true, revealFilmstrip: true });
  return record;
}

async function importCurrentResolvePhoto() {
  if (state.processing) return;
  elements.resolvePhotoButton.disabled = true;
  setStatus('Resolve에서 현재 사진을 가져오는 중…');
  try {
    const snapshot = await bridge.photoSnapshot({ maxDimension: 0 });
    const record = showResolvePhoto(
      snapshot,
      `resolve-${snapshot.photoUid || Date.now()}`,
      false
    );
    showView();
    const camera = [snapshot.metadata?.make, snapshot.metadata?.model]
      .filter(Boolean).join(' ');
    setStatus(`${record.name} 을 가져왔습니다${camera ? ` · ${camera}` : ''}`);
  } catch (error) {
    setStatus(error.message || String(error), true);
  } finally {
    elements.resolvePhotoButton.disabled = false;
  }
}

async function applyLivePhoto() {
  if (liveBusy || !state.liveMode) return;
  liveBusy = true;
  try {
    const snapshot = await bridge.photoSnapshot({ maxDimension: 1200 });
    showResolvePhoto(snapshot, LIVE_IMAGE_ID, true);
  } catch (error) {
    setStatus(error.message || String(error), true);
  } finally {
    liveBusy = false;
  }
}

async function pollLivePhoto() {
  if (!state.liveMode || document.hidden || liveBusy || state.processing) return;
  let probe = null;
  try {
    probe = await bridge.photoFingerprint();
  } catch {
    return;
  }
  if (!probe.available) {
    if (liveFingerprint !== 'unavailable') {
      liveFingerprint = 'unavailable';
      setStatus(probe.reason || 'Resolve 사진을 읽지 못했습니다.', true);
    }
    return;
  }
  if (probe.fingerprint === liveFingerprint) return;
  liveFingerprint = probe.fingerprint;
  // 컬러 휠을 끄는 동안에는 값이 계속 바뀌므로, 손을 멈춘 뒤 한 번만 다시 받는다.
  clearTimeout(liveSettleTimer);
  liveSettleTimer = setTimeout(applyLivePhoto, LIVE_SETTLE_DELAY);
}

function setLiveMode(enabled) {
  state.liveMode = Boolean(enabled);
  elements.liveToggleButton.classList.toggle('active', state.liveMode);
  elements.liveToggleButton.setAttribute('aria-pressed', String(state.liveMode));
  elements.liveToggleLabel.textContent = state.liveMode ? '라이브 중' : '라이브';
  if (elements.liveBadge) elements.liveBadge.classList.toggle('hidden', !state.liveMode);
  clearInterval(livePollTimer);
  clearTimeout(liveSettleTimer);
  livePollTimer = null;
  if (!state.liveMode) {
    setStatus('라이브 연결을 껐습니다.');
    return;
  }
  liveFingerprint = '';
  livePollTimer = setInterval(pollLivePhoto, LIVE_POLL_INTERVAL);
  setStatus('라이브 연결 중 — Resolve에서 사진을 바꾸거나 색을 만지면 따라옵니다.');
  pollLivePhoto();
}

async function applySelectedPreset() {
  const selected = selectedImages();
  if (!selected.length || state.processing) return;

  state.lastOutputPath = '';
  state.processing = true;
  elements.temporaryFolderButton.disabled = true;
  elements.syncFolderButton.disabled = true;
  elements.projectFolderButton.disabled = true;
  elements.outputSubfolderControl.disabled = true;
  updateActionBar();
  const outputs = [];
  const failures = [];
  for (const image of selected) state.exportStatuses.set(image.id, 'pending');
  renderEditorFilmstrip();

  try {
    for (let index = 0; index < selected.length; index += 1) {
      const image = selected[index];
      const preset = presetForImage(image);
      const imageAdjustments = adjustmentsForImage(image, preset);
      if (!preset || !imageAdjustments) {
        failures.push({ image, error: new Error('사진의 프레임 설정을 찾지 못했습니다.') });
        state.exportStatuses.set(image.id, 'error');
        continue;
      }
      state.exportStatuses.set(image.id, 'processing');
      renderEditorFilmstrip({ revealActive: true });
      setStatus(`${index + 1}/${selected.length} · ${image.name} 프레임 합성 중…`);
      try {
        const rendered = await renderFramedDataUrl(image, preset, {
          adjustments: imageAdjustments,
          metadataOverride: state.metadataOverrides.get(image.id) || null
        });
        const saved = await bridge.saveRenderedImage({
          sourcePath: image.path,
          fromResolve: Boolean(image.resolvePhoto),
          presetId: preset.id,
          dataUrl: rendered.dataUrl,
          outputFormat: rendered.outputFormat,
          metadata: rendered.metadata
        });
        outputs.push({ ...saved, imageId: image.id });
        state.exportStatuses.set(image.id, 'done');
      } catch (error) {
        failures.push({ image, error });
        state.exportStatuses.set(image.id, 'error');
      }
      renderEditorFilmstrip();
    }

    const preserved = outputs.filter((output) => output.metadataPreserved).length;
    state.lastOutputPath = outputs[0]?.outputPath || '';
    for (const output of outputs) state.selectedImageIds.delete(output.imageId);
    renderEditorFilmstrip();
    if (outputs.length) {
      setStatus(
        `${outputs.length}개 출력 완료${failures.length ? ` · 실패 ${failures.length}개` : ''} · 메타데이터 유지 ${preserved}개 · ${outputs[0].outputPath}`,
        failures.length > 0
      );
    } else {
      const firstError = failures[0]?.error;
      setStatus(firstError?.message || '선택한 사진을 내보내지 못했습니다.', true);
    }
    updateActionBar();
  } catch (error) {
    setStatus(error.message || String(error), true);
  } finally {
    state.processing = false;
    elements.temporaryFolderButton.disabled = false;
    elements.syncFolderButton.disabled = false;
    elements.projectFolderButton.disabled = false;
    elements.outputSubfolderControl.disabled = false;
    updateActionBar();
  }
}

window.addEventListener('DOMContentLoaded', async () => {
  applyPlatformAdjustments();
  for (const id of [
    'projectLabel', 'pageBadge', 'libraryTabButton', 'presetTabButton',
    'libraryView', 'presetView', 'editorView', 'temporaryFolderButton',
    'syncFolderButton', 'syncFolderButtonLabel', 'projectFolderButton',
    'resolvePhotoButton', 'liveToggleButton', 'liveToggleLabel', 'liveBadge',
    'outputFolderLabel', 'outputFolderPath', 'outputSubfolderControl',
    'favoriteFolderButton', 'sourceSections', 'sourceTitle', 'sourcePath',
    'imageSearchInput', 'sortSelect',
    'openSourceButton', 'refreshButton',
    'watchBadge', 'imageCount', 'exifCount', 'scanNotice', 'imageEmptyState',
    'imageGrid', 'selectAllButton', 'removeSelectedButton', 'presetCount',
    'presetGrid', 'presetEmptyState', 'actionTitle', 'statusText',
    'primaryActionButton', 'openOutputFolderButton', 'blehaTvButton',
    'sourceSectionTemplate', 'sourceItemTemplate',
    'imageCardTemplate', 'presetCardTemplate',
    'editorPresetName', 'editorImageCount', 'editorLoading', 'editorStage',
    'editorPreviewSurface', 'editorPreviewFrame', 'editorPreviewImage',
    'previewZoomControl',
    'previewZoomValue', 'previewZoomOutButton', 'previewZoomInButton',
    'previewZoomFitButton',
    'editorEmptyState', 'editorFilmstripCount', 'editorFilmstripTrack',
    'editorToggleSelectionButton', 'editorClearButton', 'fileDropOverlay',
    'resetAdjustmentsButton', 'textScaleControl', 'textScaleValue',
    'secondaryScaleControl', 'secondaryScaleValue',
    'textOffsetYControl', 'textOffsetYValue', 'frameScaleControl',
    'frameScaleValue', 'bandScaleControl', 'bandScaleValue', 'logoScaleControl',
    'logoScaleValue', 'logoOffsetXControl', 'logoOffsetXValue',
    'logoOffsetYControl', 'logoOffsetYValue',
    'backgroundColorControl', 'foregroundColorControl',
    'customFrameButton', 'customColorPanel', 'customBackgroundSwatch',
    'customForegroundSwatch', 'adjustmentPresetControl',
    'adjustmentPresetNameControl', 'saveAdjustmentPresetButton',
    'deleteAdjustmentPresetButton',
    'showExifControl', 'showDateControl', 'showLensControl', 'showLogoControl',
    'outputFormatControl', 'jpegQualityControl', 'jpegQualityValue',
    'metadataImageLabel', 'metadataBrandControl', 'customLogoRow',
    'customLogoButton', 'customLogoName', 'metadataMakeControl',
    'metadataModelControl', 'metadataLensControl', 'metadataIsoControl',
    'metadataFocalLengthControl', 'metadataApertureControl',
    'metadataShutterControl', 'metadataDateControl', 'resetMetadataButton',
    'appModalOverlay', 'appModalTitle', 'appModalMessage', 'appModalImage',
    'appModalCandidates',
    'appModalConfirmButton', 'appModalSecondaryButton', 'appModalTertiaryButton',
    'updateBadge', 'updateBadgeLabel', 'updateToast', 'updateToastTitle',
    'updateToastMeta', 'updateToastNotes', 'updateToastClose',
    'updateToastDownload', 'updateToastSkip',
    'whiteFrameButton', 'blackFrameButton', 'referenceLayoutButton',
    'centerLayoutButton'
  ]) {
    elements[id] = document.getElementById(id);
  }

  const automaticBrandOption = document.createElement('option');
  automaticBrandOption.value = 'auto';
  automaticBrandOption.textContent = 'EXIF 자동';
  elements.metadataBrandControl.appendChild(automaticBrandOption);
  const noBrandOption = document.createElement('option');
  noBrandOption.value = 'none';
  noBrandOption.textContent = '로고 없음';
  elements.metadataBrandControl.appendChild(noBrandOption);
  const customBrandOption = document.createElement('option');
  customBrandOption.value = 'custom';
  customBrandOption.textContent = '커스텀 로고…';
  elements.metadataBrandControl.appendChild(customBrandOption);
  for (const brand of BRAND_DEFINITIONS) {
    const option = document.createElement('option');
    option.value = brand.id;
    option.textContent = brand.file ? brand.label : `${brand.label} (텍스트)`;
    elements.metadataBrandControl.appendChild(option);
  }

  elements.libraryTabButton.addEventListener('click', () => showView('library'));
  elements.presetTabButton.addEventListener('click', () => showView('preset'));
  elements.editorToggleSelectionButton.addEventListener('click', toggleAllEditorSelection);
  elements.editorClearButton.addEventListener('click', clearEditorWorklist);
  elements.previewZoomControl.addEventListener('input', () =>
    setPreviewZoom(Number(elements.previewZoomControl.value)));
  elements.previewZoomOutButton.addEventListener('click', () =>
    setPreviewZoom(Math.round((state.previewZoom * 100 - 10) / 10) * 10));
  elements.previewZoomInButton.addEventListener('click', () =>
    setPreviewZoom(Math.round((state.previewZoom * 100 + 10) / 10) * 10));
  elements.previewZoomFitButton.addEventListener('click', resetPreviewView);

  // 트랙패드 두 손가락 스크롤은 일반 wheel, 핀치는 ctrlKey 가 붙은 wheel 로 온다.
  // 예전에는 둘 다 확대로 처리해서 이동이 불가능했다.
  elements.editorStage.addEventListener('wheel', (event) => {
    if (elements.previewZoomControl.disabled) return;
    event.preventDefault();
    if (event.ctrlKey) {
      setPreviewZoom(
        state.previewZoom * 100 * Math.exp(-event.deltaY * 0.0075),
        stageAnchorFromEvent(event)
      );
      return;
    }
    if (event.shiftKey) movePreviewBy(-event.deltaY - event.deltaX, 0);
    else movePreviewBy(-event.deltaX, -event.deltaY);
  }, { passive: false });

  let panPointerId = null;
  let panOrigin = null;
  elements.editorStage.addEventListener('pointerdown', (event) => {
    if (elements.previewZoomControl.disabled || event.button !== 0) return;
    panPointerId = event.pointerId;
    panOrigin = {
      x: event.clientX,
      y: event.clientY,
      panX: state.previewPanX || 0,
      panY: state.previewPanY || 0
    };
    elements.editorStage.setPointerCapture(event.pointerId);
    elements.editorStage.classList.add('is-panning');
  });
  elements.editorStage.addEventListener('pointermove', (event) => {
    if (panPointerId !== event.pointerId || !panOrigin) return;
    state.previewPanX = panOrigin.panX + (event.clientX - panOrigin.x);
    state.previewPanY = panOrigin.panY + (event.clientY - panOrigin.y);
    clampPreviewPan();
    applyPreviewTransform();
  });
  const endPreviewPan = (event) => {
    if (panPointerId !== event.pointerId) return;
    panPointerId = null;
    panOrigin = null;
    elements.editorStage.classList.remove('is-panning');
  };
  elements.editorStage.addEventListener('pointerup', endPreviewPan);
  elements.editorStage.addEventListener('pointercancel', endPreviewPan);

  elements.resetAdjustmentsButton.addEventListener('click', () => {
    const image = currentEditorImage();
    const preset = presetForImage(image) || selectedPreset();
    if (!preset) return;
    state.adjustments = defaultAdjustments(preset);
    if (image) state.adjustmentsByImage.set(image.id, state.adjustments);
    syncAdjustmentControls();
    syncInfoLayoutButtons();
    queueEditorPreview();
    setStatus(image
      ? `${image.name}의 프레임 설정을 기본값으로 복원했습니다.`
      : '프레임 설정을 기본값으로 복원했습니다.');
  });
  elements.resetMetadataButton.addEventListener('click', () => {
    const image = currentEditorImage();
    if (!image) return;
    state.metadataOverrides.delete(image.id);
    const sourceMetadata = state.sourceMetadata.get(image.id) || {};
    syncMetadataControls(image, sourceMetadata);
    queueEditorPreview();
    setStatus(`${image.name}의 자동 인식 촬영 정보를 복원했습니다.`);
  });

  for (const [controlId] of rangeAdjustments) {
    elements[controlId].addEventListener('input', () => {
      readAdjustmentControls(controlId);
      queueEditorPreview();
    });
  }
  for (const head of document.querySelectorAll('.adjust-group-head')) {
    head.addEventListener('click', () => {
      const group = head.closest('.adjust-group');
      const collapsed = group.classList.toggle('collapsed');
      head.setAttribute('aria-expanded', String(!collapsed));
    });
  }
  for (const button of document.querySelectorAll('.range-reset-button')) {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      resetAdjustmentValue(button.dataset.adjustmentKey);
    });
  }
  for (const controlId of [
    'backgroundColorControl', 'foregroundColorControl', 'showExifControl',
    'showDateControl', 'showLensControl', 'showLogoControl', 'outputFormatControl',
    'jpegQualityControl'
  ]) {
    elements[controlId].addEventListener('input', () => {
      readAdjustmentControls(controlId);
      queueEditorPreview();
    });
  }
  for (const [controlId] of metadataControls) {
    elements[controlId].addEventListener('input', readMetadataControls);
  }
  elements.metadataBrandControl.addEventListener('change', async () => {
    const image = currentEditorImage();
    const previousOverride = image ? state.metadataOverrides.get(image.id) : null;
    const previousMode = previousOverride?.brandMode || 'auto';
    const previousCustomLogo = previousOverride?.customLogo || null;
    readMetadataControls();
    syncCustomLogoControls(image);
    if (elements.metadataBrandControl.value !== 'custom' || previousCustomLogo) return;
    const selected = await chooseCustomLogoForCurrentImage();
    if (selected) return;
    elements.metadataBrandControl.value = previousMode;
    readMetadataControls();
    syncCustomLogoControls(image);
  });
  elements.customLogoButton.addEventListener('click', () => {
    chooseCustomLogoForCurrentImage();
  });
  elements.temporaryFolderButton.addEventListener('click', () => importComputerFiles());
  elements.syncFolderButton.addEventListener('click', toggleSynchronizedFolder);
  elements.resolvePhotoButton.addEventListener('click', importCurrentResolvePhoto);
  elements.liveToggleButton.addEventListener('click', () => setLiveMode(!state.liveMode));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.liveMode) pollLivePhoto();
  });
  elements.projectFolderButton.addEventListener('click', chooseProjectOutputFolder);
  elements.outputSubfolderControl.addEventListener('change', updateOutputSubfolderOption);
  elements.favoriteFolderButton.addEventListener('click', () => addFolder('favorite'));
  elements.selectAllButton.addEventListener('click', toggleSelectAllImages);
  elements.removeSelectedButton.addEventListener('click', removeSelectedImagesFromList);
  elements.whiteFrameButton.addEventListener('click', () => selectFrameStyle('classic-white'));
  elements.blackFrameButton.addEventListener('click', () => selectFrameStyle('minimal-black'));
  elements.customFrameButton.addEventListener('click', () => {
    setCustomColorPanel(elements.customColorPanel.classList.contains('hidden'));
  });
  elements.adjustmentPresetControl.addEventListener('change', () => {
    const presetId = elements.adjustmentPresetControl.value;
    if (!presetId) {
      const restoredCount = restoreSettingsBeforeAdjustmentPreset();
      elements.adjustmentPresetNameControl.value = '';
      syncAdjustmentPresetButtons();
      setStatus(`설정 프리셋을 해제하고 사진 ${restoredCount}개의 이전 개별 설정을 복원했습니다.`);
      return;
    }
    applyAdjustmentPreset(presetId);
  });
  elements.adjustmentPresetNameControl.addEventListener('input', syncAdjustmentPresetButtons);
  elements.adjustmentPresetNameControl.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    saveCurrentAdjustmentPreset();
  });
  elements.saveAdjustmentPresetButton.addEventListener('click', saveCurrentAdjustmentPreset);
  elements.deleteAdjustmentPresetButton.addEventListener('click', deleteSelectedAdjustmentPreset);
  elements.referenceLayoutButton.addEventListener('click', () => selectInfoLayout('reference'));
  elements.centerLayoutButton.addEventListener('click', () => selectInfoLayout('center'));
  elements.appModalConfirmButton.onclick = () => hideAppModal(true);
  elements.updateBadge.addEventListener('click', () => {
    if (!state.update) return;
    if (state.update.required) showUpdateModal(state.update);
    else if (elements.updateToast.classList.contains('hidden')) showUpdateToast(state.update);
    else hideUpdateToast();
  });
  elements.updateToastClose.addEventListener('click', hideUpdateToast);
  elements.updateToastDownload.addEventListener('click', () => {
    const report = state.update;
    if (!report) return;
    bridge.openUpdateDownload(report.downloadUrl || report.releaseNotesUrl)
      .then(hideUpdateToast)
      .catch((error) => setStatus(error.message || String(error), true));
  });
  elements.updateToastSkip.addEventListener('click', () => {
    const report = state.update;
    if (!report) return;
    bridge.skipUpdateVersion(report.latestVersion).catch(() => {});
    state.update = { ...report, skipped: true };
    syncUpdateBadge();
    hideUpdateToast();
    setStatus(`${report.latestVersion} 알림을 끕니다. 다음 버전부터 다시 알려드립니다.`);
  });
  elements.appModalOverlay.addEventListener('click', (event) => {
    if (event.target === elements.appModalOverlay) hideAppModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !elements.appModalOverlay.classList.contains('hidden')) {
      hideAppModal();
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (state.view !== 'editor' || !elements.appModalOverlay.classList.contains('hidden')) {
      return;
    }
    if (event.target instanceof Element &&
        event.target.closest('input, textarea, select, [contenteditable="true"]')) {
      return;
    }
    event.preventDefault();
    moveEditorSelection(event.key === 'ArrowLeft' ? -1 : 1);
  });
  elements.refreshButton.addEventListener('click', () => loadImages());
  elements.openSourceButton.addEventListener('click', () => {
    if (state.selectedSourceId) bridge.openSource(state.selectedSourceId);
  });
  elements.openOutputFolderButton.addEventListener('click', () => {
    if (!state.lastOutputPath) return;
    bridge.openOutputFolder(state.lastOutputPath).catch((error) =>
      setStatus(error.message || String(error), true));
  });
  elements.blehaTvButton.addEventListener('click', () => {
    bridge.openBlehaTV().catch((error) =>
      setStatus(error.message || String(error), true));
  });

  elements.imageSearchInput.addEventListener('input', () => {
    state.imageSearch = elements.imageSearchInput.value;
    renderImages();
  });
  elements.sortSelect.addEventListener('change', () => {
    state.imageSort = elements.sortSelect.value;
    renderImages();
  });
  elements.primaryActionButton.addEventListener('click', () => {
    if (state.view === 'library') {
      openEditor();
    } else if (state.view === 'preset' && !state.selectedImageIds.size) {
      showView('library');
    } else if (state.view === 'preset') {
      openEditor();
    } else if (state.view === 'editor') {
      applySelectedPreset();
    }
  });

  bridge.onLibraryChanged(() => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(async () => {
      try {
        await refreshLibrary({ quiet: true });
        await refreshSynchronizedFolders({ announce: true });
      } catch (error) {
        setStatus(error.message || String(error), true);
      }
    }, 350);
  });
  setupFileDrop();

  try {
    const [framePresets, adjustmentPresets] = await Promise.all([
      bridge.presets(),
      bridge.adjustmentPresets()
    ]);
    state.presets = framePresets;
    state.adjustmentPresets = Array.isArray(adjustmentPresets) ? adjustmentPresets : [];
    state.selectedPresetId = state.presets[0]?.id || null;
    state.adjustments = state.presets[0]
      ? defaultAdjustments(state.presets[0])
      : null;
    renderPresets();
    renderAdjustmentPresetOptions();
    await refreshLibrary();
    await refreshSynchronizedFolders();
    elements.editorPresetName.textContent = selectedPreset()?.name || '프레임 미리보기';
    syncAdjustmentControls();
    syncFrameStyleButtons();
    syncInfoLayoutButtons();
    showView();
    resetPreviewView();
    renderEditorPreview({ syncMetadata: true });
    setStatus('상단 버튼을 사용하거나 사진을 드래그앤드롭해 작업 목록에 추가하세요.');
    runPhotoApiCheck();
    runUpdateCheck();
  } catch (error) {
    setStatus(error.message || String(error), true);
  }
});

async function runPhotoApiCheck() {
  try {
    const report = await bridge.photoApiCheck();
    state.photoApiReport = report;
    console.log('[EXIF 프레임] Photo API 점검', report);
    if (report.usableBridge) {
      setStatus(`Photo API 점검 — ${report.summary}`);
    } else if (report.resolveVersion) {
      setStatus(
        `Photo API 점검 실패 · Resolve ${report.resolveVersion} · ${report.reportPath || '보고서 없음'}`,
        true
      );
    }
  } catch (error) {
    console.log('[EXIF 프레임] Photo API 점검 오류', error);
  }
}

window.addEventListener('beforeunload', () => {
  bridge.cleanup().catch(() => {});
});

window.addEventListener('resize', fitEditorPreviewImage);
