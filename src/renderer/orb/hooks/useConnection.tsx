import { useState, useRef, useEffect } from "react";
import StreamingService from "../services/StreamingService";
import { AuthService } from "../../main/services/AuthService";

export interface ConnectionState {
    isSpeaking: boolean;
    isMuted: boolean;
    isSharingScreen: boolean;
    audioData: Float32Array | null;
    isConnected: boolean;
}

interface UseConnectionReturn {
    connectionState: ConnectionState;
    startListening: (initialMessage?: string) => Promise<void>;
    stopListening: () => Promise<void>;
    toggleMute: () => void;
    toggleScreenShare: () => Promise<void>;
    sendMessage: (type: string, data?: any) => void;
}

export const useConnection = (): UseConnectionReturn => {
    const [connectionState, setConnectionState] = useState<ConnectionState>({
        isSpeaking: false,
        isMuted: false,
        isSharingScreen: true, // TODO: Make this dynamic based on user configuration
        audioData: null,
        isConnected: false,
    });

    const streamingRef = useRef<StreamingService | null>(null);
    const authServiceRef = useRef<AuthService | null>(null);

    useEffect(() => {
        // Initialize AuthService if not already done
        if (!authServiceRef.current) {
            authServiceRef.current = new AuthService();
        }

        const handleAuthenticationRequired = async (): Promise<void> => {
            // Try to refresh the token
            if (authServiceRef.current) {
                try {
                    await authServiceRef.current.refreshToken();
                } catch (error) {
                    console.error("Token refresh failed:", error);
                    throw error;
                }
            }
        };

        streamingRef.current = new StreamingService(
            authServiceRef.current,
            handleAuthenticationRequired
        );

        // Handle agent speaking state changes
        streamingRef.current.onAgentStateChange = (
            state: "listening" | "processing" | "speaking"
        ) => {
            setConnectionState((prev) => ({
                ...prev,
                isSpeaking: state === "speaking",
            }));
        };

        // Handle audio data for visualization
        streamingRef.current.onOutputAudioData = (audioData: Float32Array) => {
            setConnectionState((prev) => ({
                ...prev,
                audioData,
            }));
        };

        // Handle connection state changes
        streamingRef.current.onConnectionChange = (connected: boolean) => {
            setConnectionState((prev) => ({
                ...prev,
                isConnected: connected,
            }));
        };

        // Error handling - stop everything on error
        streamingRef.current.onError = (error: string) => {
            console.error("Streaming error:", error);
            // Reset to default state on error
            setConnectionState({
                isSpeaking: false,
                isMuted: false,
                isSharingScreen: true, // TODO: Make this dynamic based on user configuration
                audioData: null,
                isConnected: false,
            });
        };

        // Connect to server on initialization
        const connectToServer = async () => {
            try {
                console.log(
                    "[useConnection] Connecting to server on app launch..."
                );
                await streamingRef.current!.connect();
                console.log("[useConnection] Successfully connected to server");
            } catch (error) {
                console.error(
                    "[useConnection] Failed to connect to server:",
                    error
                );
                // Don't throw error here, let wake word detection handle connection retry
            }
        };

        connectToServer();

        return () => {
            streamingRef.current?.stopStreaming();
            streamingRef.current?.disconnect();
        };
    }, []);

    const startListening = async (initialMessage?: string): Promise<void> => {
        if (!streamingRef.current) {
            throw new Error("Streaming service not initialized");
        }

        // If not connected, try to connect first
        if (!streamingRef.current.getIsConnected()) {
            console.log(
                "[useConnection] Not connected, attempting to connect..."
            );
            try {
                await streamingRef.current.connect();
            } catch (error) {
                console.error(
                    "[useConnection] Failed to connect before starting session:",
                    error
                );
                throw error;
            }
        }

        await streamingRef.current.startStreaming(initialMessage);

        // Reset states when starting a new session
        setConnectionState((prev) => ({
            ...prev,
            isSpeaking: false,
            isMuted: false, // Default to unmuted when session starts
            isConnected: true,
        }));
    };

    const stopListening = async (): Promise<void> => {
        if (!streamingRef.current) {
            throw new Error("Streaming service not initialized");
        }

        await streamingRef.current.stopStreaming();

        // Reset all states when stopping
        setConnectionState({
            isSpeaking: false,
            isMuted: false,
            isSharingScreen: true, // TODO: Make this dynamic based on user configuration
            audioData: null,
            isConnected: false,
        });
    };

    const toggleMute = (): void => {
        setConnectionState((prev) => ({
            ...prev,
            isMuted: !prev.isMuted,
        }));

        if (streamingRef.current) {
            streamingRef.current.setMicrophoneMuted(!connectionState.isMuted);
        }
    };

    const toggleScreenShare = async (): Promise<void> => {
        if (!streamingRef.current) {
            throw new Error("Streaming service not initialized");
        }

        const newState = !connectionState.isSharingScreen;
        await streamingRef.current.setVideoEnabled(newState);
        setConnectionState((prev) => ({
            ...prev,
            isSharingScreen: newState,
        }));
    };

    const sendMessage = (type: string, data?: any) => {
        if (!streamingRef.current) {
            throw new Error("Streaming service not initialized");
        }

        streamingRef.current.sendToServer(type, data);
    };

    return {
        connectionState,
        startListening,
        stopListening,
        toggleMute,
        toggleScreenShare,
        sendMessage,
    };
};
