import { useState, useEffect } from "react";

export interface UseMainConnectionReturn {
    isServerInitialized: boolean;
}

/**
 * Main window connection hook - listens to connection state from main process
 * Used by home page to determine when it's safe to load
 */
export const useConnection = (): UseMainConnectionReturn => {
    const [isServerInitialized, setIsServerInitialized] =
        useState<boolean>(false);

    useEffect(() => {
        const electronAPI = window.electron;

        const handleServerInitializationChange = ({
            initialized,
        }: {
            initialized: boolean;
        }) => {
            console.log(
                "[MainWindow] Server initialization state changed:",
                initialized
            );

            setIsServerInitialized(initialized);
        };

        electronAPI.onServerInitializationChanged(
            handleServerInitializationChange
        );

        (async () => {
            try {
                const result =
                    await electronAPI.getServerInitializationState?.();

                if (result && typeof result.initialized === "boolean") {
                    setIsServerInitialized(result.initialized);
                }
            } catch (error) {
                console.error(
                    "[MainWindow] Failed to fetch server initialization state:",
                    error
                );
            }
        })();

        // Cleanup function (no explicit cleanup needed for electron IPC)
        return () => {
            electronAPI.removeServerInitializationChangedListener(
                handleServerInitializationChange
            );
        };
    }, []);

    return { isServerInitialized };
};
