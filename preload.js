const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('animeSource', {
  status: () => ipcRenderer.invoke('service-status'),
  onStatus: (callback) => ipcRenderer.on('service-state', (_event, value) => callback(value)),
  calendar: () => ipcRenderer.invoke('bangumi-calendar'),
  bangumiSearch: (payload) => ipcRenderer.invoke('bangumi-search', payload),
  webSearch: (payload) => ipcRenderer.invoke('searx-search', payload),
  rssFetch: (payload) => ipcRenderer.invoke('rsshub-fetch', payload),
  inspectPage: (payload) => ipcRenderer.invoke('inspect-page', payload),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  openLogs: () => ipcRenderer.invoke('open-logs'),
});
