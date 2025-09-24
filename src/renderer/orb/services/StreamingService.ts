/**
 * StreamingService - Handles both audio and video streaming to Luna AI agent
 * Combines functionality from AudioWorkletStreaming and VideoStreamingService
 */

import { AuthService } from "../../main/services/AuthService";

class StreamingService {
    // WebSocket
    private websocket: WebSocket | null = null;
    private isConnected = false;
    private isServerInitialized = false;
    private isStreaming = false;

    // Authentication
    private authService: AuthService;

    // Audio components
    private audioContext: AudioContext | null = null;
    private mediaStream: MediaStream | null = null;
    private micSource: MediaStreamAudioSourceNode | null = null;
    private recorderNode: AudioWorkletNode | null = null;
    private playerNode: AudioWorkletNode | null = null;
    private outputVolume = 1.0;

    // Video components
    private videoStream: MediaStream | null = null;
    private videoElement: HTMLVideoElement | null = null;
    private canvas: HTMLCanvasElement | null = null;
    private captureInterval: NodeJS.Timeout | null = null;
    private frameCount = 0;

    // Streaming states
    private isVideoEnabledDefault = true; // TODO: Make this configurable.
    private isVideoStreaming = false;
    private isMicrophoneMuted = false;

    private isDev = true;

    // Configuration
    private readonly serverUrl = this.isDev
        ? "ws://localhost:8765"
        : "wss://luna-ai-server-e32wusaf5a-uc.a.run.app";
    private readonly sampleRate = 24000;
    private readonly frameRate = 1;
    private readonly jpegQuality = 1.0;

    // Callbacks
    public onConnectionChange: ((connected: boolean) => void) | null = null;
    public onSessionStateChange: ((inSession: boolean) => void) | null = null;
    public onStreamingStart: (() => void) | null = null;
    public onStreamingStop: (() => void) | null = null;
    public onError: ((error: string) => void) | null = null;
    public onInputAudioData: ((audioData: Float32Array) => void) | null = null;
    public onOutputAudioData: ((audioData: Float32Array) => void) | null = null;
    public onAgentStateChange:
        | ((state: "listening" | "processing" | "speaking") => void)
        | null = null;
    public onVideoStateChange: ((streaming: boolean) => void) | null = null;
    public onAuthenticationRequired: (() => Promise<void>) | null = null;

    constructor(
        authService: AuthService,
        onAuthenticationRequired?: () => Promise<void>
    ) {
        this.authService = authService;
        this.onAuthenticationRequired = onAuthenticationRequired || null;
    }

    /**
     * Pre-warm the audio system for faster streaming start
     */
    async preWarm(): Promise<boolean> {
        try {
            if (!this.audioContext) {
                const success = await this.initializeAudio();
                if (!success) {
                    return false;
                }
            }
            return true;
        } catch (error) {
            console.warn("Pre-warming failed:", error);
            return false;
        }
    }

    /**
     * Connect to the WebSocket server without starting a session
     * This should be called on app launch for persistent connection
     */
    async connect(): Promise<void> {
        if (this.isConnected) {
            console.log("[UnifiedStreaming] Already connected to server");
            return;
        }

        // Check authentication before connecting
        const token = await this.authService.getToken();
        if (!token) {
            throw new Error(
                "Authentication required - no valid token available"
            );
        }

        try {
            await this.connectWebSocket();

            // Wait for server initialization before starting audio
            console.log(
                "[UnifiedStreaming] Connected to server, waiting for initialization..."
            );
        } catch (error) {
            console.error("[UnifiedStreaming] Failed to connect:", error);
            throw error;
        }
    }

    /**
     * Disconnect from the WebSocket server
     */
    async disconnect(): Promise<void> {
        if (this.websocket) {
            this.websocket.close();
            this.websocket = null;
        }
        this.isConnected = false;
        this.isServerInitialized = false;

        // Clean up continuous audio streaming
        await this.stopContinuousAudio();

        if (this.onConnectionChange) this.onConnectionChange(false);
        console.log("[UnifiedStreaming] Disconnected from server");
    }

