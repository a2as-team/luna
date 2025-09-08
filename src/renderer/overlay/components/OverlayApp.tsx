import React, { useEffect, useState } from "react";
import OverlayContainer from "./OverlayContainer";
import StreamingService from "../services/StreamingService";
import { AuthService } from "../../main/services/AuthService";

interface OverlayAppProps {}

const OverlayApp: React.FC<OverlayAppProps> = () => {
    const [selectedText, setSelectedText] = useState<string>("");
    const [isVisible, setIsVisible] = useState<boolean>(false);
    const [position, setPosition] = useState<{ x: number; y: number }>({
        x: 0,
        y: 0,
    });

    const [overlayService] = useState(() => {
        const authService = new AuthService();

        const handleAuthenticationRequired = async (): Promise<void> => {
            try {
                await authService.refreshToken();
            } catch (error) {
                console.error("Token refresh failed:", error);
                throw error;
            }
        };

        return new StreamingService(authService, handleAuthenticationRequired);
    });

    useEffect(() => {
        const handleShowOverlay = (data: {
            text: string;
            position: { x: number; y: number };
        }) => {
            setSelectedText(data.text);
            setPosition(data.position);
            setIsVisible(true);
        };

        const handleHideOverlay = () => {
            setIsVisible(false);
            setSelectedText("");
        };

        const handleCleanupOverlay = async () => {
            await overlayService.cleanup();
        };

        if (window.electron) {
            const electronAPI = window.electron as any;

            const unsubscribeShow = electronAPI.receive(
                "show-text-overlay",
                handleShowOverlay
            );
            const unsubscribeHide = electronAPI.receive(
                "hide-text-overlay",
                handleHideOverlay
            );
            const unsubscribeCleanup = electronAPI.receive(
                "cleanup-text-overlay",
                handleCleanupOverlay
            );

            return () => {
                if (typeof unsubscribeShow === "function") unsubscribeShow();
                if (typeof unsubscribeHide === "function") unsubscribeHide();
                if (typeof unsubscribeCleanup === "function")
                    unsubscribeCleanup();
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
        if (window.electron) {
            (window.electron as any).invoke?.("hide-text-overlay");
        }
    };

    if (!isVisible || !selectedText) {
        return null;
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
