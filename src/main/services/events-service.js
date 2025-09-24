const { EventEmitter } = require("events");
const { ipcMain, app } = require("electron");
const { getMainWindow, getOrbWindow } = require("../windows");
const {
    logger,
    getScreenSources,
    getPrimaryScreenSource,
} = require("../utils");
const { getSettingsService } = require("./user/settings-service");
const { getReminderService } = require("./user/reminder-service");
const { getAutomationService } = require("./overlay/automation-service");
const { getWorkspaceService } = require("./user/workspace-service");
const { getMemoryService } = require("./user/memory-service");
const {
    getCredentialsService,
} = require("../services/user/credentials-service");
const { getAuthService } = require("./user/auth-service");
const { getWeatherService } = require("./user/weather-service");
const { getMCPManagerService } = require("./agent/mcp-manager-service");
const {
    getBrowserAutomationManagerService,
} = require("./agent/browser-automation-manager-service");

let eventsService = null;

/**
 * @class EventsService
 * @description Centralized Events Service
 * Handles all event communication between main process components
 * and between main process and renderer process
 * @extends EventEmitter
 */
class EventsService extends EventEmitter {
    /**
     * @description Creates an instance of EventsService.
     */
    constructor() {
        super();

        this.debugMode = !app.isPackaged;
    }

    /**
     * @description Initialize the events service.
     */
    async initialize() {
        await this._setupIpcHandlers();
    }

    /**
     * @description Centralized error logging function
     * @param {Error|string} error - The error to log
     * @param {string} source - The source of the error
     */
    logError(error, source = "unknown") {
        let errorMessage;

        if (error instanceof Error) {
            errorMessage = error.message;
        } else if (typeof error === "string") {
            errorMessage = error;
        } else if (error && typeof error === "object") {
            // Handle objects that might not be Error instances but have useful info
            errorMessage =
                error.message || error.toString() || JSON.stringify(error);
        } else {
            errorMessage = String(error);
        }

        logger.error(`${source}`, `${errorMessage}`);
    }

