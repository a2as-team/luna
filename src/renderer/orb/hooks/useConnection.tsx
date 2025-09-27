import { useState, useRef, useEffect, useCallback } from "react";
import StreamingService from "../services/StreamingService";

export interface ConnectionState {
    isSpeaking: boolean;
    isMuted: boolean;
    isSharingScreen: boolean;
    audioData: Float32Array | null;
    isConnectedToSession: boolean;
}

interface UseConnectionReturn {
    connectionState: ConnectionState;
    toggleMute: () => void;
    toggleScreenShare: () => Promise<void>;
    stopSession: () => Promise<void>;
}

export const useConnection = (): UseConnectionReturn => {
    const [connectionState, setConnectionState] = useState<ConnectionState>({
        isSpeaking: false,
        isMuted: false,
        isSharingScreen: true, // TODO: Make this dynamic based on user configuration
        audioData: null,
        isConnectedToSession: false,
    });

    const streamingRef = useRef<StreamingService | null>(null);

    useEffect(() => {
        // StreamingService handles audio/video streaming only
        streamingRef.current = new StreamingService();

        // Handle audio data for visualization
        streamingRef.current.onOutputAudioData = (audioData: Float32Array) => {
            setConnectionState((prev) => ({
                ...prev,
                audioData,
            }));
        };

        // Poll for speaking state based on audio playback
        const pollSpeakingState = () => {
            if (streamingRef.current) {
                const isSpeaking = streamingRef.current.isPlayingAudio();
                setConnectionState((prev) => {
                    if (prev.isSpeaking !== isSpeaking) {
                        return {
                            ...prev,
                            isSpeaking,
                        };
                    }
                    return prev;
                });
            }
        };

        // Poll every 100ms for speaking state changes
        const speakingStateInterval = setInterval(pollSpeakingState, 100);

        // Listen for voice session events from main process using orb preload methods
        const electronAPI = (window as any).electron;
        if (electronAPI) {
            // Use the available event listener methods from orb preload
            electronAPI.onServerInitializationChanged?.((data: any) => {
                if (data.initialized) {
                    setConnectionState((prev) => ({
                        ...prev,
                        isConnectedToSession: true,
                    }));
                } else {
                    setConnectionState((prev) => ({
                        ...prev,
                        isConnectedToSession: false,
                    }));
                }
            });
        }

        return () => {
            clearInterval(speakingStateInterval);
        };
    }, []);

    const toggleMute = (): void => {
        const newMutedState = !connectionState.isMuted;

        setConnectionState((prev) => ({
            ...prev,
            isMuted: newMutedState,
        }));

        if (streamingRef.current) {
            streamingRef.current.setMicrophoneMuted(newMutedState);
        }
    };

    const toggleScreenShare = async (): Promise<void> => {
        if (!streamingRef.current) {
            throw new Error("Streaming service not initialized");
        }

        const newState = !connectionState.isSharingScreen;

        setConnectionState((prev) => ({
            ...prev,
            isSharingScreen: newState,
        }));

        await streamingRef.current.setVideoEnabled(newState);
    };

    const stopSession = useCallback(async () => {
        // StreamingService is now simplified - no session management needed
        console.log(
            "[useConnection] Session stop requested - handled by main process"
        );
    }, []);

    return {
        connectionState,
        toggleMute,
        toggleScreenShare,
        stopSession,
    };
};
