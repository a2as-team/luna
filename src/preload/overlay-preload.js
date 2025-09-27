const { contextBridge, ipcRenderer } = require("electron");

/**
 * @description Overlay window electron API - Minimal interface for text processing
 * Handles text session communication with server for selected text processing
 */
const electronAPI = {
    // === TEXT SESSION COMMUNICATION ===
    startTextSession: (sessionData) =>
        ipcRenderer.send("startTextSession", sessionData),
    sendText: (text) => ipcRenderer.send("text", text),
    endTextSession: () => ipcRenderer.send("endTextSession"),
    replaceText: (text) => ipcRenderer.send("replaceText", text),

    // === EVENT LISTENERS ===
    onServerText: (callback) =>
        ipcRenderer.on("server-text", (event, data) => callback(data)),
    removeServerTextListener: (callback) =>
        ipcRenderer.removeListener("server-text", callback),

    // === OVERLAY-SPECIFIC EVENT LISTENERS ===
    onShowTextOverlay: (callback) =>
        ipcRenderer.on("show-text-overlay", (event, data) => callback(data)),
    onHideTextOverlay: (callback) =>
        ipcRenderer.on("hide-text-overlay", (event, data) => callback(data)),
    onCleanupTextOverlay: (callback) =>
        ipcRenderer.on("cleanup-text-overlay", (event, data) => callback(data)),
};

/**
 * @description Expose the API to the renderer process
 */
contextBridge.exposeInMainWorld("electron", electronAPI);
