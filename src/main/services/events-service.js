const { EventEmitter } = require("events");
const { ipcMain, app } = require("electron");
const { getMainWindow, getOrbWindow, getOverlayWindow } = require("../windows");
const { createMainWindow } = require("../windows/main-window");
const { createOrbWindow } = require("../windows/orb-window");
const { createOverlayWindow } = require("../windows/overlay-window");
const { logger, getScreenSources } = require("../utils");
const {
    generateProactiveReminderMessage,
} = require("../utils/reminder-message-generator");
const { getSettingsService } = require("./user/settings-service");
const { getReminderService } = require("./user/reminder-service");
const { getWorkspaceService } = require("./user/workspace-service");
const { getMemoryService } = require("./user/memory-service");
const { getAuthService } = require("./user/auth-service");
const { getWeatherService } = require("./user/weather-service");
const { getConnectionService } = require("./agent/connection-service");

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
        await this._setupAuthServiceListeners();
        await this._createWindows();
    }

    /**
     * @description Create all application windows
     * @private
     */
    async _createWindows() {
        try {
            logger.info("EventsService", "Creating application windows...");

            // Create all windows in parallel for faster startup
            await Promise.all([
                createMainWindow(),
                createOrbWindow(),
                createOverlayWindow(),
            ]);

            logger.info(
                "EventsService",
                "All application windows created successfully"
            );
        } catch (error) {
            logger.error(
                "EventsService",
                `Failed to create windows: ${error.message}`
            );
            throw error;
        }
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
        const workspaceService = await getWorkspaceService();
        const authService = await getAuthService();
        const weatherService = getWeatherService();
        const connectionService = await getConnectionService();

        const invokeHandlers = {
            "screen-capturer:get-sources": getScreenSources,

            // Main window handlers
            "get-memories": async () => {
                const memoryService = await getMemoryService();
                const memoriesResult = memoryService.getAllMemories(0.0);
                const stats = memoryService.getStats();
                return { memories: memoriesResult.memories, stats };
            },
            "get-reminders": async () => {
                return reminderService.getAllReminders();
            },
            "get-workspaces": async (query = {}) => {
                if (query.searchQuery) {
                    const workspaces = workspaceService.searchWorkspaces(
                        query.searchQuery
                    );
                    return { workspaces, total: workspaces.length };
                } else {
                    const workspaces = workspaceService.getAllWorkspaces();
                    const stats = workspaceService.getStats();
                    return { workspaces, stats };
                }
            },
            "get-auth-status": async () => {
                try {
                    const isAuthenticated = authService.isAuthenticated();
                    return { isAuthenticated };
                } catch (error) {
                    logger.error(
                        "EventsService",
                        `Error getting auth status: ${error.message}`
                    );
                    return { isAuthenticated: false };
                }
            },
            "get-user-info": async () => {
                const token = authService.getToken();
                return await authService.getCurrentUser(token);
            },
            login: async (credentials) => {
                await authService.login(credentials);
                const token = authService.getToken();
                return await authService.getCurrentUser(token);
            },
            register: async (userData) => {
                await authService.register(userData);
                const token = authService.getToken();
                return await authService.getCurrentUser(token);
            },
            logout: async () => {
                await authService.clearToken();
                this.handleLogout();
                return { success: true };
            },
            "get-settings": async (key) => {
                return settingsService.getConfig(key);
            },
            "get-weather": async (city) => {
                return await weatherService.getWeatherData(city);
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

        // Set up connection service event listeners
        this._setupConnectionServiceListeners(connectionService);

        const commandHandlers = {
            // === NEW SIMPLIFIED SEND HANDLERS ===
            // Main window send handlers
            "save-memory": async (data) => {
                const memoryService = await getMemoryService();
                await memoryService.saveMemory(data);
            },
            "update-memory": async (data) => {
                const memoryService = await getMemoryService();
                await memoryService.updateMemory(data.id, data.updates);
            },
            "delete-memory": async (id) => {
                const memoryService = await getMemoryService();
                memoryService.deleteMemory(id);
            },
            "clear-all-memories": async () => {
                const memoryService = await getMemoryService();
                await memoryService.clearAllMemories();
            },
            "save-reminder": async (data) => {
                await reminderService.saveReminder(data);
            },
            "update-reminder": async (data) => {
                await reminderService.updateReminder(data.id, data.updates);
            },
            "delete-reminder": async (id) => {
                await reminderService.deleteReminder(id);
            },
            "save-workspace": async (data) => {
                workspaceService.createWorkspace(data);
            },
            "update-workspace": async (data) => {
                workspaceService.updateWorkspace(data.id, data.updates);
            },
            "delete-workspace": async (id) => {
                const workspaceService = await getWorkspaceService();
                workspaceService.deleteWorkspace(id);
            },
            "launch-workspace": async (id) => {
                const workspaceService = await getWorkspaceService();
                await workspaceService.launchWorkspace(id);
            },
            "update-setting": async (data) => {
                const settingsService = getSettingsService();
                await settingsService.setConfig(data.key, data.value);
            },

            // === TEXT SESSION MANAGEMENT ===
            startTextSession: async (sessionData) => {
                try {
                    // Fetch memories for session context
                    const memoryService = await getMemoryService();
                    const memories = await memoryService.getAllMemories();

                    // Add memories to session data
                    const sessionWithMemories = {
                        ...sessionData,
                        memories: memories || [],
                    };

                    logger.info(
                        "EventsService",
                        `Starting text session: ${sessionData.session_type}`
                    );

                    // Start session with connection service, passing the parsed object as initial_message_text
                    await connectionService.startSession(
                        "text",
                        "",
                        sessionWithMemories
                    );
                } catch (error) {
                    logger.error(
                        "EventsService",
                        `Failed to start text session: ${error.message}`
                    );
                }
            },

            // === TEXT REPLACEMENT AUTOMATION ===
            replaceText: async (text) => {
                try {
                    const {
                        getAutomationService,
                    } = require("./overlay/automation-service");
                    const automationService = getAutomationService();

                    logger.info(
                        "EventsService",
                        "Triggering text replacement automation"
                    );
                    const result =
                        await automationService.replaceSelectedText(text);

                    if (!result.success) {
                        logger.error(
                            "EventsService",
                            `Text replacement failed: ${result.error}`
                        );
                    }
                } catch (error) {
                    logger.error(
                        "EventsService",
                        `Failed to replace text: ${error.message}`
                    );
                }
            },

            // === TEXT SESSION END ===
            endTextSession: async () => {
                try {
                    logger.info("EventsService", "Ending text session");
                    await connectionService.endSession("text");
                } catch (error) {
                    logger.error(
                        "EventsService",
                        `Failed to end text session: ${error.message}`
                    );
                }
            },

            // Orb window send handlers
            audio: (data) => {
                try {
                    connectionService.sendToSession("audio", data);
                } catch (error) {
                    logger.error(
                        "EventsService",
                        `Error sending audio: ${error.message}`
                    );
                }
            },
            video: (data) => {
                try {
                    connectionService.sendToSession("video", data);
                } catch (error) {
                    logger.error(
                        "EventsService",
                        `Error sending video: ${error.message}`
                    );
                }
            },
            endVoiceSession: async () => {
                try {
                    await connectionService.endSession("all");
                } catch (error) {
                    logger.error(
                        "EventsService",
                        `Error ending session: ${error.message}`
                    );
                }
            },
            // Overlay window send handlers
            text: (text) => {
                try {
                    connectionService.sendToSession("text", { text });
                } catch (error) {
                    logger.error(
                        "EventsService",
                        `Error sending text: ${error.message}`
                    );
                }
            },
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
     * @param {string} windowName - Window name ('main', 'orb', or 'overlay')
     * @param {string} channel - Channel name
     * @param {any} data - Event data
     */
    async sendToRenderer(windowName, channel, data) {
        let window;
        switch (windowName) {
            case "main":
                window = getMainWindow();
                break;
            case "orb":
                window = getOrbWindow();
                break;
            case "overlay":
                window = getOverlayWindow();
                break;
            default:
                logger.warn(
                    "EventsService",
                    `Unknown window name: ${windowName}`
                );
                return;
        }

        if (!window || window.isDestroyed()) {
            logger.warn(
                "EventsService",
                `Window ${windowName} is not available for messaging`
            );
            return;
        }

        try {
            window.webContents.send(channel, data);
            logger.debug(
                "EventsService",
                `Successfully sent message to ${windowName} window on channel ${channel}`
            );
        } catch (error) {
            logger.error(
                "EventsService",
                `Failed to send message to ${windowName} window: ${error.message}`
            );
        }
    }

    /**
     * @description Handle logout by notifying renderers and disconnecting from server
     */
    async handleLogout() {
        try {
            logger.info(
                "[EVENTS] Logout detected, notifying renderers and disconnecting"
            );

            // Emit authentication state change to all renderers
            await this.sendToRenderer("main", "authentication-changed", {
                isAuthenticated: false,
                user: null,
            });
            await this.sendToRenderer("orb", "authentication-changed", {
                isAuthenticated: false,
                user: null,
            });
            await this.sendToRenderer("overlay", "authentication-changed", {
                isAuthenticated: false,
                user: null,
            });

            const connectionService = await getConnectionService();
            connectionService.handleLogout();
        } catch (error) {
            this.logError(error, "[EVENTS] Failed to handle logout");
        }
    }

    /**
     * @description Trigger a proactive reminder by sending reminder data to renderer
     * Session management and orb visibility are handled by the renderer where the WebSocket connection exists
     * @param {Object|Array} reminderData - The reminder object to trigger, or array of reminders for grouped reminders
     * @returns {Promise<void>}
     */
    async triggerProactiveReminder(reminderData) {
        try {
            // Generate the proactive reminder message (supports both single and grouped reminders)
            const initialMessage =
                generateProactiveReminderMessage(reminderData);

            const connectionService = await getConnectionService();
            connectionService.startSession("voice", initialMessage);
        } catch (error) {
            this.logError(error, "EventsService:triggerProactiveReminder");
        }
    }

    /**
     * @description Set up connection service event listeners
     * @param {ConnectionService} connectionService - The connection service instance
     * @private
     */
    _setupConnectionServiceListeners(connectionService) {
        connectionService.on("connection-change", async (connected) => {
            await this.sendToRenderer("main", "connection-state-changed", {
                connected,
            });
            await this.sendToRenderer("orb", "connection-state-changed", {
                connected,
            });
            await this.sendToRenderer("overlay", "connection-state-changed", {
                connected,
            });
        });

        connectionService.on("initialized", async () => {
            await this.sendToRenderer("main", "server-initialization-changed", {
                initialized: true,
            });
            await this.sendToRenderer("orb", "server-initialization-changed", {
                initialized: true,
            });
        });

        connectionService.on("stop-audio-playback", async (message) => {
            await this.sendToRenderer("orb", "stop-audio-playback", message);
        });

        connectionService.on("voice-session-started", () => {
            this.showOrbWindow();
        });

        connectionService.on("voice-session-ended", () => {
            this.hideOrbWindow();
        });

        connectionService.on("audio", async (data) => {
            await this.sendToRenderer("orb", "server-audio", data);
        });

        // === NEW TEXT SESSION HANDLERS ===
        connectionService.on("text-content", async (data) => {
            // Stream content to overlay for explain and chat sessions
            await this.sendToRenderer("overlay", "server-text", {
                data: data.content,
                session: "text",
                sessionType: data.sessionType,
            });
        });

        connectionService.on("text-rewrite-complete", async (data) => {
            try {
                logger.info(
                    "EventsService",
                    "Processing rewrite completion with automation"
                );

                // Use automation service to replace selected text
                const {
                    getAutomationService,
                } = require("./overlay/automation-service");
                const automationService = getAutomationService();

                const result = await automationService.replaceSelectedText(
                    data.content
                );

                if (result.success) {
                    logger.info(
                        "EventsService",
                        "Text replacement completed successfully"
                    );

                    // Close the overlay window
                    const overlayWindow = getOverlayWindow();
                    if (overlayWindow && !overlayWindow.isDestroyed()) {
                        overlayWindow.hide();
                        await this.sendToRenderer(
                            "overlay",
                            "cleanup-text-overlay"
                        );
                    }
                } else {
                    logger.error(
                        "EventsService",
                        `Rewrite automation failed: ${result.error}`
                    );
                }
            } catch (error) {
                logger.error(
                    "EventsService",
                    `Error handling rewrite completion: ${error.message}`
                );
            }
        });

        logger.info("EventsService", "Connection service listeners configured");
    }

    /**
     * @description Show the orb window
     */
    showOrbWindow() {
        try {
            const orbWindow = getOrbWindow();
            if (orbWindow && !orbWindow.isDestroyed()) {
                orbWindow.show();
            }
        } catch (error) {
            this.logError(error, "EventsService:showOrbWindow");
        }
    }

    /**
     * @description Hide the orb window
     */
    hideOrbWindow() {
        try {
            const orbWindow = getOrbWindow();
            if (orbWindow && !orbWindow.isDestroyed()) {
                orbWindow.hide();
            }
        } catch (error) {
            this.logError(error, "EventsService:hideOrbWindow");
        }
    }

    /**
     * @description Set up auth service event listeners
     * @private
     */
    async _setupAuthServiceListeners() {
        const authService = await getAuthService();

        authService.on("authenticated", async (authData) => {
            logger.info(
                "EventsService",
                "Received authenticated event from auth service"
            );

            // Emit authentication state change to all renderers
            await this.sendToRenderer("main", "authentication-changed", {
                isAuthenticated: true,
                user: authData,
            });
            await this.sendToRenderer("orb", "authentication-changed", {
                isAuthenticated: true,
                user: authData,
            });
            await this.sendToRenderer("overlay", "authentication-changed", {
                isAuthenticated: true,
                user: authData,
            });
        });

        logger.info("EventsService", "Auth service listeners configured");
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
