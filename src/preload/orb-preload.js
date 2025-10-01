const { contextBridge, ipcRenderer } = require("electron");

/**
 * @description Orb window electron API - Minimal interface for floating orb
 * Handles audio/video streaming to server and basic session management
 * Volume/mute controls are local (AudioWorkletNode), not IPC
 */
const electronAPI = {
    // === AUDIO/VIDEO STREAMING ===
    sendAudio: (data) => ipcRenderer.send("audio", data),
    sendVideo: (data) => ipcRenderer.send("video", data),

    // === SCREEN CAPTURE ===
    getScreenSources: () => ipcRenderer.invoke("screen-capturer:get-sources"),

    getServerInitializationState: () =>
        ipcRenderer.invoke("get-server-initialization"),

    // === SESSION MANAGEMENT ===
    endSession: () => ipcRenderer.send("endVoiceSession"),

    // === EVENT LISTENERS ===
    onServerInitializationChanged: (callback) =>
        ipcRenderer.on("server-initialization-changed", (event, data) =>
            callback(data)
        ),
    onStopAudioPlayback: (callback) =>
        ipcRenderer.on("stop-audio-playback", () => callback()),
    onServerAudio: (callback) =>
        ipcRenderer.on("server-audio", (event, data) => callback(data)),
    onUnmute: (callback) =>
        ipcRenderer.on("unmute", () => callback()),
    removeServerInitializationChangedListener: (callback) =>
        ipcRenderer.removeListener("server-initialization-changed", callback),
    removeStopAudioPlaybackListener: (callback) =>
        ipcRenderer.removeListener("stop-audio-playback", callback),
    removeServerAudioListener: (callback) =>
        ipcRenderer.removeListener("server-audio", callback),
};

/**
 * @description Expose the API to the renderer process
 */
contextBridge.exposeInMainWorld("electron", electronAPI);
