const WebSocket = require("ws");
const { EventEmitter } = require("events");
const { logger } = require("../../utils");
const { getAuthService } = require("../user/auth-service");
const { getReminderService } = require("../user/reminder-service");
const { getWorkspaceService } = require("../user/workspace-service");
const { getMemoryService } = require("../user/memory-service");
const { getMCPManagerService } = require("./mcp-manager-service");
const {
    getBrowserAutomationManagerService,
} = require("./browser-automation-manager-service");

/**
 * @class ConnectionService
 * @description Centralized WebSocket connection and session service for Luna AI server
 * Maintains persistent connection and manages conversation sessions
 * @extends EventEmitter
 */
class ConnectionService extends EventEmitter {
    constructor() {
        super();

        // WebSocket connection (persistent)
        this.websocket = null;
        this.isConnected = false;

        this.voiceSessionActive = false;
        this.textSessionActive = false;

        // Request-Response mapping for server communications
        this.requests = {
            memory_request: "memory_response",
            reminder_request: "reminder_response",
            workspace_request: "workspace_response",
            mcp_request: "mcp_response",
            browser_request: "browser_response",
        };

        this.isDev = false;

        // Configuration
        this.serverUrl = this.isDev
            ? "http://localhost:8765"
            : "https://luna-ai-server-e32wusaf5a-uc.a.run.app";
        this.reconnectAttempts = 0;
        this.reconnectDelay = 2000;
        this.maxReconnectDelay = 30000; // Cap at 30 seconds
        this.reconnectTimer = null;

        // Auth service reference
        this.authService = null;

        this.serverInitialized = false;
    }

    /**
     * @description Initialize the connection service and establish persistent connection
     */
    async initialize() {
        this.authService = await getAuthService();

        // Listen for authenticated events from auth service
        this.authService.on("authenticated", () => {
            logger.debug("ConnectionService", "Received authenticated event");
            this.handleAuthSuccess();
        });

        logger.debug("ConnectionService", "Connection service initialized");

        // If user is already authenticated, trigger the event handler immediately
        // This avoids duplicate connections by using the same code path
        if (this.authService.isAuthenticated()) {
            logger.debug(
                "ConnectionService",
                "User already authenticated - triggering connection"
            );
            this.handleAuthSuccess();
        } else {
            logger.debug(
                "ConnectionService",
                "User not authenticated - waiting for authentication event"
            );
        }
    }

    /**
     * @description Start a conversation session with the server
     * @param {string} sessionType - Type of session ('voice' or 'text')
     * @param {string} initial_message - Optional initial message to send when starting the session
     * @param {Object} initial_message_text - For text sessions, the actual parsed object data
     * @returns {Promise<void>}
     */
    async startSession(
        sessionType,
        initial_message = "",
        initial_message_text = null
    ) {
        const isCurrentlyActive =
            sessionType === "voice"
                ? this.voiceSessionActive
                : this.textSessionActive;

        if (isCurrentlyActive) {
            logger.debug(
                "ConnectionService",
                `${sessionType} session already active`
            );
            return;
        }

        const memories = getMemoryService().getAllMemories();

        let payload = { memories: memories.data };

        if (sessionType === "text" && initial_message_text) {
            payload["initial_message_text"] = initial_message_text;
        } else {
            payload["initial_message"] = initial_message;
        }

        this.sendToSession(`start_${sessionType}_session`, payload);

        this.emit(`${sessionType}-session-started`);
    }

    /**
     * @description End the conversation session with the server
     * @param {string} sessionType - Type of session ('voice', 'text', or 'all' to end all sessions)
     * @returns {Promise<void>}
     */
    async endSession(sessionType = "") {
        const isCurrentlyActive =
            sessionType === "voice"
                ? this.voiceSessionActive
                : this.textSessionActive;

        if (!isCurrentlyActive) {
            logger.debug(
                "ConnectionService",
                `No active ${sessionType} session to end`
            );
            return;
        }

        this.sendToSession(`stop_${sessionType}_session`);

        this.emit(`${sessionType}-session-ended`);
    }

    /**
     * @description Send message to server during active session
     * @param {string} type - Message type
     * @param {any} data - Message data
     */
    sendToSession(type, payload) {
        const msg = { type, payload };

        if (payload != {}) {
            this.websocket.send(JSON.stringify(msg));
        }

        if (type != "audio" && type != "video") {
            logger.debug(
                "ConnectionService",
                `Sent message: ${JSON.stringify(msg).slice(0, 250)}`
            );
        }

        return true;
    }

