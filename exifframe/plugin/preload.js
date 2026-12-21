'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron/renderer');

contextBridge.exposeInMainWorld('exifFrame', {
  platform: process.platform,
  presets: () => ipcRenderer.invoke('exif-frame:presets'),
  photoApiCheck: () => ipcRenderer.invoke('exif-frame:photo-api-check'),
  checkUpdate: (options) => ipcRenderer.invoke('exif-frame:check-update', options),
  skipUpdateVersion: (version) => ipcRenderer.invoke('exif-frame:skip-update-version', version),
  openUpdateDownload: (url) => ipcRenderer.invoke('exif-frame:open-update-download', url),
  photoFingerprint: () => ipcRenderer.invoke('exif-frame:photo-fingerprint'),
  photoSnapshot: (options) => ipcRenderer.invoke('exif-frame:photo-snapshot', options),
  adjustmentPresets: () => ipcRenderer.invoke('exif-frame:adjustment-presets'),
  saveAdjustmentPreset: (preset) =>
    ipcRenderer.invoke('exif-frame:save-adjustment-preset', preset),
  deleteAdjustmentPreset: (presetId) =>
    ipcRenderer.invoke('exif-frame:delete-adjustment-preset', presetId),
  libraryState: () => ipcRenderer.invoke('exif-frame:library-state'),
  chooseFolder: (type) => ipcRenderer.invoke('exif-frame:choose-folder', type),
  setOutputFolderOptions: (options) =>
    ipcRenderer.invoke('exif-frame:set-output-folder-options', options),
  chooseFiles: () => ipcRenderer.invoke('exif-frame:choose-files'),
  chooseCustomLogo: () => ipcRenderer.invoke('exif-frame:choose-custom-logo'),
  importFiles: (filePaths) => ipcRenderer.invoke('exif-frame:import-files', filePaths),
  getPathForFile: (file) => typeof webUtils?.getPathForFile === 'function'
    ? webUtils.getPathForFile(file)
    : file?.path || '',
  removeSource: (sourceId) => ipcRenderer.invoke('exif-frame:remove-source', sourceId),
  scanSource: (sourceId) => ipcRenderer.invoke('exif-frame:scan-source', sourceId),
  loadThumbnail: (filePath) =>
    ipcRenderer.invoke('exif-frame:load-thumbnail', filePath),
  loadImage: (filePath, options) =>
    ipcRenderer.invoke('exif-frame:load-image', filePath, options),
  saveRenderedImage: (payload) =>
    ipcRenderer.invoke('exif-frame:save-rendered-image', payload),
  openOutputFolder: (outputPath) =>
    ipcRenderer.invoke('exif-frame:open-output-folder', outputPath),
  openSource: (sourceId) => ipcRenderer.invoke('exif-frame:open-source', sourceId),
  revealImage: (filePath) => ipcRenderer.invoke('exif-frame:reveal-image', filePath),
  openBlehaTV: () => ipcRenderer.invoke('exif-frame:open-bleha-tv'),
  onLibraryChanged: (callback) =>
    ipcRenderer.on('exif-frame:library-changed', callback),
  cleanup: () => ipcRenderer.invoke('exif-frame:cleanup')
});
