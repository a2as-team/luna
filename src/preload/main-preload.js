const { contextBridge, ipcRenderer } = require("electron");

/**
 * @description Main window electron API - Full application interface
 * Handles authentication, settings, reminders, memory, workspaces, weather
 */
const electronAPI = {
    // === MEMORY/REMINDER/WORKSPACE (send operations) ===
    saveMemory: (data) => ipcRenderer.send("save-memory", data),
    updateMemory: (data) => ipcRenderer.send("update-memory", data),
    deleteMemory: (id) => ipcRenderer.send("delete-memory", id),
    clearAllMemories: () => ipcRenderer.send("clear-all-memories"),
    saveReminder: (data) => ipcRenderer.send("save-reminder", data),
    updateReminder: (data) => ipcRenderer.send("update-reminder", data),
    deleteReminder: (id) => ipcRenderer.send("delete-reminder", id),
    saveWorkspace: (data) => ipcRenderer.send("save-workspace", data),
    updateWorkspace: (data) => ipcRenderer.send("update-workspace", data),
    deleteWorkspace: (id) => ipcRenderer.send("delete-workspace", id),
    launchWorkspace: (id) => ipcRenderer.send("launch-workspace", id),

    // === MEMORY/REMINDER/WORKSPACE (list operations - invoke) ===
    listMemories: (query) => ipcRenderer.invoke("get-memories", query),
    listReminders: () => ipcRenderer.invoke("get-reminders"),
    listWorkspaces: (query) => ipcRenderer.invoke("get-workspaces", query),

    // === AUTHENTICATION ===
    getAuthStatus: () => ipcRenderer.invoke("get-auth-status"),
    login: (credentials) => ipcRenderer.invoke("login", credentials),
    register: (userData) => ipcRenderer.invoke("register", userData),
    logout: () => ipcRenderer.invoke("logout"),
    getUserInfo: () => ipcRenderer.invoke("get-user-info"),

    // === SETTINGS ===
    getSetting: (key) => ipcRenderer.invoke("get-settings", key),
    getAllSettings: () => ipcRenderer.invoke("get-all-settings"),
    updateSetting: (key, value) =>
        ipcRenderer.send("update-setting", { key, value }),

    // === WEATHER ===
    getWeather: (city) => ipcRenderer.invoke("get-weather", city),

    // === EVENT LISTENERS ===
    onServerInitializationChanged: (callback) =>
        ipcRenderer.on("server-initialization-changed", (event, data) =>
            callback(data)
        ),
    onConnectionStateChanged: (callback) =>
        ipcRenderer.on("connection-state-changed", (event, data) =>
            callback(data)
        ),
    onAuthenticationChanged: (callback) =>
        ipcRenderer.on("authentication-changed", (event, data) =>
            callback(data)
        ),
    removeServerInitializationChangedListener: (callback) =>
        ipcRenderer.removeListener("server-initialization-changed", callback),
    removeConnectionStateChangedListener: (callback) =>
        ipcRenderer.removeListener("connection-state-changed", callback),
    removeAuthenticationChangedListener: (callback) =>
        ipcRenderer.removeListener("authentication-changed", callback),
};

/**
 * @description Expose the API to the renderer process
 */
contextBridge.exposeInMainWorld("electron", electronAPI);