    /**
     * @description Handle authentication success by connecting to server
     */
    async handleAuthSuccess() {
        try {
            if (!this.isConnected) {
                const token = this.authService.getToken();
                if (token) {
                    await this._connectWebSocket(token);
                    logger.debug(
                        "ConnectionService",
                        "Connected after authentication success"
                    );
                } else {
                    logger.warn(
                        "ConnectionService",
                        "Auth success but no token available"
                    );
                }
            } else {
                logger.debug(
                    "ConnectionService",
                    "Already connected after auth success"
                );
            }
        } catch (error) {
            logger.error(
                "ConnectionService",
                `Failed to connect after auth success: ${error.message}`
            );
        }
    }

    /**
     * @description Handle logout by ending session and preparing for disconnection
     */
    async handleLogout() {
        try {
            // End any active sessions
            if (this.voiceSessionActive) {
                await this.endSession("voice");
            }

            if (this.textSessionActive) {
                await this.endSession("text");
            }

            logger.debug(
                "ConnectionService",
                "Handled logout - sessions ended, connection maintained"
            );
        } catch (error) {
            logger.error(
                "ConnectionService",
                `Error handling logout: ${error.message}`
            );
        }
    }

    /**
     * @description Establish WebSocket connection with authentication
     * @param {string} token - JWT authentication token
     * @returns {Promise<void>}
     * @private
     */
    async _connectWebSocket(token) {
        // Don't attempt to connect if already connected
        if (this.isConnected) {
            logger.debug("ConnectionService", "Already connected to WebSocket");
            return;
        }

        return new Promise((resolve, reject) => {
            const wsUrl = `${this.serverUrl}/ws?token=${encodeURIComponent(token)}`;
            this.websocket = new WebSocket(wsUrl);

            this.websocket.onopen = () => {
                this.isConnected = true;
                this.reconnectAttempts = 0;
                logger.success(
                    "ConnectionService",
                    "WebSocket connection established"
                );
                this.emit("connection-change", true);
                resolve();
            };

            this.websocket.onmessage = (event) => {
                this._handleServerMessage(event.data);
            };

            this.websocket.onclose = (event) => {
                const wasConnected = this.isConnected;
                this.isConnected = false;
                this.serverInitialized = false;

                logger.warn(
                    "ConnectionService",
                    `WebSocket connection closed: ${event.code} ${event.reason}`
                );

                // Emit connection-change event when connection is lost
                if (wasConnected) {
                    this.emit("connection-change", false);
                }

                // Attempt reconnection if not a manual disconnect and we were previously connected
                if (event.code !== 1000 && wasConnected) {
                    this._attemptReconnect();
                }
            };

            this.websocket.onerror = async (error) => {
                logger.error(
                    "ConnectionService",
                    `WebSocket error: ${error.message}`
                );

                reject(error);
            };
        });
    }

    /**
     * @description Handle incoming messages from server
     * @param {string} data - Raw message data
     * @private
     */
    _handleServerMessage(data) {
        try {
            const message = JSON.parse(data);

            if (this.requests[message.type]) {
                this._handleRequestMessage(message);

                return;
            }

            switch (message.type) {
                case "initialized": {
                    this.serverInitialized = true;
                    this.emit("initialized");

                    logger.success(
                        "ConnectionService",
                        "Server initialized successfully"
                    );

                    break;
                }

                case "voice_session_started": {
                    this.voiceSessionActive = true;
                    this.emit("voice-session-started");
                    break;
                }

                case "voice_session_ended": {
                    this.voiceSessionActive = false;
                    this.emit("voice-session-ended");
                    break;
                }

                case "text_session_started": {
                    this.textSessionActive = true;
                    this.currentTextSessionType = message.session_type || null;
                    this.rewriteBuffer = "";
                    this.emit("text-session-started", {
                        sessionType: this.currentTextSessionType,
                    });
                    break;
                }

                case "text_content": {
                    if (message.session === "text") {
                        this._handleTextContent(message);
                    }
                    break;
                }

                case "text_session_ended": {
                    this.textSessionActive = false;
                    this.currentTextSessionType = null;
                    this.rewriteBuffer = "";
                    this.emit("text-session-ended");
                    break;
                }

                case "interrupted": {
                    this.emit("stop-audio-playback");
                    break;
                }

                case "audio": {
                    this.emit("audio", message.data);
                    return;
                }
            }

            logger.debug(
                "ConnectionService",
                `Received message: ${JSON.stringify(message).slice(0, 250)}`
            );
        } catch (error) {
            logger.error(
                "ConnectionService",
                `Error parsing server message: ${error.message}`
            );
        }
    }

