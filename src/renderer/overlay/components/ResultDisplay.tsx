import React, { useState } from "react";

interface ResultDisplayProps {
    result: string;
    action: "explain" | "chat" | "generate" | "rewrite";
    onCopy: () => void;
    onReset: () => void;
}

const ResultDisplay: React.FC<ResultDisplayProps> = ({
    result,
    action,
    onCopy,
    onReset,
}) => {
    const [isCopied, setIsCopied] = useState(false);

    const handleCopy = () => {
        onCopy();
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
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
                return "✅";
        }
    };

    const getActionLabel = () => {
        switch (action) {
            case "explain":
                return "Explanation";
            case "chat":
                return "Chat Response";
            case "generate":
                return "Generated Content";
            case "rewrite":
                return "Rewritten Text";
            default:
                return "Result";
        }
    };

    return (
        <div className="bg-gray-800/50 rounded-md border border-gray-600 animate-in slide-in-from-bottom-3 duration-300">
            <div className="flex justify-between items-center px-4 py-3 border-b border-gray-600">
                <div className="flex items-center gap-2">
                    <span className="text-lg">{getActionIcon()}</span>
                    <span className="text-gray-300 font-medium text-sm">
                        {getActionLabel()}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        className="bg-gray-700 hover:bg-gray-600 text-white w-8 h-8 rounded text-sm transition-colors flex items-center justify-center"
                        onClick={handleCopy}
                        title="Copy to clipboard"
                    >
                        {isCopied ? "✅" : "📋"}
                    </button>
                    <button
                        className="bg-gray-700 hover:bg-gray-600 text-white w-8 h-8 rounded text-sm transition-colors flex items-center justify-center"
                        onClick={onReset}
                        title="Try another action"
                    >
                        ↻
                    </button>
                </div>
            </div>

            <div className="p-4 text-gray-200 text-sm leading-relaxed max-h-64 overflow-y-auto select-text">
                {result}
            </div>

            <div className="flex justify-between items-center px-4 py-2 bg-gray-800/30 text-xs text-gray-400">
                <span>{result.length} characters</span>
                {isCopied && (
                    <span className="text-green-400 animate-in fade-in-0 duration-200">
                        Copied to clipboard!
                    </span>
                )}
            </div>
        </div>
    );
};

export default ResultDisplay;
