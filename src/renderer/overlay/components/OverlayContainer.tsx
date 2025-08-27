import React, { useState, useEffect, useRef } from "react";
import {
    TextOverlayService,
    StreamResponse,
} from "../services/TextOverlayService";

interface OverlayContainerProps {
    selectedText: string;
    overlayService: TextOverlayService;
    onClose: () => void;
}

type ActionType = "explain" | "chat" | "rewrite";
type ViewMode = "actions" | "chat" | "rewrite-prompt";

interface ChatMessage {
    role: "user" | "assistant";
    content: string;
    timestamp: Date;
}

interface OverlayState {
    mode: ViewMode;
    action: ActionType | null;
    isProcessing: boolean;
    chatMessages: ChatMessage[];
    streamingContent: string;
    rewritePrompt: string;
    error: string | null;
}

const OverlayContainer: React.FC<OverlayContainerProps> = ({
    selectedText,
    overlayService,
    onClose,
}) => {
    const [state, setState] = useState<OverlayState>({
        mode: "actions",
        action: null,
        isProcessing: false,
        chatMessages: [],
        streamingContent: "",
        rewritePrompt: "",
        error: null,
    });

    const containerRef = useRef<HTMLDivElement>(null);
    const chatInputRef = useRef<HTMLTextAreaElement>(null);
    const chatContainerRef = useRef<HTMLDivElement>(null);

    // Set up WebSocket message handler
    useEffect(() => {
        overlayService.onMessage((response: StreamResponse) => {
            if (response.type === "chunk") {
                setState((prev) => ({
                    ...prev,
                    streamingContent: prev.streamingContent + response.data,
                }));
            } else if (response.type === "complete") {
                setState((prev) => {
                    const fullContent = prev.streamingContent + response.data;

                    // For rewrite actions, close overlay when streaming is complete
                    if (prev.action === "rewrite") {
                        // Give a small delay to ensure automation completes, then close
                        setTimeout(() => onClose(), 100);
                        return {
                            ...prev,
                            isProcessing: false,
                            streamingContent: "",
                        };
                    }

                    // For chat/explain, add message to chat
                    const newMessage: ChatMessage = {
                        role: "assistant",
                        content: fullContent,
                        timestamp: new Date(),
                    };

                    return {
                        ...prev,
                        isProcessing: false,
                        chatMessages: [...prev.chatMessages, newMessage],
                        streamingContent: "",
                    };
                });
            } else if (response.type === "error") {
                setState((prev) => ({
                    ...prev,
                    isProcessing: false,
                    error: response.error || "An error occurred",
                    streamingContent: "",
                }));
            }
        });
    }, [overlayService, onClose]);

    // Cleanup when component unmounts or overlay closes
    useEffect(() => {
        return () => {
            // Clean up overlay service when component unmounts
            overlayService.cleanup();
        };
    }, [overlayService]);

    // Handle click outside to close
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target as Node)
            ) {
                onClose();
            }
        };

        const handleEscapeKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                onClose();
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleEscapeKey);

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleEscapeKey);
        };
    }, [onClose]);

    const handleAction = async (action: ActionType) => {
        if (action === "explain" || action === "chat") {
            // Switch to chat mode
            setState((prev) => {
                const initialMessages: ChatMessage[] = [];

                if (action === "explain") {
                    // Add hidden initial message for explain
                    initialMessages.push({
                        role: "user",
                        content: `Explain the following content: ${selectedText}`,
                        timestamp: new Date(),
                    });
                }

                return {
                    ...prev,
                    mode: "chat",
                    action,
                    chatMessages: initialMessages,
                    isProcessing: action === "explain", // Start processing for explain
                    error: null,
                };
            });

            // If explain, send the initial message
            if (action === "explain") {
                try {
                    await overlayService.sendTextAction(
                        "explain",
                        selectedText
                    );
                } catch (error) {
                    setState((prev) => ({
                        ...prev,
                        isProcessing: false,
                        error: "Failed to connect to AI service. Please try again.",
                    }));
                }
            }
        } else if (action === "rewrite") {
            // Switch to rewrite prompt mode
            setState((prev) => ({
                ...prev,
                mode: "rewrite-prompt",
                action,
                error: null,
            }));
        }
    };

    const handleSendChatMessage = async (message: string) => {
        if (!message.trim()) return;

        // Add user message
        const userMessage: ChatMessage = {
            role: "user",
            content: message,
            timestamp: new Date(),
        };

        setState((prev) => ({
            ...prev,
            chatMessages: [...prev.chatMessages, userMessage],
            isProcessing: true,
            error: null,
        }));

        try {
            // Send user's message as additional_prompt with selectedText as context
            await overlayService.sendTextAction("chat", selectedText, message);
        } catch (error) {
            setState((prev) => ({
                ...prev,
                isProcessing: false,
                error: "Failed to connect to AI service. Please try again.",
            }));
        }
    };

    const handleRewriteSubmit = async (customPrompt: string) => {
        setState((prev) => ({
            ...prev,
            isProcessing: true,
            action: "rewrite",
            error: null,
        }));

        try {
            await overlayService.sendTextAction(
                "rewrite",
                selectedText,
                customPrompt
            );
            // Don't close overlay immediately - wait for streaming response to complete
        } catch (error) {
            setState((prev) => ({
                ...prev,
                isProcessing: false,
                error: "Failed to connect to AI service. Please try again.",
            }));
        }
    };

    const handleReset = () => {
        setState({
            mode: "actions",
            action: null,
            isProcessing: false,
            chatMessages: [],
            streamingContent: "",
            rewritePrompt: "",
            error: null,
        });
    };

    const handleBack = () => {
        setState((prev) => ({
            ...prev,
            mode: "actions",
            action: null,
            isProcessing: false,
            error: null,
        }));
    };

    // Scroll to bottom of chat when new messages arrive
    useEffect(() => {
        if (chatContainerRef.current) {
            chatContainerRef.current.scrollTop =
                chatContainerRef.current.scrollHeight;
        }
    }, [state.chatMessages, state.streamingContent]);

    const renderActionButtons = () => (
        <div className="space-y-1.5">
            {state.isProcessing && state.action === "rewrite" ? (
                <div className="text-center py-4">
                    <div className="animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-2"></div>
                    <div className="text-white text-sm">Rewriting text...</div>
                    <div className="text-gray-400 text-xs mt-1">
                        Click outside to cancel
                    </div>
                </div>
            ) : (
                <>
                    <button
                        onClick={() => handleAction("explain")}
                        className="p-2 text-white w-full h-full rounded-[8px] bg-[rgba(252,252,252,0.04)] border border-[rgba(200,200,200,0.1)] backdrop-blur-sm items-start shadow-[rgba(255,255,255,0)] shadow-md hover:shadow-[rgba(255,255,255,0.05)] transition-all duration-300 ease-in-out group"
                    >
                        <div className="flex items-center space-x-2">
                            <div className="flex items-center w-6 h-6 bg-[rgb(252,252,252,0.04)] backdrop-blur-sm rounded-md justify-center group-hover:scale-110 transition-transform">
                                <span className="text-xs font-bold">
                                    ?
                                </span>
                            </div>
                            <span className="font-medium text-sm">
                                Explain with Luna
                            </span>
                        </div>
                    </button>

                    <button
                        onClick={() => handleAction("rewrite")}
                        className="p-2 text-white w-full h-full rounded-[8px] bg-[rgba(252,252,252,0.04)] border border-[rgba(200,200,200,0.1)] backdrop-blur-sm items-start shadow-[rgba(255,255,255,0)] shadow-md hover:shadow-[rgba(255,255,255,0.05)] transition-all duration-300 ease-in-out group"
                    >
                        <div className="flex items-center space-x-2">
                            <div className="flex items-center w-6 h-6 bg-[rgb(252,252,252,0.04)] backdrop-blur-sm rounded-md justify-center group-hover:scale-110 transition-transform">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>
                                    <path d="m15 5 4 4"/>
                                </svg>
                            </div>
                            <span className="font-medium text-sm">
                                Rewrite with Luna
                            </span>
                        </div>
                    </button>

                    <button
                        onClick={() => handleAction("chat")}
                        className="p-2 text-white w-full h-full rounded-[8px] bg-[rgba(252,252,252,0.04)] border border-[rgba(200,200,200,0.1)] backdrop-blur-sm items-start shadow-[rgba(255,255,255,0)] shadow-md hover:shadow-[rgba(255,255,255,0.05)] transition-all duration-300 ease-in-out group"
                    >
                        <div className="flex items-center space-x-2">
                            <div className="flex items-center w-6 h-6 bg-[rgb(252,252,252,0.04)] backdrop-blur-sm rounded-md justify-center group-hover:scale-110 transition-transform">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                                </svg>
                            </div>
                            <span className="font-medium text-sm">
                                Chat with Luna
                            </span>
                        </div>
                    </button>
                </>
            )}
        </div>
    );

    ////////////////////////////// CHAT AND EXPLAIN BUTOOOONNNNNSSSSSSSS ///////////////////////////////////////////

    const renderChatInterface = () => (
        <div className="flex flex-col min-h-[140px] h-full">
            <div className="flex items-center justify-between border-b border-[rgba(200,200,200,0.1)] text-xs p-1 mb-2">
                <h3 className="text-white font-medium">
                    {state.action === "explain"
                        ? "Luna Explanation"
                        : "Chat with Luna"}
                </h3>
                <button
                    onClick={handleBack}
                    className="text-gray-400 hover:text-white"
                >
                    ← Back
                </button>
            </div>

            <div
                ref={chatContainerRef}
                className={`flex-1 h-full overflow-y-auto space-y-2 mb-2 ${
                    state.action === "explain" ? "max-h-[106px]" : "max-h-[73px]"
                }`}
            >
                {state.chatMessages.map((message, index) => (
                    <div
                        key={index}
                        className={`p-2 rounded text-xs ${
                            message.role === "user"
                                ? "bg-gray-300/20 ml-4"
                                : "bg-gray-700/50 mr-4"
                        }`}
                    >
                        <div
                            className={
                                message.role === "user"
                                    ? "text-blue-100"
                                    : "text-gray-200"
                            }
                        >
                            {message.content}
                        </div>
                    </div>
                ))}

                {state.streamingContent && (
                    <div className="p-2 rounded text-xs bg-gray-700/50 mr-4">
                        <div className="text-gray-200">
                            {state.streamingContent}
                            <span className="animate-pulse">▋</span>
                        </div>
                    </div>
                )}
            </div>

            {state.action === "chat" && (
                <div className="flex">
                    <textarea
                        ref={chatInputRef}
                        className="flex-1 bg-[rgba(0,0,0,0.2)] border border-[rgba(200,200,200,0.1)] rounded px-2 py-1 text-white text-xs resize-none items-end"
                        placeholder="Ask a question or generate using text..."
                        rows={1}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                const message = e.currentTarget.value;
                                if (message.trim()) {
                                    handleSendChatMessage(message);
                                    e.currentTarget.value = "";
                                }
                            }
                        }}
                        disabled={state.isProcessing}
                    />
                    <button
                        onClick={() => {
                            if (chatInputRef.current) {
                                const message = chatInputRef.current.value;
                                if (message.trim()) {
                                    handleSendChatMessage(message);
                                    chatInputRef.current.value = "";
                                }
                            }
                        }}
                        disabled={state.isProcessing}
                        className="h-[28px] w-[28px] pb-1 bg-[rgba(255,255,255,0)] hover:bg-[rgba(255,255,255,0.1)] disabled:bg-gray-600 text-white rounded text-xs transition-colors duration-300"
                    >
                        ↑
                    </button>
                </div>
            )}

            {state.action === "explain" && (
                <div className="text-center text-gray-400 text-xs py-2">
                    {state.isProcessing
                        ? "Luna is explaining the selected text..."
                        : "Explanation complete. Click outside or press Esc to close."}
                </div>
            )}
        </div>
    );

    ////////////////////////////// REWRITE PROMPTTTT BUTOOOONNGGGGGSSSSSSSS ///////////////////////////////////////////

    const renderRewritePrompt = () => (
        <div className="flex flex-col h-full">
            <div className="flex items-center justify-between border-b border-[rgba(200,200,200,0.1)] text-xs p-1 mb-2">
                <h3 className="text-white font-medium">
                    Rewrite Style
                </h3>
                <button
                    onClick={handleBack}
                    className="text-gray-400 hover:text-white"
                >
                    ← Back
                </button>
            </div>

            <div className="flex-1">
                <textarea
                    className="w-full h-16 bg-[rgba(0,0,0,0.2)] border border-[rgba(200,200,200,0.1)] rounded px-2 py-1 text-white text-xs resize-none disabled:bg-[rgba(0,0,0,0.1)] disabled:text-[rgba(255,0,0,0.3)]"
                    placeholder="Describe how you want the text rewritten (e.g., 'make it more formal', 'simplify the language', 'make it sound more professional')..."
                    value={state.rewritePrompt}
                    onChange={(e) =>
                        setState((prev) => ({
                            ...prev,
                            rewritePrompt: e.target.value,
                        }))
                    }
                    disabled={state.isProcessing}
                />
            </div>

            <div className="flex gap-2">
                <button
                    onClick={() => handleRewriteSubmit(state.rewritePrompt)}
                    disabled={state.isProcessing || !state.rewritePrompt.trim()}
                    className="flex-1 px-3 py-2 mt-1 bg-[rgba(255,255,255,0.2)] hover:bg-[rgba(255,255,255,0.3)] disabled:bg-[rgba(255,255,255,0.05)] disabled:text-[rgba(255,255,255,0.3)] text-white rounded text-xs"
                >
                    {state.isProcessing ? "Processing..." : "Rewrite Text"}
                </button>
            </div>
        </div>
    );

    // THE CONTAINER

    return (
        <div
            className="w-full h-full bg-gradient-to-br from-[#2b2e32f8] to-[#333346f8] rounded-xl shadow-lg p-2"
            ref={containerRef}
        >
            <div className="">
                {state.error && (
                    <div className="mb-2 p-2 bg-red-600/20 border border-[rgba(200,200,200,0.1)] rounded text-red-200 text-xs">
                    {state.error}
                    </div>
                )}
                {state.mode === "actions" && renderActionButtons()}
                {state.mode === "chat" && renderChatInterface()}
                {state.mode === "rewrite-prompt" && renderRewritePrompt()}
            </div>
        </div>
    );


};

export default OverlayContainer;
