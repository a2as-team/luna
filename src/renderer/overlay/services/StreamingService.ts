/**
 * StreamingService - Handles communication with Luna AI agent for overlay window
 * Based on orb StreamingService but optimized for text-based overlay functionality
 */

import { AuthService } from "../../main/services/AuthService";

// Text overlay specific interfaces
export interface TextOverlayMessage {
    type: "text_action";
    action: "explain" | "chat" | "rewrite";
    text: string;
    additional_prompt?: string;
    memories?: any[];
}

export interface StreamResponse {
    type: "chunk" | "complete" | "error" | "action_complete";
    data: string;
    error?: string;
    action?: "explain" | "chat" | "rewrite";
}

class StreamingService {
    // Authentication
    private authService: AuthService;
    private onAuthenticationRequired?: () => Promise<void>;

    // WebSocket
    private websocket: WebSocket | null = null;
    private isConnected = false;

    // Configuration
    private readonly serverUrl = "wss://luna-ai-server.onrender.com";

    // Callbacks
    public onConnectionChange: ((connected: boolean) => void) | null = null;
    public onError: ((error: string) => void) | null = null;

    // Text overlay specific callbacks
    private onMessageCallback?: (response: StreamResponse) => void;
    private onConnectedCallback?: () => void;
    private onDisconnectedCallback?: () => void;

    // Track current action for automation handling
    private currentAction: string | null = null;
    private collectedText = "";

    constructor(
        authService: AuthService,
        onAuthenticationRequired?: () => Promise<void>
    ) {
        this.authService = authService;
        this.onAuthenticationRequired = onAuthenticationRequired;
    }

    async connect(): Promise<void> {
        if (this.isConnected) {
            return;
        }

        // Check authentication before connecting
        const token = await this.authService.getToken();
        if (!token) {
            throw new Error(
                "Authentication required - no valid token available"
            );
        }

        return new Promise((resolve, reject) => {
            try {
                // Include token as query parameter for WebSocket authentication
                const wsUrl = `${this.serverUrl}/ws?token=${encodeURIComponent(token)}`;
                this.websocket = new WebSocket(wsUrl);

                this.websocket.onopen = () => {
                    this.isConnected = true;
                    this.onConnectionChange?.(true);
                    this.onConnectedCallback?.();
                    resolve();
                };

                this.websocket.onmessage = (event) => {
                    this.handleServerMessage(event.data);
                };

                this.websocket.onclose = () => {
                    this.websocket = null;
                    this.isConnected = false;
                    this.onConnectionChange?.(false);
                    this.onDisconnectedCallback?.();
                };

                this.websocket.onerror = async (error) => {
                    this.isConnected = false;
                    console.error("[OverlayStreaming] WebSocket error:", error);
                    // May indicate token is invalid - trigger refresh
                    await this.handleAuthenticationError();
                    if (this.onError) {
                        this.onError("WebSocket connection error");
                    }
                    reject(error);
                };
            } catch (error) {
                reject(error);
            }
        });
    }

    private async handleAuthenticationError(): Promise<void> {
        console.log(
            "[OverlayStreaming] Handling authentication error - attempting token refresh"
        );

        if (this.onAuthenticationRequired) {
            try {
                await this.onAuthenticationRequired();
                console.log(
                    "[OverlayStreaming] Authentication refreshed successfully"
                );
            } catch (error: any) {
                console.error(
                    "[OverlayStreaming] Authentication refresh failed:",
                    error
                );
                if (this.onError) {
                    this.onError("Authentication failed - please log in again");
                }
            }
        }
    }

    disconnect(): void {
        if (this.websocket) {
            this.websocket.close();
            this.websocket = null;
            this.isConnected = false;
        }
    }

    async cleanup(): Promise<void> {
        // Send session cleanup signal to server
        if (
            this.isConnected &&
            this.websocket &&
            this.websocket.readyState === WebSocket.OPEN
        ) {
            try {
                this.websocket.send(
                    JSON.stringify({
                        type: "stop_text_session",
                    })
                );
                // Give the server time to process cleanup
                await new Promise((resolve) => setTimeout(resolve, 100));
            } catch (error) {
                // Silent cleanup error
            }
        }

        this.disconnect();
    }

    private handleServerMessage(data: string) {
        try {
            const message = JSON.parse(data);

            // Handle memory requests from agent tools
            if (message.type === "memory_request") {
                this.handleMemoryRequest(message);
                return;
            }

            // Handle text overlay responses
            if (
                message.type === "chunk" ||
                message.type === "complete" ||
                message.type === "error"
            ) {
                const response: StreamResponse = message;

                if (this.currentAction === "rewrite") {
                    if (response.type === "chunk") {
                        this.collectedText += response.data;
                    } else if (response.type === "complete") {
                        // Call automation with collected text
                        this.handleAutomationAction({
                            type: "action_complete",
                            action: this.currentAction as "rewrite",
                            data: this.collectedText,
                        });
                        // Reset for next action
                        this.currentAction = null;
                        this.collectedText = "";
                    } else if (response.type === "error") {
                        // Reset on error
                        this.currentAction = null;
                        this.collectedText = "";
                    }
                }

                // Always call the callback for UI updates
                this.onMessageCallback?.(response);
                return;
            }

            // Handle action complete responses
            if (
                message.type === "action_complete" &&
                message.action &&
                message.data
            ) {
                this.handleAutomationAction(message);
                this.onMessageCallback?.(message);
                return;
            }
        } catch (error) {
            console.error(
                "[OverlayStreaming] Error handling server message:",
                error
            );
        }
    }