    /**
     * @description Check if the server has completed initialization sequence
     * @returns {boolean}
     */
    isServerInitialized() {
        return this.serverInitialized;
    }

    /**
     * @description Handle text content messages from server
     * @param {Object} message - Text content message
     * @private
     */
    _handleTextContent(message) {
        const content = message.data || "";
        const sessionType = this.currentTextSessionType;

        this.emit("text-content", {
            sessionType,
            content,
            type: "text_content",
        });
    }

    /**
     * @description Handle request messages that need responses
     * @param {Object} message - Request message from server
     * @private
     */
    async _handleRequestMessage(message) {
        try {
            logger.debug(
                "ConnectionService",
                `Received message: ${JSON.stringify(message).slice(0, 250)}`
            );
            let result = null;

            switch (message.type) {
                case "memory_request":
                    result = await this._handleMemoryRequestDirect(message);
                    break;

                case "reminder_request":
                    result = await this._handleReminderRequestDirect(message);
                    break;

                case "workspace_request":
                    result = await this._handleWorkspaceRequestDirect(message);
                    break;

                case "mcp_request":
                    result = await this._handleMCPRequestDirect(message);
                    break;

                case "browser_request":
                    result =
                        await this._handleBrowserAutomationRequestDirect(
                            message
                        );
                    break;

                default:
                    logger.warn(
                        "ConnectionService",
                        `Unknown request type: ${message.type}`
                    );

                    result = {
                        status: "error",
                        message: `Unknown request type: ${message.type}`,
                    };
            }

            const responseType = this.requests[message.type];

            this.sendToSession(responseType, {
                request_id: message.request_id,
                data: result,
            });
        } catch (error) {
            logger.error(
                "ConnectionService",
                `Error handling request message: ${error.message}`
            );
        }
    }

    /**
     * @description Attempt to reconnect to server (infinite retries with exponential backoff)
     * @private
     */
    _attemptReconnect() {
        if (this.isConnected) {
            return;
        }

        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }

        this.reconnectAttempts++;
        const exponentialDelay =
            this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
        const delay = Math.min(exponentialDelay, this.maxReconnectDelay); // Cap at maxReconnectDelay

        logger.debug(
            "ConnectionService",
            `Attempting reconnection #${this.reconnectAttempts} in ${delay}ms`
        );

