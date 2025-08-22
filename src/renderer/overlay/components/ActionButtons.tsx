import React from "react";

interface ActionButtonsProps {
    onAction: (action: "explain" | "chat" | "generate" | "rewrite") => void;
    onClose: () => void;
}

const ActionButtons: React.FC<ActionButtonsProps> = ({ onAction, onClose }) => {
    return (
        <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
                <button
                    className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2"
                    onClick={() => onAction("explain")}
                    title="Get a clear explanation of this text"
                >
                    <span className="text-base">💡</span>
                    <span>Explain</span>
                </button>

                <button
                    className="bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2"
                    onClick={() => onAction("chat")}
                    title="Start a conversation about this text"
                >
                    <span className="text-base">💬</span>
                    <span>Chat</span>
                </button>

                <button
                    className="bg-purple-600 hover:bg-purple-700 text-white px-3 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2"
                    onClick={() => onAction("generate")}
                    title="Continue or extend this text"
                >
                    <span className="text-base">✨</span>
                    <span>Generate</span>
                </button>

                <button
                    className="bg-orange-600 hover:bg-orange-700 text-white px-3 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2"
                    onClick={() => onAction("rewrite")}
                    title="Improve and polish this text"
                >
                    <span className="text-base">✏️</span>
                    <span>Rewrite</span>
                </button>
            </div>

            <div className="flex justify-end">
                <button
                    className="bg-gray-600 hover:bg-gray-700 text-white w-8 h-8 rounded-full text-sm font-medium transition-colors flex items-center justify-center"
                    onClick={onClose}
                    title="Close overlay"
                >
                    ✕
                </button>
            </div>
        </div>
    );
};

export default ActionButtons;