    private async handleMemoryRequest(message: any) {
        try {
            const { action, data, request_id } = message;

            console.log(
                "[OverlayStreaming] Handling memory request:",
                action,
                data
            );

            // Use the Electron API to handle the memory request
            const result = await window.electron.handleMemoryRequest({
                action,
                ...data,
            });

            console.log("[OverlayStreaming] Memory request result:", result);

            // Send response back to Python for list/search actions that need responses
            if (
                request_id &&
                this.websocket &&
                this.websocket.readyState === WebSocket.OPEN
            ) {
                const response = {
                    type: "memory_response",
                    request_id: request_id,
                    data: result.data || result,
                    status: result.status || "success",
                    message: result.message,
                };
                this.websocket.send(JSON.stringify(response));
                console.log(
                    "[OverlayStreaming] Sent memory response back to Python:",
                    response
                );
            }
        } catch (error) {
            console.error(
                "[OverlayStreaming] Error handling memory request:",
                error
            );

            // Send error response back to Python
            const { request_id } = message;
            if (
                request_id &&
                this.websocket &&
                this.websocket.readyState === WebSocket.OPEN
            ) {
                const errorResponse = {
                    type: "memory_response",
                    request_id: request_id,
                    data: null,
                    status: "error",
                    message:
                        error instanceof Error
                            ? error.message
                            : "Failed to handle memory request",
                };
                this.websocket.send(JSON.stringify(errorResponse));
                console.log(
                    "[OverlayStreaming] Sent memory error response back to Python:",
                    errorResponse
                );
            }
        }
    }

    private async handleAutomationAction(
        response: StreamResponse
    ): Promise<void> {
        if (!response.action || !response.data) {
            return;
        }

        try {
            if (response.action === "rewrite") {
                const result = await (
                    window.electron as any
                ).automationReplaceText?.(response.data);
                if (!result?.success) {
                    // Silent automation failure
                }
            }
        } catch (error) {
            // Silent automation error
        }
    }

    private async fetchMemoriesForSession(): Promise<any[]> {
        try {
            // Use the Electron API to fetch all memories
            const response = await window.electron.handleMemoryRequest({
                action: "list",
                minConfidence: 0.1, // Get all memories with reasonable confidence
            });

            if (response.status === "success") {
                const memories = response.data?.memories || [];
                console.log(
                    `[OverlayStreaming] Fetched ${memories.length} memories for session`
                );
                return memories;
            } else {
                console.warn(
                    "[OverlayStreaming] Failed to fetch memories:",
                    response.message
                );
                return [];
            }
        } catch (error) {
            console.error("[OverlayStreaming] Error fetching memories:", error);
            return [];
        }
    }

    async sendTextAction(
        action: "explain" | "chat" | "rewrite",
        text: string,
        additionalPrompt?: string
    ): Promise<boolean> {
        try {
            // Connect if not already connected
            if (!this.isConnected) {
                await this.connect();
            }

            if (
                !this.websocket ||
                this.websocket.readyState !== WebSocket.OPEN
            ) {
                return false;
            }

            // Track current action for automation handling
            if (action === "rewrite") {
                this.currentAction = action;
                this.collectedText = "";
            }

            // Fetch memories for context
            console.log(
                "[OverlayStreaming] Fetching memories for text action..."
            );
            const memories = await this.fetchMemoriesForSession();

            // Send the text action with memories included
            const message: TextOverlayMessage = {
                type: "text_action",
                action,
                text,
                additional_prompt: additionalPrompt,
                memories: memories,
            };

            console.log(
                `[OverlayStreaming] Sending ${action} action with ${memories.length} memories`
            );
            this.websocket.send(JSON.stringify(message));
            return true;
        } catch (error) {
            console.error(
                "[OverlayStreaming] Error sending text action:",
                error
            );
            return false;
        }
    }

    // Text overlay specific callback setters
    onMessage(callback: (response: StreamResponse) => void): void {
        this.onMessageCallback = callback;
    }

    onConnected(callback: () => void): void {
        this.onConnectedCallback = callback;
    }

    onDisconnected(callback: () => void): void {
        this.onDisconnectedCallback = callback;
    }

    // Utility methods
    copyToClipboard(text: string): void {
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).catch((error) => {
                this.fallbackCopyToClipboard(text);
            });
        } else {
            this.fallbackCopyToClipboard(text);
        }
    }

    private fallbackCopyToClipboard(text: string): void {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        textArea.style.top = "-999999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();

        try {
            document.execCommand("copy");
        } catch (error) {
            // Silent fallback copy failure
        }

        document.body.removeChild(textArea);
    }

    // Getters
    getIsConnected(): boolean {
        return this.isConnected;
    }

    getWebSocket(): WebSocket | null {
        return this.websocket;
    }
}

export default StreamingService;
