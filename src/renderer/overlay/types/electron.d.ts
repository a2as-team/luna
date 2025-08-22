declare global {
    interface Window {
        electron: {
            // Text overlay specific methods
            hideTextOverlay: () => Promise<void>;
            showTextOverlay: (data: {
                text: string;
                position: { x: number; y: number };
            }) => Promise<void>;
            onShowTextOverlay: (
                callback: (data: {
                    text: string;
                    position: { x: number; y: number };
                }) => void
            ) => () => void; // Returns cleanup function
            onHideTextOverlay: (callback: () => void) => () => void; // Returns cleanup function

            // Automation methods
            automationReplaceText: (newText: string) => Promise<{
                success: boolean;
                error?: string;
            }>;
            automationGenerateText: (generatedText: string) => Promise<{
                success: boolean;
                error?: string;
            }>;

            // Basic electron methods
            send: (channel: string, ...args: any[]) => void;
            receive: (
                channel: string,
                func: (...args: any[]) => void
            ) => () => void;
            removeListener: (channel: string) => void;
            getAsset?: (path: string) => Promise<string>;
            getKey?: (key: string) => Promise<string>;

            // Platform info
            platform?: string;
        };
    }
}

export {};
