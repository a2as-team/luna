import { useState, useEffect } from "react";

export interface UseMainConnectionReturn {
    isServerInitialized: boolean;
}

/**
 * Main window connection hook - listens to connection state from main process
 * Used by home page to determine when it's safe to load
 */
export const useConnection = (): UseMainConnectionReturn => {
    const [isServerInitialized, setIsServerInitialized] = useState<boolean>(false);

    useEffect(() => {
        const electronAPI = window.electron;

        const handleServerInitializationChange = ({initialized}: { initialized: boolean; }) => {
            console.log(
                "[MainWindow] Server initialization state changed:",
                initialized
            );

            setIsServerInitialized(initialized);
        };

        electronAPI.onServerInitializationChanged(
            handleServerInitializationChange
        );


        // Cleanup function (no explicit cleanup needed for electron IPC)
        return () => {
            electronAPI.removeServerInitializationChangedListener(
                handleServerInitializationChange
            );
        };
        
    }, []);

    return { isServerInitialized };
};
