import React from "react";

interface LoadingSpinnerProps {
    action: "explain" | "chat" | "generate" | "rewrite" | null;
}

const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ action }) => {
    const getActionText = () => {
        switch (action) {
            case "explain":
                return "Explaining text...";
            case "chat":
                return "Starting conversation...";
            case "generate":
                return "Generating content...";
            case "rewrite":
                return "Rewriting text...";
            default:
                return "Processing...";
        }
    };

    const getActionIcon = () => {
        switch (action) {
            case "explain":
                return "💡";
            case "chat":
                return "💬";
            case "generate":
                return "✨";
            case "rewrite":
                return "✏️";
            default:
                return "⚡";
        }
    };

    return (
        <div className="bg-gray-800/50 rounded-md p-4 animate-in slide-in-from-bottom-3 duration-300">
            <div className="flex items-center gap-3">
                <div className="relative w-6 h-6">
                    <div className="absolute inset-0 border-2 border-blue-500/30 rounded-full"></div>
                    <div className="absolute inset-0 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                </div>
                <div className="flex items-center gap-2">
                    <span className="text-lg">{getActionIcon()}</span>
                    <span className="text-gray-300 text-sm">
                        {getActionText()}
                    </span>
                </div>
            </div>
        </div>
    );
};

export default LoadingSpinner;
