const { contextBridge, ipcRenderer } = require("electron");

/**
 * @description A safer logging method for the preload script.
 * @param {...any} args - The arguments to log.
 */

/**
 * @description The allowed channels for IPC communication.
 * @type {{send: string[], receive: string[], invoke: string[]}}
 */
const validChannels = {
    send: [
        "show-orb",
        "hide-orb",
        "update-setting",
        "notify-auth-success",
        "notify-logout",
    ],

    receive: [
        "error",
        "start-proactive-session",
        "show-text-overlay",
        "hide-text-overlay",
        "auth-success",
        "auth-logout",
    ],

    invoke: [
        "get-all-settings",
        "get-setting",
        "error",
        "get-key",
        "get-asset",
        "call-mcp-service",
        "auth:register",
        "auth:login",
        "auth:get-current-user",
        "auth:refresh-token",
        "auth:check-token-refresh",
        "auth:get-token",
        "auth:clear-token",
        "auth:is-authenticated",
        "screen-capturer:get-sources",
        "screen-capturer:get-primary-source",
        "screen-capturer:start-capture",
        "screen-capturer:stop-capture",
        "screen-capturer:get-status",
        "screen-capturer:get-media-constraints",
        "reminder:save",
        "reminder:list",
        "reminder:update",
        "reminder:delete",
        "workspace:handle-request",
        "memory:handle-request",
        "browser-automation:handle-request",
        "hide-text-overlay",
        "show-text-overlay",
        "automation-replace-text",
    ],
};