        this.reconnectTimer = setTimeout(async () => {
            this.reconnectTimer = null;
            try {
                const token = this.authService.getToken();
                if (token) {
                    await this._connectWebSocket(token);
                    if (!this.isConnected) {
                        this._attemptReconnect();
                    }
                } else {
                    logger.warn(
                        "ConnectionService",
                        "No token available for reconnection"
                    );
                    this._attemptReconnect();
                }
            } catch (error) {
                const errorMessage = error?.message || "Unknown error";
                logger.error(
                    "ConnectionService",
                    `Reconnection attempt ${this.reconnectAttempts} failed: ${errorMessage}`
                );
                if (!this.isConnected) {
                    this._attemptReconnect();
                }
            }
        }, delay);
    }

    /**
     * @description Handle memory requests directly in connection service
     * @param {Object} message - Memory request message
     * @private
     */
    async _handleMemoryRequestDirect(message) {
        try {
            const { action, data: requestData } = message;
            const memoryService = await getMemoryService();
            let result;

            switch (action) {
                case "save":
                    result = await memoryService.saveMemory(requestData);
                    break;

                case "list":
                    result = memoryService.getAllMemories(requestData);
                    break;

                case "update":
                    result = await memoryService.updateMemory(requestData);
                    break;

                case "reinforce":
                    result = await memoryService.reinforceMemory(requestData);
                    break;

                case "weaken":
                    result = await memoryService.weakenMemory(requestData);
                    break;

                case "delete":
                    result = memoryService.deleteMemory(requestData);
                    break;

                case "clear_all":
                    result = memoryService.clearAllMemories(requestData);
                    break;

                case "log_tool_execution":
                    result = await memoryService.logToolExecution(requestData);
                    break;

                case "list_tool_logs":
                    result = await memoryService.getToolExecutions(requestData);
                    break;

                default:
                    result = {
                        status: "error",
                        message: `Unknown action: ${action}`,
                    };
            }

            return result;
        } catch (error) {
            logger.error(
                "ConnectionService",
                `Error handling memory request: ${error.message}`
            );
            return null;
        }
    }

    /**
     * @description Handle reminder requests directly in connection service
     * @param {Object} message - Reminder request message
     * @private
     */
    async _handleReminderRequestDirect(message) {
        try {
            const { action, data: requestData } = message;
            const reminderService = await getReminderService();
            let result;

            switch (action) {
                case "save":
                    result = await reminderService.saveReminder(requestData);
                    break;

                case "list":
                    result = await reminderService.getAllReminders(requestData);
                    break;

                case "update":
                    result = await reminderService.updateReminder(requestData);
                    break;

                case "delete":
                    result = await reminderService.deleteReminder(requestData);
                    break;

                default:
                    result = {
                        status: "error",
                        message: `Unknown action: ${action}`,
                    };
            }

            return result;
        } catch (error) {
            logger.error(
                "ConnectionService",
                `Error handling reminder request: ${error.message}`
            );
            return null;
        }
    }

    /**
     * @description Handle workspace requests directly in connection service
     * @param {Object} message - Workspace request message
     * @private
     */
    async _handleWorkspaceRequestDirect(message) {
        try {
            const { action, data: requestData } = message;
            const workspaceService = await getWorkspaceService();
            let result;

            switch (action) {
                case "create":
                    result = workspaceService.createWorkspace(requestData);
                    break;

                case "launch":
                    result =
                        await workspaceService.launchWorkspace(requestData);
                    break;

                case "list":
                    result = workspaceService.getAllWorkspaces(requestData);
                    break;

                case "search":
                    result = workspaceService.searchWorkspaces(requestData);
                    break;

                case "delete":
                    result = workspaceService.deleteWorkspace(requestData);
                    break;

                case "clear_all":
                    result = workspaceService.clearAllWorkspaces(requestData);
                    break;

                case "stats":
                    result = workspaceService.getStats(requestData);
                    break;

                default:
                    result = {
                        status: "error",
                        message: `Unknown action: ${action}`,
                    };
            }

            return result;
        } catch (error) {
            logger.error(
                "ConnectionService",
                `Error handling workspace request: ${error.message}`
            );
            return null;
        }
    }

    /**
     * @description Handle MCP requests directly in connection service
     * @param {Object} message - MCP request message
     * @private
     */
    async _handleMCPRequestDirect(message) {
        try {
            const { mcp_name, data } = message;
            const mcpService = await getMCPManagerService();
            const result = await mcpService.callMCPService(mcp_name, data);

            return result;
        } catch (error) {
            logger.error(
                "ConnectionService",
                `Error handling MCP request: ${error.message}`
            );
            return null;
        }
    }

    /**
     * @description Handle browser automation requests directly in connection service
     * @param {Object} message - Browser automation request message
     * @private
     */
    async _handleBrowserAutomationRequestDirect(message) {
        try {
            const { action, data: requestData } = message;
            const browserService = await getBrowserAutomationManagerService();
            let result;

            switch (action) {
                case "get":
                    result = await browserService.getContext(requestData);
                    break;

                case "save":
                    result = await browserService.saveContext(requestData);
                    break;

                case "live_url":
                    result = await browserService.openLiveUrl(requestData);
                    break;

                case "task_stopped":
                    result =
                        await browserService.handleTaskStopped(requestData);
                    break;

                default:
                    result = {
                        status: "error",
                        message: `Unknown action: ${action}`,
                    };
            }

            return result;
        } catch (error) {
            logger.error(
                "ConnectionService",
                `Error handling browser automation request: ${error.message}`
            );
            return null;
        }
    }
}

let connectionService = null;

/**
 * @description Gets or creates the connection service instance
 * @returns {Promise<ConnectionService>} The connection service instance
 */
async function getConnectionService() {
    if (!connectionService) {
        connectionService = new ConnectionService();
        await connectionService.initialize();
    }
    return connectionService;
}

module.exports = { getConnectionService };