    /**
     * @description Set up IPC handlers for renderer communication
     * @private
     */
    async _setupIpcHandlers() {
        const settingsService = getSettingsService();
        const reminderService = await getReminderService();
        const automationService = getAutomationService();
        const workspaceService = await getWorkspaceService();
        const credentialsService = getCredentialsService();
        const authService = await getAuthService(); // Now async
        const weatherService = getWeatherService();
        const mcpManager = await getMCPManagerService();
        const browserAutomationManager =
            await getBrowserAutomationManagerService();

        const invokeHandlers = {
            error: this.logError,
            "screen-capturer:get-sources": getScreenSources,
            "screen-capturer:get-primary-source": getPrimaryScreenSource,
            "call-mcp-service": async ({ mcp_name, data }) => {
                return await mcpManager.callMCPService(mcp_name, data);
            },
            "get-all-settings": () => {
                return settingsService.getConfig();
            },
            "get-setting": (keyName) => {
                return settingsService.getConfig(keyName);
            },
            "get-key": (keyName) => {
                return credentialsService.getCredentials(`${keyName}-key`);
            },
            "auth:register": async (userData) => {
                return await authService.register(userData);
            },
            "auth:login": async (credentials) => {
                return await authService.login(credentials);
            },
            "auth:get-current-user": async (token) => {
                return await authService.getCurrentUser(token);
            },
            "auth:refresh-token": async (token) => {
                return await authService.refreshToken(token);
            },
            "auth:check-token-refresh": async (token) => {
                return await authService.checkTokenRefresh(token);
            },
            "auth:get-token": () => {
                return authService.getToken();
            },
            "auth:clear-token": async () => {
                return await authService.clearToken();
            },
            "auth:is-authenticated": () => {
                return authService.isAuthenticated();
            },
            "weather:fetch": async (city) => {
                return await weatherService.getWeatherData(city);
            },
            "reminder:save": async (reminderData) => {
                return await reminderService.saveReminder(reminderData);
            },
            "reminder:list": async () => {
                return reminderService.getAllReminders();
            },
            "reminder:update": async (id, updates) => {
                return await reminderService.updateReminder(id, updates);
            },
            "reminder:delete": async (id) => {
                return await reminderService.deleteReminder(id);
            },
            "automation-replace-text": async (newText) => {
                return await automationService.replaceSelectedText(newText);
            },
            "workspace:handle-request": async (data) => {
                const { action, ...requestData } = data;

                switch (action) {
                    case "create":
                        return workspaceService.createWorkspace(requestData);

                    case "launch":
                        return await workspaceService.launchWorkspace(
                            requestData.name || requestData.id
                        );

                    case "list": {
                        const workspaces = workspaceService.getAllWorkspaces();
                        return {
                            status: "success",
                            data: { workspaces, total: workspaces.length },
                        };
                    }

                    case "search": {
                        const searchResults = workspaceService.searchWorkspaces(
                            requestData.query
                        );
                        return {
                            status: "success",
                            data: {
                                workspaces: searchResults,
                                total: searchResults.length,
                            },
                        };
                    }

                    case "delete":
                        return workspaceService.deleteWorkspace(
                            requestData.name || requestData.id
                        );

                    case "clear_all":
                        return workspaceService.clearAllWorkspaces();

                    case "stats": {
                        const stats = workspaceService.getStats();
                        return { status: "success", data: stats };
                    }

                    default:
                        return {
                            status: "error",
                            message: `Unknown action: ${action}`,
                        };
                }
            },
            "memory:handle-request": async (data) => {
                const memoryService = await getMemoryService();
                const { action, ...requestData } = data;

                switch (action) {
                    case "save":
                        return await memoryService.saveMemory(requestData);

                    case "list": {
                        const memories = memoryService.getAllMemories(
                            requestData.minConfidence || 0.1
                        );
                        return {
                            status: "success",
                            data: { memories, total: memories.length },
                        };
                    }

                    case "search": {
                        const searchResults = memoryService.searchMemories(
                            requestData.query,
                            requestData.minConfidence || 0.3
                        );
                        return {
                            status: "success",
                            data: {
                                memories: searchResults,
                                total: searchResults.length,
                            },
                        };
                    }

                    case "update":
                        return await memoryService.updateMemory(
                            requestData.id,
                            requestData.updates
                        );

                    case "reinforce":
                        return await memoryService.reinforceMemory(
                            requestData.id,
                            requestData.factor
                        );

                    case "weaken":
                        return await memoryService.weakenMemory(
                            requestData.id,
                            requestData.factor,
                            requestData.autoCleanupThreshold
                        );

                    case "delete":
                        return memoryService.deleteMemory(requestData.id);

                    case "clear_all":
                        return memoryService.clearAllMemories();

                    case "stats": {
                        const stats = memoryService.getStats();
                        return { status: "success", data: stats };
                    }

                    case "log_tool_execution":
                        return await memoryService.logToolExecution(
                            requestData
                        );

                    default:
                        return {
                            status: "error",
                            message: `Unknown action: ${action}`,
                        };
                }
            },
            "browser-automation:handle-request": async (data) => {
                return await browserAutomationManager.handleRequest(data);
            },
        };

        for (const [name, handler] of Object.entries(invokeHandlers)) {
            ipcMain.handle(name, async (event, ...args) => {
                try {
                    return await handler(...args);
                } catch (error) {
                    this.logError(
                        error.message || error.toString(),
                        `IPC:${name}`
                    );
                    throw error;
                }
            });
        }

        const commandHandlers = {
            "show-orb": this.showOrbWindow,
            "hide-orb": this.hideOrbWindow,
            "update-setting": (key, value) => {
                const settingsService = getSettingsService();
                settingsService.setConfig(key, value);
            },
            "notify-auth-success": this.handleAuthSuccess.bind(this),
            "notify-logout": this.handleLogout.bind(this),
        };

        for (const [name, handler] of Object.entries(commandHandlers)) {
            ipcMain.on(name, (event, ...args) => handler(...args));
        }
    }

    /**
     * @description Emit an event with logging
     * @param {string} eventName - Name of the event
     * @param {any} payload - Event payload
     * @returns {boolean} Whether the event had listeners
     */
    emit(eventName, payload) {
        return super.emit(eventName, payload);
    }