    /**
     * Stop continuous audio streaming
     */
    private async stopContinuousAudio(): Promise<void> {
        // Clean up audio resources but keep them available for reconnection
        if (this.recorderNode) {
            this.recorderNode.disconnect();
            this.recorderNode = null;
        }
        if (this.micSource) {
            this.micSource.disconnect();
            this.micSource = null;
        }
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach((track) => track.stop());
            this.mediaStream = null;
        }
        if (this.audioContext && this.audioContext.state !== "closed") {
            await this.audioContext.close();
            this.audioContext = null;
        }
    }

    /**
     * Set output volume for audio playback
     */
    setOutputVolume(volume: number): void {
        this.outputVolume = Math.max(0.0, Math.min(1.0, volume));
    }

    /**
     * Enable/disable video streaming
     */
    async setVideoEnabled(enabled: boolean): Promise<void> {
        this.isVideoEnabledDefault = enabled;

        if (enabled && this.isStreaming) {
            await this.startVideoCapture();
        } else if (!enabled) {
            this.stopVideoCapture();
        }
    }

    /**
     * Enable/disable microphone muting
     */
    setMicrophoneMuted(muted: boolean): void {
        this.isMicrophoneMuted = muted;

        // Mute/unmute the media stream tracks
        if (this.mediaStream) {
            this.mediaStream.getAudioTracks().forEach((track) => {
                track.enabled = !muted;
            });
        }
    }

    private async initializeAudio(): Promise<boolean> {
        try {
            // Create audio context
            this.audioContext = new AudioContext({
                sampleRate: this.sampleRate,
            });

            if (this.audioContext.state === "suspended") {
                await this.audioContext.resume();
            }

            // Load worklet modules
            await this.loadWorklets();

            // Get microphone access
            this.mediaStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    sampleRate: this.sampleRate,
                    channelCount: 1,
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                },
            });

            // Create audio nodes
            await this.createAudioNodes();

            return true;
        } catch (error) {
            console.error(
                "[UnifiedStreaming] Failed to initialize audio:",
                error
            );
            if (this.onError) {
                this.onError(`Audio initialization failed: ${error}`);
            }
            return false;
        }
    }

    private async initializeVideo(): Promise<boolean> {
        try {
            if (!window.electron.getScreenSources) {
                throw new Error("Electron screen capture API not available");
            }

            // Get screen sources
            const sources = await window.electron.getScreenSources();
            if (!sources || sources.length === 0) {
                throw new Error("No screen sources available");
            }

            // Get primary screen (or first available)
            const primarySource =
                sources.find((s: any) => s.name === "Screen 1") || sources[0];

            // Get screen capture stream
            this.videoStream = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: {
                    mandatory: {
                        chromeMediaSource: "desktop",
                        chromeMediaSourceId: primarySource.id,
                        minWidth: 1280,
                        maxWidth: 1920,
                        minHeight: 720,
                        maxHeight: 1080,
                        minFrameRate: this.frameRate,
                        maxFrameRate: 30,
                    },
                } as any,
            });

            // Create video elements
            this.setupVideoElements();

            console.log(
                "[UnifiedStreaming] Video initialized with source:",
                primarySource.name
            );
            return true;
        } catch (error) {
            console.error(
                "[UnifiedStreaming] Failed to initialize video:",
                error
            );
            if (this.onError) {
                this.onError(`Video initialization failed: ${error}`);
            }
            return false;
        }
    }

    private async loadWorklets(): Promise<void> {
        if (!this.audioContext) throw new Error("No audio context");

        // Recorder worklet
        const recorderWorklet = `
            class RecorderProcessor extends AudioWorkletProcessor {
                process(inputs) {
                    const input = inputs[0];
                    if (input && input[0]) {
                        // Convert to Int16 PCM
                        const float32Data = input[0];
                        const int16Data = new Int16Array(float32Data.length);
                        
                        for (let i = 0; i < float32Data.length; i++) {
                            const sample = Math.max(-1, Math.min(1, float32Data[i]));
                            int16Data[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
                        }
                        
                        this.port.postMessage({
                            type: 'audioData',
                            data: int16Data
                        });
                    }
                    return true;
                }
            }
            registerProcessor('recorder-processor', RecorderProcessor);
        `;

        // Player worklet
        const playerWorklet = `
            class PlayerProcessor extends AudioWorkletProcessor {
                constructor() {
                    super();
                    this.audioQueue = [];
                    this.currentBuffer = null;
                    this.currentBufferIndex = 0;
                    this.isPlaying = false;
                    
                    this.port.onmessage = (event) => {
                        if (event.data.type === 'audioData') {
                            const int16Data = event.data.data;
                            const float32Data = new Float32Array(int16Data.length);
                            
                            for (let i = 0; i < int16Data.length; i++) {
                                float32Data[i] = int16Data[i] / (int16Data[i] < 0 ? 0x8000 : 0x7fff);
                            }
                            
                            this.audioQueue.push(float32Data);
                            this.isPlaying = true;
                        } else if (event.data.type === 'clear') {
                            this.audioQueue = [];
                            this.currentBuffer = null;
                            this.currentBufferIndex = 0;
                            this.isPlaying = false;
                        }
                    };
                }
                
                process(inputs, outputs) {
                    const output = outputs[0];
                    if (!output || !output[0]) return true;
                    
                    const outputData = output[0];
                    
                    if (!this.isPlaying) {
                        outputData.fill(0);
                        return true;
                    }
                    
                    for (let i = 0; i < outputData.length; i++) {
                        if (!this.currentBuffer || this.currentBufferIndex >= this.currentBuffer.length) {
                            if (this.audioQueue.length > 0) {
                                this.currentBuffer = this.audioQueue.shift();
                                this.currentBufferIndex = 0;
                            } else {
                                outputData[i] = 0;
                                continue;
                            }
                        }
                        
                        if (this.currentBuffer && this.currentBufferIndex < this.currentBuffer.length) {
                            outputData[i] = this.currentBuffer[this.currentBufferIndex];
                            this.currentBufferIndex++;
                        } else {
                            outputData[i] = 0;
                        }
                    }
                    
                    if (this.audioQueue.length === 0 && 
                        (!this.currentBuffer || this.currentBufferIndex >= this.currentBuffer.length)) {
                        this.isPlaying = false;
                    }
                    
                    return true;
                }
            }
            registerProcessor('player-processor', PlayerProcessor);
        `;

        // Create blob URLs
        const recorderBlob = new Blob([recorderWorklet], {
            type: "application/javascript",
        });
        const playerBlob = new Blob([playerWorklet], {
            type: "application/javascript",
        });

        await this.audioContext.audioWorklet.addModule(
            URL.createObjectURL(recorderBlob)
        );
        await this.audioContext.audioWorklet.addModule(
            URL.createObjectURL(playerBlob)
        );
    }

    private async createAudioNodes(): Promise<void> {
        if (!this.audioContext || !this.mediaStream) {
            throw new Error("Audio context or media stream not available");
        }

        // Create microphone source
        this.micSource = this.audioContext.createMediaStreamSource(
            this.mediaStream
        );

        // Create recorder worklet
        this.recorderNode = new AudioWorkletNode(
            this.audioContext,
            "recorder-processor"
        );
        this.recorderNode.port.onmessage = (event) => {
            if (event.data.type === "audioData") {
                // Only send audio to server after server initialization
                if (this.isConnected && this.isServerInitialized) {
                    this.sendAudioToServer(event.data.data);
                }
            }
        };

        // Create player worklet
        this.playerNode = new AudioWorkletNode(
            this.audioContext,
            "player-processor"
        );
        this.playerNode.connect(this.audioContext.destination);

        // Connect audio graph
        this.micSource.connect(this.recorderNode);
    }

    private setupVideoElements(): void {
        if (!this.videoStream) return;

        // Create video element (hidden)
        this.videoElement = document.createElement("video");
        this.videoElement.srcObject = this.videoStream;
        this.videoElement.autoplay = true;
        this.videoElement.muted = true;
        this.videoElement.style.display = "none";

        // Create canvas for frame capture
        this.canvas = document.createElement("canvas");

        // Wait for video metadata to set canvas dimensions
        this.videoElement.addEventListener("loadedmetadata", () => {
            if (this.canvas && this.videoElement) {
                this.canvas.width = this.videoElement.videoWidth;
                this.canvas.height = this.videoElement.videoHeight;
                console.log(
                    `[UnifiedStreaming] Canvas set to ${this.canvas.width}x${this.canvas.height}`
                );
            }
        });

        // Start video playback
        this.videoElement.play();
    }

    async startStreaming(initialMessage?: string): Promise<void> {
        if (this.isStreaming) {
            return;
        }

        // Check if we're connected to the server
        if (!this.isConnected) {
            throw new Error("Not connected to server - call connect() first");
        }

        // Check authentication
        const token = await this.authService.getToken();
        if (!token) {
            throw new Error(
                "Authentication required - no valid token available"
            );
        }

        try {
            // Initialize audio if needed
            if (!this.audioContext) {
                const success = await this.initializeAudio();
                if (!success) {
                    throw new Error("Failed to initialize audio");
                }
            }

            // Start the voice session
            await this.startSession(initialMessage);

            // Clear any leftover audio
            if (this.playerNode) {
                this.playerNode.port.postMessage({ type: "clear" });
            }

            this.isStreaming = true;

            // Start video if enabled
            if (this.isVideoEnabledDefault) {
                await this.startVideoCapture();
            }

            if (this.onStreamingStart) this.onStreamingStart();
            if (this.onSessionStateChange) this.onSessionStateChange(true);
            if (this.onAgentStateChange) this.onAgentStateChange("listening");

            console.log("[UnifiedStreaming] Started streaming");
        } catch (error) {
            console.error(
                "[UnifiedStreaming] Failed to start streaming:",
                error
            );
            if (this.onError) {
                this.onError(`Failed to start streaming: ${error}`);
            }
            throw error;
        }
    }

    /**
     * Start a voice session with the server
     * Assumes WebSocket is already connected
     */
    async startSession(initialMessage?: string): Promise<void> {
        if (!this.isConnected || !this.websocket) {
            throw new Error("Not connected to server");
        }

        try {
            // Fetch memories before starting the session
            console.log(
                "[UnifiedStreaming] Fetching memories for session initialization..."
            );
            const memories = await this.fetchMemoriesForSession();

            // Send start_session message with memories
            const sessionMessage = {
                type: "start_voice_session",
                initial_message: initialMessage || null,
                memories: memories,
            };

            console.log(
                `[UnifiedStreaming] Starting voice session with ${memories.length} memories`
            );
            this.websocket.send(JSON.stringify(sessionMessage));
        } catch (error) {
            console.error("[UnifiedStreaming] Error starting session:", error);
            throw error;
        }
    }

    async stopStreaming(): Promise<void> {
        if (!this.isStreaming) return;

        this.isStreaming = false;

        // Stop video capture
        this.stopVideoCapture();

        // Send stop session message to server before closing WebSocket
        if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
            this.websocket.send(JSON.stringify({ type: "stop_voice_session" }));
        }

        // Clean up audio resources
        if (this.recorderNode) {
            this.recorderNode.disconnect();
            this.recorderNode = null;
        }
        if (this.playerNode) {
            this.playerNode.disconnect();
            this.playerNode = null;
        }
        if (this.micSource) {
            this.micSource.disconnect();
            this.micSource = null;
        }

        // Stop media streams
        if (this.mediaStream) {
            this.mediaStream.getTracks().forEach((track) => track.stop());
            this.mediaStream = null;
        }
        if (this.videoStream) {
            this.videoStream.getTracks().forEach((track) => track.stop());
            this.videoStream = null;
        }

        // Clean up video elements
        if (this.videoElement) {
            this.videoElement.remove();
            this.videoElement = null;
        }
        if (this.canvas) {
            this.canvas.remove();
            this.canvas = null;
        }

        // Close audio context
        if (this.audioContext && this.audioContext.state !== "closed") {
            await this.audioContext.close();
            this.audioContext = null;
        }

        // Keep WebSocket connected, just end the session
        if (this.onSessionStateChange) this.onSessionStateChange(false);
        if (this.onStreamingStop) this.onStreamingStop();

        console.log("[UnifiedStreaming] Stopped streaming");

        window.electron.send("hide-orb");
    }

    private async startVideoCapture(): Promise<void> {
        if (!this.isVideoEnabledDefault || this.isVideoStreaming) return;

        try {
            // Initialize video if needed
            if (!this.videoStream) {
                const success = await this.initializeVideo();
                if (!success) {
                    throw new Error("Failed to initialize video");
                }
            }

            // Start frame capture
            this.frameCount = 0;
            this.captureInterval = setInterval(() => {
                this.captureFrame();
                this.frameCount++;
            }, 1000 / this.frameRate);

            this.isVideoStreaming = true;
            if (this.onVideoStateChange) this.onVideoStateChange(true);

            console.log(
                `[UnifiedStreaming] Video capture started at ${this.frameRate}fps`
            );
        } catch (error) {
            console.error(
                "[UnifiedStreaming] Failed to start video capture:",
                error
            );
            if (this.onError) {
                this.onError(`Failed to start video capture: ${error}`);
            }
        }
    }

    private stopVideoCapture(): void {
        if (this.captureInterval) {
            clearInterval(this.captureInterval);
            this.captureInterval = null;
        }

        this.isVideoStreaming = false;
        if (this.onVideoStateChange) this.onVideoStateChange(false);

        console.log("[UnifiedStreaming] Video capture stopped");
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
                    `[UnifiedStreaming] Fetched ${memories.length} memories for session`
                );
                return memories;
            } else {
                console.warn(
                    "[UnifiedStreaming] Failed to fetch memories:",
                    response.message
                );
                return [];
            }
        } catch (error) {
            console.error("[UnifiedStreaming] Error fetching memories:", error);
            return [];
        }
    }

    private async handleAuthenticationError(): Promise<void> {
        console.log(
            "[UnifiedStreaming] Handling authentication error - attempting token refresh"
        );

        if (this.onAuthenticationRequired) {
            try {
                await this.onAuthenticationRequired();
                console.log(
                    "[UnifiedStreaming] Authentication refreshed successfully"
                );
            } catch (error: any) {
                console.error(
                    "[UnifiedStreaming] Authentication refresh failed:",
                    error
                );
                if (this.onError) {
                    this.onError("Authentication failed - please log in again");
                }
            }
        }
    }

    private async connectWebSocket(): Promise<void> {
        return new Promise(async (resolve, reject) => {
            const token = await this.authService.getToken();

            if (!token) {
                reject(new Error("No authentication token available"));
                return;
            }

            // Include token as query parameter for WebSocket authentication
            const wsUrl = `${this.serverUrl}/ws?token=${encodeURIComponent(token)}`;

            this.websocket = new WebSocket(wsUrl);

            this.websocket.onopen = () => {
                console.log("[UnifiedStreaming] WebSocket connected");
                this.isConnected = true;
                if (this.onConnectionChange) this.onConnectionChange(true);
                resolve();
            };

            this.websocket.onmessage = (event) => {
                this.handleServerMessage(event.data);
            };

            this.websocket.onclose = () => {
                console.log("[UnifiedStreaming] WebSocket disconnected");
                this.isConnected = false;
                if (this.onConnectionChange) this.onConnectionChange(false);
            };

            this.websocket.onerror = async (error) => {
                console.error("[UnifiedStreaming] WebSocket error:", error);
                // May indicate token is invalid - trigger refresh
                await this.handleAuthenticationError();
                if (this.onError) this.onError("WebSocket connection error");
                reject(error);
            };
        });
    }

    private handleServerMessage(data: string) {
        try {
            const message = JSON.parse(data);

            // Handle server initialization
            if (message.type === "initialized") {
                console.log(
                    "🚀 Server initialized, starting audio streaming..."
                );
                this.isServerInitialized = true;

                // Now initialize audio for continuous streaming
                this.initializeAudio()
                    .then((success) => {
                        if (success) {
                            console.log(
                                "[UnifiedStreaming] Audio streaming started after server initialization"
                            );
                        } else {
                            console.error(
                                "[UnifiedStreaming] Failed to initialize audio after server initialization"
                            );
                        }
                    })
                    .catch((error) => {
                        console.error(
                            "[UnifiedStreaming] Error initializing audio:",
                            error
                        );
                    });

                return;
            }

            // Handle voice session started events from server
            if (message.type === "voice_session_started") {
                console.log("🎤 Voice session started by server:", message);

                // Dispatch event for components to handle
                window.dispatchEvent(
                    new CustomEvent("voiceSessionStarted", {
                        detail: message,
                    })
                );

                return;
            }

            // Handle reminder requests from agent tools
            if (message.type === "reminder_request") {
                this.handleReminderRequest(message);
                return;
            }

            // Handle workspace requests from agent tools
            if (message.type === "workspace_request") {
                this.handleWorkspaceRequest(message);
                return;
            }

            // Handle memory requests from agent tools
            if (message.type === "memory_request") {
                this.handleMemoryRequest(message);
                return;
            }

            // Handle MCP requests from agent tools
            if (message.type === "mcp_request") {
                this.handleMCPRequest(message);
                return;
            }

            // Handle browser automation requests from agent tools
            if (message.type === "browser") {
                this.handleBrowserAutomationRequest(message);
                return;
            }

            // Handle status-based messages
            if (message.status) {
                switch (message.status) {
                    case "close_connection":
                        console.log(
                            "🏁 [Session] Agent ended session gracefully"
                        );
                        this.stopStreaming();
                        return;

                    case "turn_complete":
                        if (this.onAgentStateChange)
                            this.onAgentStateChange("listening");
                        return;

                    case "interrupted":
                        // Clear audio queue to immediately stop playback
                        if (this.playerNode) {
                            this.playerNode.port.postMessage({ type: "clear" });
                        }
                        if (this.onAgentStateChange)
                            this.onAgentStateChange("listening");
                        return;
                }
            }

            // Handle audio from agent
            if (
                message.type === "audio" &&
                message.mime_type === "audio/pcm" &&
                message.data
            ) {
                this.playAudioFromAgent(message.data);
                if (this.onAgentStateChange)
                    this.onAgentStateChange("speaking");
            }
        } catch (error) {
            console.error(
                "[UnifiedStreaming] Error handling server message:",
                error
            );
        }
    }

    private async handleReminderRequest(message: any) {
        try {
            const { action, data, request_id } = message;

            console.log(
                "[StreamingService] Handling reminder request:",
                action,
                data
            );

            // Use the Electron API to handle the reminder request
            switch (action) {
                case "save":
                    const saveResult = await window.electron.saveReminder(data);
                    console.log(
                        "[StreamingService] Save reminder result:",
                        saveResult
                    );
                    break;

                case "list":
                    try {
                        const listResult =
                            await window.electron.getAllReminders();
                        console.log(
                            "[StreamingService] List reminders result:",
                            listResult
                        );

                        // Send response back to Python for list actions
                        if (
                            request_id &&
                            this.websocket &&
                            this.websocket.readyState === WebSocket.OPEN
                        ) {
                            const response = {
                                type: "reminder_response",
                                request_id: request_id,
                                data: listResult,
                                status: "success",
                            };
                            this.websocket.send(JSON.stringify(response));
                            console.log(
                                "[StreamingService] Sent response back to Python:",
                                response
                            );
                        }
                    } catch (listError) {
                        console.error(
                            "[StreamingService] Error getting reminders:",
                            listError
                        );

                        // Send error response back to Python
                        if (
                            request_id &&
                            this.websocket &&
                            this.websocket.readyState === WebSocket.OPEN
                        ) {
                            const errorResponse = {
                                type: "reminder_response",
                                request_id: request_id,
                                data: [],
                                status: "error",
                                message:
                                    listError instanceof Error
                                        ? listError.message
                                        : "Failed to get reminders",
                            };
                            this.websocket.send(JSON.stringify(errorResponse));
                            console.log(
                                "[StreamingService] Sent error response back to Python:",
                                errorResponse
                            );
                        }
                    }
                    break;

                case "update":
                    const updateResult = await window.electron.updateReminder(
                        data.reminder_id,
                        data.updates
                    );
                    console.log(
                        "[StreamingService] Update reminder result:",
                        updateResult
                    );
                    break;

                case "delete":
                    const deleteResult = await window.electron.deleteReminder(
                        data.reminder_id
                    );
                    console.log(
                        "[StreamingService] Delete reminder result:",
                        deleteResult
                    );
                    break;

                default:
                    console.warn(
                        "[StreamingService] Unknown reminder action:",
                        action
                    );
            }
        } catch (error) {
            console.error(
                "[StreamingService] Error handling reminder request:",
                error
            );
        }
    }

    private async handleWorkspaceRequest(message: any) {
        try {
            const { action, data, request_id } = message;

            console.log(
                "[StreamingService] Handling workspace request:",
                action,
                data
            );

            // Use the Electron API to handle the workspace request
            const result = await window.electron.handleWorkspaceRequest({
                action,
                ...data,
            });

            console.log("[StreamingService] Workspace request result:", result);

            // Send response back to Python for list-type actions
            if (
                request_id &&
                this.websocket &&
                this.websocket.readyState === WebSocket.OPEN
            ) {
                const response = {
                    type: "workspace_response",
                    request_id: request_id,
                    data: result.data || result,
                    status: result.status || "success",
                    message: result.message,
                };
                this.websocket.send(JSON.stringify(response));
                console.log(
                    "[StreamingService] Sent workspace response back to Python:",
                    response
                );
            }
        } catch (error) {
            console.error(
                "[StreamingService] Error handling workspace request:",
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
                    type: "workspace_response",
                    request_id: request_id,
                    data: null,
                    status: "error",
                    message:
                        error instanceof Error
                            ? error.message
                            : "Failed to handle workspace request",
                };
                this.websocket.send(JSON.stringify(errorResponse));
                console.log(
                    "[StreamingService] Sent workspace error response back to Python:",
                    errorResponse
                );
            }
        }
    }

    private async handleMemoryRequest(message: any) {
        try {
            const { action, data, request_id } = message;

            console.log(
                "[StreamingService] Handling memory request:",
                action,
                data
            );

            // Use the Electron API to handle the memory request
            const result = await window.electron.handleMemoryRequest({
                action,
                ...data,
            });

            console.log("[StreamingService] Memory request result:", result);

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
                    "[StreamingService] Sent memory response back to Python:",
                    response
                );
            }
        } catch (error) {
            console.error(
                "[StreamingService] Error handling memory request:",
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
                    "[StreamingService] Sent memory error response back to Python:",
                    errorResponse
                );
            }
        }
    }

    private async handleMCPRequest(message: any) {
        try {
            const { mcp_name, data, request_id } = message;

            console.log(
                "[StreamingService] Handling MCP request:",
                mcp_name,
                data
            );

            try {
                const resp = await window.electron.callMCPService({
                    mcp_name,
                    data,
                });

                console.log(
                    "[StreamingService] callMCPService response:",
                    resp
                );

                if (
                    request_id &&
                    this.websocket &&
                    this.websocket.readyState === WebSocket.OPEN
                ) {
                    const successResponse = {
                        type: "mcp_response",
                        request_id: request_id,
                        mcp_name: mcp_name,
                        data: resp || {},
                    };

                    if (resp != null) {
                        console.log("Sending message.");
                        this.websocket.send(JSON.stringify(successResponse));
                    }
                }
            } catch (callError) {
                console.error(
                    `[StreamingService] Error calling MCP ${mcp_name} via main process:`,
                    callError
                );

                if (
                    request_id &&
                    this.websocket &&
                    this.websocket.readyState === WebSocket.OPEN
                ) {
                    const errorResponse = {
                        type: "mcp_response",
                        request_id: request_id,
                        mcp_name: mcp_name,
                        data: null,
                        status: "error",
                        message:
                            callError instanceof Error
                                ? callError.message
                                : "Failed to call MCP service",
                    };
                    this.websocket.send(JSON.stringify(errorResponse));
                }
            }
        } catch (error) {
            console.error(
                "[StreamingService] Error handling MCP request:",
                error
            );

            const { request_id, mcp_name } = message;
            if (
                request_id &&
                this.websocket &&
                this.websocket.readyState === WebSocket.OPEN
            ) {
                const errorResponse = {
                    type: "mcp_response",
                    request_id: request_id,
                    mcp_name: mcp_name || "unknown",
                    data: null,
                    status: "error",
                    message:
                        error instanceof Error
                            ? error.message
                            : "Failed to handle MCP request",
                };
                this.websocket.send(JSON.stringify(errorResponse));
            }
        }
    }

    private async handleBrowserAutomationRequest(message: any) {
        try {
            const { type, action, data, request_id } = message;

            // Use the Electron API to handle the browser automation request
            const result = await window.electron.handleBrowserAutomationRequest(
                {
                    type,
                    action,
                    data,
                }
            );

            console.log(
                "[StreamingService] Browser automation request result:",
                result
            );

            // Send response back to Python
            if (
                request_id &&
                this.websocket &&
                this.websocket.readyState === WebSocket.OPEN
            ) {
                const response = {
                    type: "browser_automation_response",
                    request_id: request_id,
                    data: result.data || result,
                    status: result.status || "success",
                    message: result.message,
                };
                this.websocket.send(JSON.stringify(response));
                console.log(
                    "[StreamingService] Sent browser automation response back to Python:",
                    response
                );
            }
        } catch (error) {
            console.error(
                "[StreamingService] Error handling browser automation request:",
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
                    type: "browser_automation_response",
                    request_id: request_id,
                    data: null,
                    status: "error",
                    message:
                        error instanceof Error
                            ? error.message
                            : "Failed to handle browser automation request",
                };
                this.websocket.send(JSON.stringify(errorResponse));
                console.log(
                    "[StreamingService] Sent browser automation error response back to Python:",
                    errorResponse
                );
            }
        }
    }

    private sendAudioToServer(audioData: Int16Array) {
        if (!this.websocket || this.websocket.readyState !== WebSocket.OPEN) {
            return;
        }

        // Don't send audio if microphone is muted
        if (this.isMicrophoneMuted) {
            return;
        }

        try {
            // Convert Int16Array to base64
            const uint8Array = new Uint8Array(audioData.buffer);
            let binaryString = "";
            for (let i = 0; i < uint8Array.length; i++) {
                binaryString += String.fromCharCode(uint8Array[i]);
            }
            const base64Data = btoa(binaryString);

            // Always send as "audio" - server handles wake word vs session routing
            const message = {
                type: "audio",
                mime_type: "audio/pcm",
                data: base64Data,
            };

            this.websocket.send(JSON.stringify(message));

            // Emit audio data for visualization
            if (this.onInputAudioData) {
                const float32Data = new Float32Array(audioData.length);
                for (let i = 0; i < audioData.length; i++) {
                    float32Data[i] =
                        audioData[i] / (audioData[i] < 0 ? 0x8000 : 0x7fff);
                }
                this.onInputAudioData(float32Data);
            }
        } catch (error) {
            console.error("[StreamingService] Error sending audio:", error);
        }
    }

    private captureFrame(): void {
        if (
            !this.videoElement ||
            !this.canvas ||
            !this.websocket ||
            !this.isVideoEnabledDefault
        ) {
            return;
        }

        try {
            const ctx = this.canvas.getContext("2d");
            if (!ctx) return;

            // Draw current video frame to canvas
            ctx.drawImage(
                this.videoElement,
                0,
                0,
                this.canvas.width,
                this.canvas.height
            );

            // Convert to JPEG and get base64 data
            const base64Image = this.canvas
                .toDataURL("image/jpeg", this.jpegQuality)
                .split(",")[1];

            // Send to agent
            const message = {
                type: "video",
                mime_type: "image/jpeg",
                data: base64Image,
            };

            this.websocket.send(JSON.stringify(message));
        } catch (error) {
            console.error("[UnifiedStreaming] Frame capture failed:", error);
        }
    }

    private playAudioFromAgent(base64Data: string) {
        try {
            // Decode base64 to binary data
            const binaryData = atob(base64Data);
            const uint8Array = new Uint8Array(binaryData.length);
            for (let i = 0; i < binaryData.length; i++) {
                uint8Array[i] = binaryData.charCodeAt(i);
            }

            // Convert to Int16Array
            const int16Array = new Int16Array(uint8Array.buffer);

            // Apply volume and convert to Float32Array for playback
            const float32Data = new Float32Array(int16Array.length);
            for (let i = 0; i < int16Array.length; i++) {
                const sample =
                    int16Array[i] / (int16Array[i] < 0 ? 0x8000 : 0x7fff);
                float32Data[i] = sample * this.outputVolume;
            }

            // Send to player worklet
            if (this.playerNode) {
                this.playerNode.port.postMessage({
                    type: "audioData",
                    data: int16Array,
                });
            }

            // Emit audio data for visualization
            if (this.onOutputAudioData) {
                this.onOutputAudioData(float32Data);
            }
        } catch (error) {
            console.error("[UnifiedStreaming] Error playing audio:", error);
        }
    }

    sendToServer(type: string, data?: any) {
        if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
            try {
                const message = {
                    type: type,
                    ...data,
                };
                this.websocket.send(JSON.stringify(message));
            } catch (error) {
                console.warn(
                    "[UnifiedStreaming] Failed to send message to server:",
                    error
                );
            }
        }
    }

    // Getters
    getIsConnected(): boolean {
        return this.isConnected;
    }

    getIsInSession(): boolean {
        return this.isStreaming;
    }

    getIsStreaming(): boolean {
        return this.isStreaming;
    }

    getisVideoEnabledDefault(): boolean {
        return this.isVideoEnabledDefault;
    }

    getIsVideoStreaming(): boolean {
        return this.isVideoStreaming;
    }

    getIsMicrophoneMuted(): boolean {
        return this.isMicrophoneMuted;
    }

    getFrameCount(): number {
        return this.frameCount;
    }

    getWebSocket(): WebSocket | null {
        return this.websocket;
    }
}

export default StreamingService;
