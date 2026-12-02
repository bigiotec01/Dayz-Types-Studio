const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('dzapi', {
  saveFile: (name, content) => ipcRenderer.invoke('save-file', name, content),
  saveToFolder: (files) => ipcRenderer.invoke('save-folder', files),
  pickMission: () => ipcRenderer.invoke('pick-mission'),
  applyMission: (dir, writes) => ipcRenderer.invoke('apply-mission', dir, writes),
  clipWatch: (on) => ipcRenderer.invoke('clip-watch', on),
  onClip: (cb) => { ipcRenderer.removeAllListeners('clip'); ipcRenderer.on('clip', (e, t) => cb(t)); },
  srvGet: () => ipcRenderer.invoke('srv-get'),
  srvSet: (c) => ipcRenderer.invoke('srv-set', c),
  srvTest: () => ipcRenderer.invoke('srv-test'),
  srvDiscover: () => ipcRenderer.invoke('srv-discover'),
  srvPull: () => ipcRenderer.invoke('srv-pull'),
  srvPush: (dir, rels, removes) => ipcRenderer.invoke('srv-push', dir, rels, removes),
  srvLogs: () => ipcRenderer.invoke('srv-logs'),
  srvLog: (name) => ipcRenderer.invoke('srv-log', name),
  pickLog: () => ipcRenderer.invoke('pick-log'),
  hasWebview: true
});