// Standard API exposure
contextBridge.exposeInMainWorld("electron", {
    /**
     * @description Send a message to the main process.
     * @param {string} channel - The channel to send the message on.
     * @param {...any} args - The arguments to send with the message.
     */
    send: (channel, ...args) => {
        if (validChannels.send.includes(channel)) {
            ipcRenderer.send(channel, ...args);
        } else {
            console.error(`Invalid send channel: ${channel}`, "preload");
        }
    },

    /**
     * @description Receive a message from the main process.
     * @param {string} channel - The channel to listen on.
     * @param {Function} func - The function to call when a message is received.
     */
    receive: (channel, func) => {
        if (validChannels.receive.includes(channel)) {
            const listener = (event, ...args) => func(...args);
            ipcRenderer.on(channel, listener);
            return () => ipcRenderer.removeListener(channel, listener);
        }
    },

    /**
     * @description Invoke a method in the main process.
     * @param {string} name - The name of the method to invoke.
     * @param {...any} args - The arguments to pass to the method.
     * @returns {Promise<any>} A promise that resolves with the result of the method.
     */
    invoke: (name, ...args) => {
        if (validChannels.invoke.includes(name)) {
            return ipcRenderer.invoke(name, ...args);
        }
        reportError(`Invalid invoke method: ${name}`, "preload");
    },

    /**
     * @description Reports an error to the main process.
     * @param {string} error - The error message.
     * @param {string} source - The source of the error.
     */
    reportError: (error, source) => {
        const errorMessage =
            error instanceof Error ? error.message : String(error);
        return ipcRenderer.invoke("error", errorMessage, source);
    },

    /**
     * @description Get an asset from the main process.
     * @param {string} type - The type of asset to get.
     * @param {...any} args - The arguments to pass to the asset getter.
     * @returns {Promise<any>} A promise that resolves with the asset.
     */
    getAsset: (type, ...args) => {
        return ipcRenderer.invoke("get-asset", type, ...args);
    },

    /**
     * @description Get a credential/key from the main process.
     * @param {string} keyName - The name of the key to retrieve.
     * @returns {Promise<string|null>} A promise that resolves with the key.
     */
    getKey: (keyName) => {
        return ipcRenderer.invoke("get-key", keyName);
    },

    /**
     * @description Call a named MCP service via the main process MCP manager.
     * @param {{mcp_name: string, data: any}} payload
     * @returns {Promise<any>} The result from the MCP service (wrapped by EventsService)
     */
    callMCPService: (payload) => {
        return ipcRenderer.invoke("call-mcp-service", payload);
    },

    /**
     * @description Get all settings from the main process.
     * @returns {Promise<any>} A promise that resolves with the settings.
     */
    getAllSettings: () => {
        return ipcRenderer.invoke("get-all-settings");
    },

    /**
     * @description Get a setting from the main process.
     * @param {string} key - The key of the setting to get.
     * @returns {Promise<any>} A promise that resolves with the setting.
     */
    getSetting: (key) => {
        return ipcRenderer.invoke("get-setting", key);
    },

    /**
     * @description Update a setting in the main process.
     * @param {string} key - The key of the setting to update.
     * @param {any} value - The value to update the setting to.
     */
    updateSetting: (key, value) => {
        return ipcRenderer.send("update-setting", key, value);
    },

    /**
     * @description Remove all listeners for a specific channel.
     * @param {string} channel - The channel to remove listeners from.
     */
    removeListener: (channel) => {
        ipcRenderer.removeAllListeners(channel);
    },

    // Screen sharing methods
    /**
     * @description Get available screen sources for capture
     * @returns {Promise<Array>} Array of screen sources
     */
    getScreenSources: () => ipcRenderer.invoke("screen-capturer:get-sources"),

    /**
     * @description Get the primary screen source
     * @returns {Promise<Object>} Primary screen source
     */
    getPrimaryScreenSource: () => {
        return ipcRenderer.invoke("screen-capturer:get-primary-source");
    },

    // Reminder methods
    /**
     * @description Save a new reminder
     * @param {Object} reminderData - The reminder data to save
     * @returns {Promise<Object>} Result with status and reminder
     */
    saveReminder: (reminderData) => {
        return ipcRenderer.invoke("reminder:save", reminderData);
    },

    /**
     * @description Get all reminders
     * @returns {Promise<Array>} Array of all reminders
     */
    getAllReminders: () => {
        return ipcRenderer.invoke("reminder:list");
    },

    /**
     * @description Update an existing reminder
     * @param {string} id - Reminder ID
     * @param {Object} updates - Updates to apply
     * @returns {Promise<Object>} Result with status and updated reminder
     */
    updateReminder: (id, updates) => {
        return ipcRenderer.invoke("reminder:update", id, updates);
    },

    /**
     * @description Delete a reminder
     * @param {string} id - Reminder ID
     * @returns {Promise<Object>} Result with status
     */
    deleteReminder: (id) => {
        return ipcRenderer.invoke("reminder:delete", id);
    },

    // Authentication methods
    /**
     * @description Register a new user account
     * @param {Object} userData - Registration information
     * @param {string} userData.username - Username for the account
     * @param {string} userData.password - Password for the account
     * @param {string} [userData.email] - Optional email address
     * @param {string} [userData.tier] - Account tier (free, premium, enterprise)
     * @returns {Promise<Object>} Authentication response with token
     */
    authRegister: (userData) => {
        return ipcRenderer.invoke("auth:register", userData);
    },

    /**
     * @description Login with existing credentials
     * @param {Object} credentials - Username and password
     * @param {string} credentials.username - Username for login
     * @param {string} credentials.password - Password for login
     * @returns {Promise<Object>} Authentication response with token
     */
    authLogin: (credentials) => {
        return ipcRenderer.invoke("auth:login", credentials);
    },

    /**
     * @description Get current authenticated user information
     * @param {string} token - JWT token for authentication
     * @returns {Promise<Object>} User data from server
     */
    authGetCurrentUser: (token) => {
        return ipcRenderer.invoke("auth:get-current-user", token);
    },

    /**
     * @description Refresh the current JWT token
     * @param {string} token - Current JWT token
     * @returns {Promise<Object>} New authentication response with refreshed token
     */
    authRefreshToken: (token) => {
        return ipcRenderer.invoke("auth:refresh-token", token);
    },

    /**
     * @description Check if token needs refreshing
     * @param {string} token - Current JWT token
     * @returns {Promise<boolean>} True if token should be refreshed
     */
    authCheckTokenRefresh: (token) => {
        return ipcRenderer.invoke("auth:check-token-refresh", token);
    },

    /**
     * @description Get the current authentication token from main process
     * @returns {Promise<string|null>} Current JWT token or null if not authenticated
     */
    authGetToken: () => {
        return ipcRenderer.invoke("auth:get-token");
    },

    /**
     * @description Clear the authentication token in main process
     * @returns {Promise<void>}
     */
    authClearToken: () => {
        return ipcRenderer.invoke("auth:clear-token");
    },

    /**
     * @description Check if user is currently authenticated in main process
     * @returns {Promise<boolean>} True if authenticated with valid token
     */
    authIsAuthenticated: () => {
        return ipcRenderer.invoke("auth:is-authenticated");
    },

    /**
     * @description Notify that authentication was successful (triggers orb reconnection)
     */
    notifyAuthSuccess: () => {
        return ipcRenderer.send("notify-auth-success");
    },

    /**
     * @description Notify that user logged out (triggers orb disconnection)
     */
    notifyLogout: () => {
        return ipcRenderer.send("notify-logout");
    },

    /**
     * @description Fetch weather data for a specific city
     * @param {string} city - City name to fetch weather for
     * @returns {Promise<Object>} Weather data
     */
    fetchWeather: (city) => {
        return ipcRenderer.invoke("weather:fetch", city);
    },

    // Workspace methods
    /**
     * @description Handle workspace requests from agent tools
     * @param {Object} data - Workspace request data
     * @returns {Promise<Object>} Result with status and data
     */
    handleWorkspaceRequest: (data) => {
        return ipcRenderer.invoke("workspace:handle-request", data);
    },

    // Memory methods
    /**
     * @description Handle memory requests from agent tools
     * @param {Object} data - Memory request data
     * @returns {Promise<Object>} Result with status and data
     */
    handleMemoryRequest: (data) => {
        return ipcRenderer.invoke("memory:handle-request", data);
    },

    /**
     * @description Handle browser automation requests from agent tools
     * @param {Object} data - Browser automation request data
     * @returns {Promise<Object>} Result with status and data
     */
    handleBrowserAutomationRequest: (data) => {
        return ipcRenderer.invoke("browser-automation:handle-request", data);
    },

    // Text overlay methods
    /**
     * @description Show the text overlay with selected text
     * @param {Object} data - Overlay data
     * @param {string} data.text - The selected text
     * @param {Object} data.position - Position coordinates
     * @returns {Promise<void>}
     */
    showTextOverlay: (data) => {
        return ipcRenderer.invoke("show-text-overlay", data);
    },

    /**
     * @description Hide the text overlay
     * @returns {Promise<void>}
     */
    hideTextOverlay: () => {
        return ipcRenderer.invoke("hide-text-overlay");
    },

    /**
     * @description Listen for show text overlay events
     * @param {Function} callback - Callback function to handle the event
     * @returns {Function} Cleanup function to remove the listener
     */
    onShowTextOverlay: (callback) => {
        const listener = (event, data) => callback(data);
        ipcRenderer.on("show-text-overlay", listener);
        return () => ipcRenderer.removeListener("show-text-overlay", listener);
    },

    /**
     * @description Listen for hide text overlay events
     * @param {Function} callback - Callback function to handle the event
     * @returns {Function} Cleanup function to remove the listener
     */
    onHideTextOverlay: (callback) => {
        const listener = () => callback();
        ipcRenderer.on("hide-text-overlay", listener);
        return () => ipcRenderer.removeListener("hide-text-overlay", listener);
    },

    // Automation methods
    /**
     * @description Replace selected text with new text using automation
     * @param {string} newText - The new text to replace the selected text with
     * @returns {Promise<Object>} Result object with success status
     */
    automationReplaceText: (newText) => {
        return ipcRenderer.invoke("automation-replace-text", newText);
    },
});

function reportError(error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return ipcRenderer.invoke("error", errorMessage, "preload");
}
