const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("teachItDesktop", {
  startRecording(mimeType) {
    return ipcRenderer.invoke("teachit:recording-start", mimeType);
  },
  writeRecordingChunk(data) {
    return ipcRenderer.invoke("teachit:recording-chunk", data);
  },
  finishRecording() {
    return ipcRenderer.invoke("teachit:recording-finish");
  },
  cancelRecording() {
    return ipcRenderer.invoke("teachit:recording-cancel");
  },
  getCurrentWorkspace() {
    return ipcRenderer.invoke("teachit:workspace-current");
  },
  selectWorkspaceFolder() {
    return ipcRenderer.invoke("teachit:workspace-select");
  },
  closeWorkspaceFolder() {
    return ipcRenderer.invoke("teachit:workspace-close");
  },
  readWorkspaceFile(relativePath) {
    return ipcRenderer.invoke("teachit:workspace-read", relativePath);
  },
  readWorkspaceDocument(relativePath) {
    return ipcRenderer.invoke("teachit:workspace-read-document", relativePath);
  },
  writeWorkspaceFile(relativePath, contents) {
    return ipcRenderer.invoke("teachit:workspace-write", relativePath, contents);
  },
  runWorkspaceFile(relativePath) {
    return ipcRenderer.invoke("teachit:workspace-run", relativePath);
  },
  createWorkspaceFile(name) {
    return ipcRenderer.invoke("teachit:workspace-create", name);
  },
});
