const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("cabinet", {
  getVault: () => ipcRenderer.invoke("vault:get"),
  chooseVault: () => ipcRenderer.invoke("vault:choose"),
  listVault: () => ipcRenderer.invoke("vault:list"),
  newDocument: () => ipcRenderer.invoke("doc:new"),
  openPath: (filePath, password) => ipcRenderer.invoke("doc:open", { filePath, password }),
  pickOpen: () => ipcRenderer.invoke("doc:pick-open"),
  save: (payload) => ipcRenderer.invoke("doc:save", payload),
  exportPdf: (payload) => ipcRenderer.invoke("doc:export-pdf", payload),
  reveal: (filePath) => ipcRenderer.invoke("vault:reveal", filePath),
});
