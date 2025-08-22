import React from "react";
import { useState, useRef, useEffect } from "react";
import { gsap } from "gsap";import useKeywordDetection from "../hooks/useKeywordDetection";
import { useConnection } from "../hooks/useConnection";
import { useKey } from "../hooks/useAssets";
import AudioOrb from "./AudioOrb";

const OrbContainer: React.FC = () => {
    const { key: accessKey } = useKey("picovoice");
    const { keywordDetection } = useKeywordDetection(accessKey);
    const {
        connectionState,
        startListening,
        stopListening,
        toggleMute,
        toggleScreenShare,
        sendMessage,
    } = useConnection();

    const { isSpeaking, isMuted, isSharingScreen, audioData, isConnected } =
        connectionState;

    useEffect(() => {
        const handleWakeWord = async () => {
            if (keywordDetection && !isConnected) {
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
                // Check if we already have an active WebSocket session
                if (isConnected) {
                    console.log(
                        "📡 Session already active, sending reminder to existing session"
                    );

                    // Send the reminder message to the existing session via send_content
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
    }, [isConnected, startListening, sendMessage]);

    const stopSession = async () => {
        try {
            sendMessage("stop_session");
            await stopListening();
            window.electron.send("hide-orb");
        } catch (err) {
            console.error("Failed to stop session:", err);
        }
    };

    return (
        <div className="orb-container">
            <div style={{ marginBottom: "10px", fontSize: "12px" }}>
                <div>Speaking: {isSpeaking ? "🗣️ Yes" : "⚪ No"}</div>
                <div>Microphone: {isMuted ? "🔇 Muted" : "🎤 Active"}</div>
                <div>Screen Share: {isSharingScreen ? "📹 On" : "📵 Off"}</div>
            </div>

            <AudioOrb
                color="rgb(150, 50, 255)"
                isSpeaking={isSpeaking}
                isMuted={isMuted}
                isSharingScreen={isSharingScreen}
                audioData={audioData}
                onDeactivate={stopSession}
                onMute={toggleMute}
                onScreenShare={toggleScreenShare}
            />

            {/* Manual controls for testing */}
            <div style={{ marginTop: "10px" }}>
                <button
                    onClick={stopSession}
                    style={{
                        padding: "4px 8px",
                        margin: "2px",
                        background: "red",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: "pointer",
                        fontSize: "10px",
                    }}
                >
                    Stop Session
                </button>

                <button
                    onClick={toggleMute}
                    style={{
                        padding: "4px 8px",
                        margin: "2px",
                        background: isMuted ? "orange" : "green",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: "pointer",
                        fontSize: "10px",
                    }}
                >
                    {isMuted ? "Unmute" : "Mute"}
                </button>

                <button
                    onClick={toggleScreenShare}
                    style={{
                        padding: "4px 8px",
                        margin: "2px",
                        background: isSharingScreen ? "blue" : "gray",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: "pointer",
                        fontSize: "10px",
                    }}
                >
                    {isSharingScreen
                        ? "Stop Screen Share"
                        : "Start Screen Share"}
                </button>
            </div>
        </div>
    );
};

export default OrbContainer;
