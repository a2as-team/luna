/**
 * StreamingService - Handles communication with Luna AI agent for overlay window
 * Uses direct IPC communication with main process for text session management
 */

// Text overlay specific interfaces
export interface TextSessionData {
    session_type: "explain" | "chat" | "rewrite";
    content: {
        selected_text: string;
        user_query: string;
    };
}

export interface StreamResponse {
    type: "text_content" | "error";
    data: string;
    error?: string;
    session: string;
}

class StreamingService {
    // Connection state (read-only, managed by main process)
    private isConnected = false;
    private isServerInitialized = false;
    private currentSessionType: "explain" | "chat" | "rewrite" | null = null;

    // Callbacks
    public onConnectionChange: ((connected: boolean) => void) | null = null;
    public onError: ((error: string) => void) | null = null;

    // Text overlay specific callbacks
    private onMessageCallback?: (
        response: StreamResponse,
        sessionType: string | null
    ) => void;
    private onConnectedCallback?: () => void;
    private onDisconnectedCallback?: () => void;

    constructor() {
        // Set up IPC event listeners for server communication
        this.setupServerEventListeners();
    }

    /**
     * Set up IPC event listeners for server communication from main process
     */
    private setupServerEventListeners(): void {
        const electronAPI = window.electron;

        if (!electronAPI || typeof electronAPI.onServerText !== "function") {
            console.warn("[OverlayStreaming] Electron API not available");
            return;
        }

        // Use the only available event listener method from overlay preload
        electronAPI.onServerText((message: any) => {
            this.handleServerMessage(message);
        });
    }

    /**
     * Handle server messages from main process
     */
    private handleServerMessage(message: any): void {
        try {
            // Handle new server message format: {"session":"text","type":"text_content","data":"response"}
            if (message.session === "text") {
                const response: StreamResponse = {
                    type: "text_content",
                    data: message.data,
                    session: message.session,
                };

                // Always call the callback with session type context
                if (this.onMessageCallback) {
                    this.onMessageCallback(response, this.currentSessionType);
                }
                return;
            }

            // Handle error messages
            if (message.type === "error") {
                const response: StreamResponse = {
                    type: "error",
                    data: "",
                    error: message.error || message.data || "An error occurred",
                    session: message.session || "text",
                };

                if (this.onMessageCallback) {
                    this.onMessageCallback(response, this.currentSessionType);
                }
                return;
            }
        } catch (error) {
            console.error(
                "[OverlayStreaming] Error handling server message:",
                error
            );
            if (this.onError) {
                this.onError(`Error processing message: ${error}`);
            }
        }
    }

    /**
     * Start a text session with the server
     */
    async startTextSession(
        sessionType: "explain" | "chat" | "rewrite",
        selectedText: string,
        userQuery: string = ""
    ): Promise<boolean> {
        try {
            // Track current session type for response handling
            this.currentSessionType = sessionType;

            const sessionData: TextSessionData = {
                session_type: sessionType,
                content: {
                    selected_text: selectedText,
                    user_query: userQuery,
                },
            };

            console.log(`[OverlayStreaming] Starting ${sessionType} session`);

            // Use the startTextSession method from overlay preload
            window.electron.startTextSession(sessionData);
            return true;
        } catch (error) {
            console.error(
                "[OverlayStreaming] Error starting text session:",
                error
            );
            return false;
        }
    }

    /**
     * Replace selected text using automation service
     */
    async replaceText(text: string): Promise<boolean> {
        try {
            console.log("[OverlayStreaming] Replacing selected text");

            // Use the replaceText method from overlay preload
            window.electron.replaceText(text);
            return true;
        } catch (error) {
            console.error("[OverlayStreaming] Error replacing text:", error);
            return false;
        }
    }

    /**
     * Send text message during active session (for chat follow-ups)
     */
    async sendText(text: string): Promise<boolean> {
        try {
            console.log("[OverlayStreaming] Sending text message");

            // Use the available sendText method from overlay preload
            window.electron.sendText(text);
            return true;
        } catch (error) {
            console.error("[OverlayStreaming] Error sending text:", error);
            return false;
        }
    }

    // Text overlay specific callback setters
    onMessage(
        callback: (response: StreamResponse, sessionType: string | null) => void
    ): void {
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
            console.warn("[OverlayStreaming] Fallback copy failed:", error);
        }

        document.body.removeChild(textArea);
    }

    // Getters
    getIsConnected(): boolean {
        return this.isConnected;
    }

    getIsServerInitialized(): boolean {
        return this.isServerInitialized;
    }

    // No-op methods for compatibility (connection managed by main process)
    async connect(): Promise<void> {
        // Connection is managed by main process - this is a no-op
        console.log("[OverlayStreaming] Connection managed by main process");
    }

    disconnect(): void {
        // Connection is managed by main process - this is a no-op
        console.log("[OverlayStreaming] Disconnect managed by main process");
    }

    async cleanup(): Promise<void> {
        // Send session cleanup signal via IPC using dedicated endTextSession method
        try {
            window.electron.endTextSession();
            console.log("[OverlayStreaming] Sent end text session signal");
        } catch (error) {
            console.warn(
                "[OverlayStreaming] End session signal failed:",
                error
            );
        }
    }
}

export default StreamingService;
