import React from "react";
import { useState, useRef, useEffect } from "react";
import { gsap } from "gsap";
import useKeywordDetection from "../hooks/useKeywordDetection";
import { useConnection } from "../hooks/useConnection";
import { useKey } from "../hooks/useAssets";
import AudioOrb from "./AudioOrb";

// Utility function to convert hex to RGBA
const hexToRgba = (hex: string, alpha: number = 1): string => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!result) return `rgba(255, 255, 255, ${alpha})`;

    const r = parseInt(result[1], 16);
    const g = parseInt(result[2], 16);
    const b = parseInt(result[3], 16);

    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const OrbContainer: React.FC = () => {
    const { key: accessKey } = useKey("picovoice");
    const { keywordDetection } = useKeywordDetection(accessKey);

    // State for orb colors - initialize with localStorage values immediately
    const [orbColors, setOrbColors] = useState(() => {
        const primary =
            localStorage.getItem("luna-orb-primary-color") || "#8862E3";
        const secondary =
            localStorage.getItem("luna-orb-secondary-color") || "#ff00ff";
        const tertiary =
            localStorage.getItem("luna-orb-tertiary-color") || "#00ffff";

        console.log("🎨 Orb colors loaded from localStorage:", {
            primary,
            secondary,
            tertiary,
        });

        return {
            primary,
            secondary,
            tertiary,
        };
    });

    // Listen for color changes from other windows/contexts
    useEffect(() => {
        // Listen for storage changes to update colors in real-time
        const handleStorageChange = (e: StorageEvent) => {
            console.log("🔄 Storage change detected:", e.key, e.newValue);
            if (e.key === "luna-orb-primary-color" && e.newValue) {
                setOrbColors((prev) => ({ ...prev, primary: e.newValue! }));
            } else if (e.key === "luna-orb-secondary-color" && e.newValue) {
                setOrbColors((prev) => ({ ...prev, secondary: e.newValue! }));
            } else if (e.key === "luna-orb-tertiary-color" && e.newValue) {
                setOrbColors((prev) => ({ ...prev, tertiary: e.newValue! }));
            }
        };

        // Listen for custom events (for same-window updates)
        const handleCustomColorChange = (e: CustomEvent) => {
            console.log("🎨 Custom color change detected:", e.detail);
            const { type, color } = e.detail;
            if (type === "primary") {
                setOrbColors((prev) => ({ ...prev, primary: color }));
            } else if (type === "secondary") {
                setOrbColors((prev) => ({ ...prev, secondary: color }));
            } else if (type === "tertiary") {
                setOrbColors((prev) => ({ ...prev, tertiary: color }));
            }
        };

        window.addEventListener("storage", handleStorageChange);
        window.addEventListener(
            "luna-orb-colors-changed",
            handleCustomColorChange as EventListener
        );

        return () => {
            window.removeEventListener("storage", handleStorageChange);
            window.removeEventListener(
                "luna-orb-colors-changed",
                handleCustomColorChange as EventListener
            );
        };
    }, []);

    const {
        connectionState,
        startListening,
        stopListening,
        toggleMute,
        toggleScreenShare,
        sendMessage,
        retryConnection,
        disconnect,
    } = useConnection();

    const {
        isSpeaking,
        isMuted,
        isSharingScreen,
        audioData,
        isConnected,
        isConnectedToSession,
    } = connectionState;

    useEffect(() => {
        const handleWakeWord = async () => {
            if (keywordDetection && !isConnectedToSession) {
                console.log("🎤 Wake word detected");

                try {
                    await startListening();
                    window.electron.send("show-orb");
                } catch (err) {
                    console.error("❌ Failed to start session:", err);
                }
            }
        };

        handleWakeWord();
    }, [keywordDetection]);

    // Handle proactive session triggers from main process
    useEffect(() => {
        const handleProactiveSession = async (data: any) => {
            console.log("🔔 Proactive session triggered:", data);

            try {
                // Check if we already have an active streaming session
                if (isConnectedToSession) {
                    console.log(
                        "📡 Session already active, sending reminder to existing session"
                    );

                    sendMessage("text_content", {
                        content: data.initialMessage,
                    });
                    // Orb is already visible, no need to show it again
                } else {
                    console.log(
                        "🚀 No active session, starting new session with reminder"
                    );

                    // Show orb window since we're starting a new session
                    window.electron.send("show-orb");

                    // Start a new streaming session with the initial message
                    await startListening(data.initialMessage);
                }

                console.log("✅ Proactive session handled successfully");
            } catch (err) {
                console.error("❌ Failed to handle proactive session:", err);
            }
        };

        // Listen for proactive session events from main process
        const cleanup = window.electron.receive(
            "start-proactive-session",
            handleProactiveSession
        );

        return cleanup;
    }, [isConnectedToSession, startListening, sendMessage]);

    // Handle authentication success events to retry server connection
    useEffect(() => {
        const handleAuthSuccess = async () => {
            console.log(
                "🔐 Authentication success detected, retrying server connection..."
            );
            await retryConnection();
        };

        // Listen for authentication success events from main process
        const cleanup = window.electron.receive(
            "auth-success",
            handleAuthSuccess
        );

        return cleanup;
    }, [retryConnection]);

    // Handle logout events to disconnect from server
    useEffect(() => {
        const handleLogout = async () => {
            console.log("🔒 Logout detected, disconnecting from server...");
            await disconnect();
        };

        // Listen for logout events from main process
        const cleanup = window.electron.receive("auth-logout", handleLogout);

        return cleanup;
    }, [disconnect]);

    const stopSession = async () => {
        try {
            sendMessage("stop_voice_session");
            await stopListening();
            window.electron.send("hide-orb");
        } catch (err) {
            console.error("Failed to stop session:", err);
        }
    };

    return (
        <div className="orb-container">
            <AudioOrb
                color1={hexToRgba(orbColors.primary, 1)}
                color2={hexToRgba(orbColors.secondary, 1)}
                color3={hexToRgba(orbColors.tertiary, 1)}
                isSpeaking={isSpeaking}
                isMuted={isMuted}
                isSharingScreen={isSharingScreen}
                audioData={audioData}
                onDeactivate={stopSession}
                onMute={toggleMute}
                onScreenShare={toggleScreenShare}
            />
        </div>
    );
};

export default OrbContainer;
