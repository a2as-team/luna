import React from "react";

interface TextPreviewProps {
    text: string;
}

const TextPreview: React.FC<TextPreviewProps> = ({ text }) => {
    // Truncate very long text for preview
    const displayText =
        text.length > 200 ? text.substring(0, 200) + "..." : text;

    return (
        <div className="bg-gray-800/50 rounded-md p-3 border border-gray-600">
            <div className="flex justify-between items-center mb-2">
                <span className="text-gray-300 text-xs font-medium uppercase tracking-wider">
                    Selected Text
                </span>
                <span className="text-gray-400 text-xs">
                    {text.length} chars
                </span>
            </div>
            <div className="text-gray-200 text-sm leading-relaxed select-text">
                {displayText}
            </div>
        </div>
    );
};

export default TextPreview;
