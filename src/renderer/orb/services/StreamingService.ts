/**
 * StreamingService - Handles both audio and video streaming to Luna AI agent
 * Combines functionality from AudioWorkletStreaming and VideoStreamingService
 * Uses direct IPC communication with main process for simplified architecture
 */

class StreamingService {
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
    private isCurrentlyPlayingAudio = false;

    // Configuration
    private readonly sampleRate = 24000;
    private readonly frameRate = 1;
    private readonly jpegQuality = 1.0;

    // Callbacks (for audio/video data monitoring)
    public onInputAudioData: ((audioData: Float32Array) => void) | null = null;
    public onOutputAudioData: ((audioData: Float32Array) => void) | null = null;
    public onVideoStateChange: ((streaming: boolean) => void) | null = null;

    constructor() {
        // Set up IPC event listeners for server communication
        this.setupServerEventListeners();
    }

    /**
     * Set up IPC event listeners for server communication
     */
    private setupServerEventListeners(): void {
        const electronAPI = window.electron as any;

        if (
            !electronAPI ||
            typeof electronAPI.onServerInitializationChanged !== "function"
        ) {
            console.warn("[StreamingService] Electron API not available");
            return;
        }

        // Server initialization - start audio and video streaming immediately
        electronAPI.onServerInitializationChanged(
            ({ initialized }: { initialized: boolean }) => {
                console.log(
                    "[StreamingService] Server initialization changed:",
                    initialized
                );
                if (initialized) {
                    console.log(
                        "🚀 Server initialized, starting audio and video streaming..."
                    );

                    // Initialize audio streaming
                    this.initializeAudio()
                        .then((audioSuccess) => {
                            if (audioSuccess) {
                                console.log(
                                    "✅ Audio streaming initialized and ready"
                                );
                            } else {
                                console.error(
                                    "❌ Failed to initialize audio streaming"
                                );
                            }

                            // Initialize video streaming if enabled by default
                            if (this.isVideoEnabledDefault) {
                                return this.setVideoEnabled(true);
                            }
                        })
                        .then(() => {
                            if (this.isVideoEnabledDefault) {
                                console.log(
                                    "✅ Video streaming initialized and ready"
                                );
                            }
                        })
                        .catch((error) => {
                            console.error(
                                "[StreamingService] Error initializing streaming:",
                                error
                            );
                        });
                }
            }
        );

        // Handle audio interruption - clear the queue immediately
        electronAPI.onStopAudioPlayback(() => {
            console.log(
                "[StreamingService] Received stop-audio-playback, clearing queue"
            );
            this.clearAudioQueue();
        });

        // Handle audio from server/agent
        electronAPI.onServerAudio((data: any) => {
            this.playAudioFromAgent(data);
        });

        electronAPI.onUnmute(() => {
            this.setMicrophoneMuted(false);
        });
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
     * Clear the audio playback queue immediately
     * Used when the agent is interrupted by the user
     */
    clearAudioQueue(): void {
        if (this.playerNode) {
            this.playerNode.port.postMessage({ type: "clear" });
            console.log(
                "[StreamingService] Audio queue cleared due to interruption"
            );
        }
    }

    /**
     * Enable/disable video streaming
     */
    async setVideoEnabled(enabled: boolean): Promise<void> {
        this.isVideoEnabledDefault = enabled;

        if (enabled) {
            await this.startVideoCapture();
        } else {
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
            // Don't re-initialize if already initialized
            if (this.audioContext && this.audioContext.state !== "closed") {
                console.log("[StreamingService] Audio already initialized");
                return true;
            }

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
            console.warn(
                "[StreamingService] Audio initialization failed:",
                error
            );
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
            console.warn(
                "[StreamingService] Video initialization failed:",
                error
            );
            return false;
        }
    }

    private async loadWorklets(): Promise<void> {
        if (!this.audioContext) throw new Error("No audio context");

        // Recorder worklet
        const recorderWorklet = `
            class RecorderProcessor extends AudioWorkletProcessor {
                constructor() {
                    super();
                    this.frameCount = 0;
                }
                
                process(inputs) {
                    const input = inputs[0];
                    if (input && input[0]) {
                        this.frameCount++;
                        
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
                    } else if (this.frameCount % 100 === 0) {
                        console.log('[RecorderProcessor] No input data at frame', this.frameCount);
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
                    this.wasPlaying = false; // Track previous state
                    
                    this.port.onmessage = (event) => {
                        if (event.data.type === 'audioData') {
                            const int16Data = event.data.data;
                            const float32Data = new Float32Array(int16Data.length);
                            
                            for (let i = 0; i < int16Data.length; i++) {
                                float32Data[i] = int16Data[i] / (int16Data[i] < 0 ? 0x8000 : 0x7fff);
                            }
                            
                            this.audioQueue.push(float32Data);
                            if (!this.isPlaying) {
                                this.isPlaying = true;
                                this.port.postMessage({ type: 'playingStateChanged', isPlaying: true });
                            }
                        } else if (event.data.type === 'clear') {
                            this.audioQueue = [];
                            this.currentBuffer = null;
                            this.currentBufferIndex = 0;
                            if (this.isPlaying) {
                                this.isPlaying = false;
                                this.port.postMessage({ type: 'playingStateChanged', isPlaying: false });
                            }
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
                    
                    // Check if playback just finished
                    if (this.audioQueue.length === 0 && 
                        (!this.currentBuffer || this.currentBufferIndex >= this.currentBuffer.length)) {
                        if (this.isPlaying) {
                            this.isPlaying = false;
                            this.port.postMessage({ type: 'playingStateChanged', isPlaying: false });
                        }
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
                // Always send audio to server (no connection checks)
                if (!this.isMicrophoneMuted) {
                    this.sendAudioToServer(event.data.data);
                } else {
                    console.log(
                        "[StreamingService] Not sending audio - muted:",
                        this.isMicrophoneMuted
                    );
                }
            }
        };

        // Create player worklet
        this.playerNode = new AudioWorkletNode(
            this.audioContext,
            "player-processor"
        );
        this.playerNode.port.onmessage = (event) => {
            if (event.data.type === "playingStateChanged") {
                this.isCurrentlyPlayingAudio = event.data.isPlaying;
            }
        };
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
            console.warn(
                "[StreamingService] Failed to start video capture:",
                error
            );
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

    private captureFrame(): void {
        if (!this.videoElement || !this.canvas) return;

        const ctx = this.canvas.getContext("2d");
        if (!ctx) return;

        try {
            // Draw current video frame to canvas
            ctx.drawImage(this.videoElement, 0, 0);

            // Convert to JPEG blob
            this.canvas.toBlob(
                (blob) => {
                    if (blob) {
                        // Convert blob to base64 and send via IPC
                        const reader = new FileReader();
                        reader.onload = () => {
                            if (typeof reader.result === "string") {
                                const base64Data = reader.result.split(",")[1];
                                this.sendVideoToServer(base64Data);
                            }
                        };
                        reader.readAsDataURL(blob);
                    }
                },
                "image/jpeg",
                this.jpegQuality
            );
        } catch (error) {
            console.error("[UnifiedStreaming] Frame capture error:", error);
        }
    }

    private playAudioFromAgent(audioData: string): void {
        if (!this.playerNode) return;

        try {
            // Decode base64 audio data
            const binaryString = atob(audioData);
            const audioBuffer = new Int16Array(binaryString.length / 2);

            for (let i = 0; i < audioBuffer.length; i++) {
                const byte1 = binaryString.charCodeAt(i * 2);
                const byte2 = binaryString.charCodeAt(i * 2 + 1);
                audioBuffer[i] = (byte2 << 8) | byte1;
            }

            // Send audio data to player worklet
            this.playerNode.port.postMessage({
                type: "audioData",
                data: audioBuffer,
            });

            if (this.onOutputAudioData) {
                const float32Data = new Float32Array(audioBuffer.length);
                for (let i = 0; i < audioBuffer.length; i++) {
                    float32Data[i] =
                        audioBuffer[i] / (audioBuffer[i] < 0 ? 0x8000 : 0x7fff);
                }
                this.onOutputAudioData(float32Data);
            }
        } catch (error) {
            console.error("[UnifiedStreaming] Error playing audio:", error);
        }
    }

    private sendAudioToServer(audioData: Int16Array): void {
        // Convert Int16Array to base64 string for transmission
        const base64Data = btoa(
            String.fromCharCode(...new Uint8Array(audioData.buffer))
        );

        window.electron.sendAudio({
            data: base64Data,
            mime_type: "audio/pcm",
        });

        // Call callback for monitoring
        if (this.onInputAudioData) {
            const float32Data = new Float32Array(audioData.length);
            for (let i = 0; i < audioData.length; i++) {
                float32Data[i] =
                    audioData[i] / (audioData[i] < 0 ? 0x8000 : 0x7fff);
            }
            this.onInputAudioData(float32Data);
        }
    }

    private sendVideoToServer(base64Data: string): void {
        window.electron.sendVideo({
            data: base64Data,
            mime_type: "image/jpeg",
        });
    }

    // State getters
    isPlayingAudio(): boolean {
        return this.isCurrentlyPlayingAudio;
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
        // WebSocket is now managed by main process
        return null;
    }
}

export default StreamingService;