    /**
     * @description Send an event to the renderer process
     * @param {string} windowName - Window name ('main' or 'orb')
     * @param {string} channel - Channel name
     * @param {any} data - Event data
     */
    sendToRenderer(windowName, channel, data) {
        const window = windowName === "main" ? getMainWindow() : getOrbWindow();

        if (!window || window.isDestroyed()) {
            throw new Error(`Window ${windowName} not found`);
        }

        window.webContents.send(channel, data);
    }

    /**
     * @description Show the orb window.
     */
    showOrbWindow() {
        const orbWindow = getOrbWindow();
        if (orbWindow && !orbWindow.isVisible()) {
            orbWindow.show();
        }
    }

    /**
     * @description Hide the orb window.
     */
    hideOrbWindow() {
        const orbWindow = getOrbWindow();
        if (orbWindow && orbWindow.isVisible()) {
            orbWindow.hide();
        }
    }

    /**
     * @description Handle authentication success by notifying the orb window to retry server connection
     */
    handleAuthSuccess() {
        try {
            console.log(
                "[EVENTS] Authentication success, notifying orb window to retry connection"
            );
            this.sendToRenderer("orb", "auth-success", {});
        } catch (error) {
            console.error("[EVENTS] Failed to handle auth success:", error);
        }
    }

    /**
     * @description Handle logout by notifying the orb window to disconnect from server
     */
    handleLogout() {
        try {
            console.log(
                "[EVENTS] Logout detected, notifying orb window to disconnect"
            );
            this.sendToRenderer("orb", "auth-logout", {});
        } catch (error) {
            console.error("[EVENTS] Failed to handle logout:", error);
        }
    }

    /**
     * @description Trigger a proactive reminder by sending reminder data to renderer
     * Session management and orb visibility are handled by the renderer where the WebSocket connection exists
     * @param {Object} reminder - The reminder object to trigger
     * @returns {Promise<void>}
     */
    async triggerProactiveReminder(reminder) {
        try {
            console.log(
                `[EVENTS] Triggering proactive reminder: ${reminder.title}`
            );

            // Create initial message for the reminder
            const initialMessage = `It's time to deliver a reminder the user asked you to give them. Here's what they wanted to be reminded about:

"${reminder.title}" - ${reminder.description}
(They set this reminder for ${reminder.trigger_time})

Your task: Act like a helpful friend or family member giving them a gentle, natural reminder. Focus on understanding what they need to do and remind them in a warm, conversational way.

DO:
- Speak naturally as if you're checking in with a friend
- Use casual, friendly language
- Focus on the action they need to take
- Be encouraging and supportive
- Make it feel like you care about helping them

DON'T:
- Read off the title and description literally
- Sound robotic or systematic
- Say "your reminder is..." or "you have a reminder about..."
- Use formal language
- Call any reminder functions

EXAMPLES of natural reminders:
- If reminder is "call mom": "Hey! Just wanted to check in - have you had a chance to call your mom yet?"
- If reminder is "take medication": "Hi there! Time for your medication - don't forget to take it with some water."
- If reminder is "grocery shopping": "Hey! Just a friendly nudge - did you want to head out and grab those groceries today?"
- If reminder is "meeting prep": "Hope your day's going well! Just wanted to remind you about prepping for that meeting."

Remember: You're being a thoughtful friend who cares about helping them stay on top of things. Be warm, natural, and genuinely helpful.`;

            // Send reminder data to renderer - let renderer handle session management and orb visibility
            this.sendToRenderer("orb", "start-proactive-session", {
                type: "reminder",
                reminder: reminder,
                initialMessage: initialMessage,
            });

            console.log(
                `[EVENTS] Sent proactive reminder data to orb renderer`
            );
        } catch (error) {
            this.logError(error, "EventsService:triggerProactiveReminder");
        }
    }
}

/**
 * @description Create and export singleton instance
 * @returns {Promise<EventsService>} The events service instance
 */
async function getEventsService() {
    if (!eventsService) {
        eventsService = new EventsService();
        await eventsService.initialize();
    }
    return eventsService;
}

module.exports = {
    getEventsService,
};
