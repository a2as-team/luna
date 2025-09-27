import React, { use } from "react";
import { useState, useRef, useEffect } from "react";
import { useConnection } from "../hooks/useConnection";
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

    const { connectionState, toggleMute, toggleScreenShare, stopSession } =
        useConnection();

    const {
        isSpeaking,
        isMuted,
        isSharingScreen,
        audioData,
        isConnectedToSession,
    } = connectionState;

    useEffect(() => {
        if (isConnectedToSession) {
            console.log(
                "🟢 Session connected - orb visible (window managed by main process)"
            );
        } else {
            console.log(
                "🔴 Session disconnected - orb hidden (window managed by main process)"
            );
        }
        // Show/hide functionality not available in orb preload - handled by main process
    }, [isConnectedToSession]);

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
