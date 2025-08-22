export interface TextOverlayMessage {
    type: "text_action";
    action: "explain" | "chat" | "generate" | "rewrite";
    text: string;
    additional_prompt?: string; // For rewrite customization
}

export interface StreamResponse {
    type: "chunk" | "complete" | "error" | "action_complete";
    data: string;
    error?: string;
    action?: "explain" | "chat" | "generate" | "rewrite";
}

export class TextOverlayService {
    private ws: WebSocket | null = null;
    private isConnected = false;
    private readonly serverUrl = "ws://localhost:8765";

    private onMessageCallback?: (response: StreamResponse) => void;
    private onConnectedCallback?: () => void;
    private onDisconnectedCallback?: () => void;

    // Track current action for automation handling
    private currentAction: string | null = null;
    private collectedText = "";

    constructor() {
        // Do not connect immediately - wait for user action
    }

    public async connect(): Promise<void> {
        if (this.isConnected) {
            return;
        }

        return new Promise((resolve, reject) => {
            try {
                this.ws = new WebSocket(`${this.serverUrl}/ws`);

                this.ws.onopen = () => {
                    this.isConnected = true;
                    this.onConnectedCallback?.();
                    resolve();
                };

                this.ws.onmessage = (event) => {
                    try {
                        const response: StreamResponse = JSON.parse(event.data);

                        // Handle streamed responses for generate/rewrite actions
                        if (
                            this.currentAction === "generate" ||
                            this.currentAction === "rewrite"
                        ) {
                            if (response.type === "chunk") {
                                this.collectedText += response.data;
                            } else if (response.type === "complete") {
                                // Call automation with collected text
                                this.handleAutomationAction({
                                    type: "action_complete",
                                    action: this.currentAction as
                                        | "generate"
                                        | "rewrite",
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

                        // Handle automation actions for rewrite/generate (legacy support)
                        if (
                            response.type === "action_complete" &&
                            response.action &&
                            response.data
                        ) {
                            this.handleAutomationAction(response);
                        }

                        // Always call the callback for UI updates
                        this.onMessageCallback?.(response);
                    } catch (error) {
                        // Silent error handling
                    }
                };

                this.ws.onclose = () => {
                    this.ws = null;
                    this.isConnected = false;
                    this.onDisconnectedCallback?.();
                };

                this.ws.onerror = (error) => {
                    this.isConnected = false;
                    reject(error);
                };
            } catch (error) {
                reject(error);
            }
        });
    }

    public async sendTextAction(
        action: "explain" | "chat" | "generate" | "rewrite",
        text: string,
        additionalPrompt?: string
    ): Promise<boolean> {
        try {
            // Connect if not already connected
            if (!this.isConnected) {
                await this.connect();
            }

            if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
                return false;
            }

            // Track current action for automation handling
            if (action === "generate" || action === "rewrite") {
                this.currentAction = action;
                this.collectedText = "";
            }

            // Send the text action directly (session management handled by server)
            const message: TextOverlayMessage = {
                type: "text_action",
                action,
                text,
                additional_prompt: additionalPrompt,
            };

            this.ws.send(JSON.stringify(message));
            return true;
        } catch (error) {
            return false;
        }
    }

    public onMessage(callback: (response: StreamResponse) => void): void {
        this.onMessageCallback = callback;
    }

    public onConnected(callback: () => void): void {
        this.onConnectedCallback = callback;
    }

    public onDisconnected(callback: () => void): void {
        this.onDisconnectedCallback = callback;
    }

    public getIsConnected(): boolean {
        return this.isConnected;
    }

    public disconnect(): void {
        if (this.ws) {
            this.ws.close();
            this.ws = null;
            this.isConnected = false;
        }
    }

    public async cleanup(): Promise<void> {
        // Send session cleanup signal to server
        if (
            this.isConnected &&
            this.ws &&
            this.ws.readyState === WebSocket.OPEN
        ) {
            try {
                this.ws.send(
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

        // Disconnect WebSocket
        this.disconnect();
    }

    public copyToClipboard(text: string): void {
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
            } else if (response.action === "generate") {
                const result = await (
                    window.electron as any
                ).automationGenerateText?.(response.data);
                if (!result?.success) {
                    // Silent automation failure
                }
            }
        } catch (error) {
            // Silent automation error
        }
    }
}
