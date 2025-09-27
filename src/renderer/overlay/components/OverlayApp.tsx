import React, { useEffect, useState } from "react";
import OverlayContainer from "./OverlayContainer";
import StreamingService from "../services/StreamingService";

interface OverlayAppProps {}

const OverlayApp: React.FC<OverlayAppProps> = () => {
    const [selectedText, setSelectedText] = useState<string>("");
    const [isVisible, setIsVisible] = useState<boolean>(false);
    const [debugMode] = useState<boolean>(true); // Enable debug mode for testing

    console.log("OverlayApp render:", { isVisible, selectedText, debugMode });

    const [overlayService] = useState(() => {
        return new StreamingService();
    });

    useEffect(() => {
        const handleShowOverlay = (data: { text: string }) => {
            console.log("Received show-overlay event:", data);
            setSelectedText(data.text);
            setIsVisible(true);
        };

        const handleHideOverlay = () => {
            console.log("Received hide-overlay event");
            setIsVisible(false);
            setSelectedText("");
        };

        // Overlay window only has basic text communication - remove cleanup functionality
        // since it's not supported in the preload

        if (window.electron) {
            const electronAPI = window.electron;
            console.log("Setting up overlay event listeners");

            // Set up overlay-specific event listeners
            electronAPI.onShowTextOverlay((data: any) => {
                console.log("Received show-text-overlay event:", data);
                handleShowOverlay(data);
            });

            electronAPI.onHideTextOverlay(() => {
                console.log("Received hide-text-overlay event");
                handleHideOverlay();
            });

            electronAPI.onCleanupTextOverlay(() => {
                console.log("Received cleanup-text-overlay event");
                handleHideOverlay();
            });

            // Add debug mode test data
            if (debugMode) {
                console.log(
                    "Debug mode enabled - showing test overlay in 2 seconds"
                );
                setTimeout(() => {
                    handleShowOverlay({
                        text: "Debug: This is a test overlay to verify rendering works",
                    });
                }, 2000);
            }

            return () => {
                electronAPI.removeServerTextListener((data: any) => {
                    // Cleanup listener
                });
                overlayService.disconnect();
            };
        } else {
            return () => {
                overlayService.disconnect();
            };
        }
    }, [overlayService]);

    const handleClose = async () => {
        setIsVisible(false);
        setSelectedText("");
        await overlayService.cleanup();
        // Overlay window only has sendText available - use that for close signal
        window.electron.sendText("close-overlay");
    };

    if (!isVisible || !selectedText) {
        if (debugMode) {
            console.log("Not rendering overlay - conditions not met:", {
                isVisible,
                selectedText,
            });
        }
        return (
            <div
                style={{
                    position: "fixed",
                    top: 10,
                    left: 10,
                    padding: "10px",
                    background: "rgba(0,0,0,0.8)",
                    color: "white",
                    borderRadius: "4px",
                    fontSize: "12px",
                    zIndex: 9999,
                }}
            >
                Overlay Debug: {debugMode ? "Waiting for content..." : "Hidden"}
                <br />
                isVisible: {isVisible.toString()}
                <br />
                selectedText: {selectedText || "empty"}
            </div>
        );
    }

    return (
        <OverlayContainer
            selectedText={selectedText}
            overlayService={overlayService}
            onClose={handleClose}
        />
    );
};

export default OverlayApp;
