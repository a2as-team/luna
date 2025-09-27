import React, { useState, useEffect, useRef } from "react";
import StreamingService, { StreamResponse } from "../services/StreamingService";

interface OverlayContainerProps {
    selectedText: string;
    overlayService: StreamingService;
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
        overlayService.onMessage(
            (response: StreamResponse) => {
                const currentAction = state.action;
                console.log("Received response:", response.data, currentAction);

                // Handle different session types
                if (currentAction === "rewrite") {
                    // For rewrite: replace text and close overlay
                    overlayService.replaceText(response.data);
                    // Close overlay after a short delay to ensure automation completes
                    setTimeout(() => onClose(), 500);
                    
                    return;
                } else if (currentAction === "explain") {
                    // For explain: show response directly, hide user query for seamless experience
                    const assistantMessage: ChatMessage = {
                        role: "assistant",
                        content: response.data,
                        timestamp: new Date(),
                    };

                    setState((prev) => ({
                        ...prev,
                        isProcessing: false,
                        chatMessages: [assistantMessage], // Replace any existing messages to hide user query
                        streamingContent: "",
                    }));
                } else if (currentAction === "chat") {
                    // For chat: add assistant message to chat history
                    const assistantMessage: ChatMessage = {
                        role: "assistant",
                        content: response.data,
                        timestamp: new Date(),
                    };

                    setState((prev) => ({
                        ...prev,
                        isProcessing: false,
                        chatMessages: [
                            ...prev.chatMessages,
                            assistantMessage,
                        ],
                        streamingContent: "",
                    }));
                }
            }
        );
    }, [overlayService, onClose, state.action]);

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
        if (action === "explain") {
            // Switch to chat mode for explain with no initial messages (seamless experience)
            setState((prev) => ({
                ...prev,
                mode: "chat",
                action,
                chatMessages: [], // No initial messages for seamless experience
                isProcessing: true,
                error: null,
            }));

            try {
                // Start text session with explain type, empty user_query for explain
                await overlayService.startTextSession(
                    "explain",
                    selectedText,
                    ""
                );
            } catch (error) {
                setState((prev) => ({
                    ...prev,
                    isProcessing: false,
                    error: "Failed to connect to AI service. Please try again.",
                }));
            }
        } else if (action === "chat") {
            // Switch to chat mode without processing
            setState((prev) => ({
                ...prev,
                mode: "chat",
                action,
                chatMessages: [],
                isProcessing: false,
                error: null,
            }));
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
            // Check if this is the first message in chat mode
            if (state.action === "chat" && state.chatMessages.length === 0) {
                // First message: start text session with chat type
                await overlayService.startTextSession(
                    "chat",
                    selectedText,
                    message
                );
            } else {
                // Subsequent messages: use sendText
                await overlayService.sendText(message);
            }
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
            // Start text session with rewrite type and custom prompt as user_query
            await overlayService.startTextSession(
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
    }, [state.chatMessages, state.isProcessing]);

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
                                <span className="text-xs font-bold">?</span>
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
                                <svg
                                    width="12"
                                    height="12"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="white"
                                    strokeWidth="1.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                                    <path d="m15 5 4 4" />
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
                                <svg
                                    width="12"
                                    height="12"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="white"
                                    strokeWidth="1.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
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
                    state.action === "explain"
                        ? "max-h-[106px]"
                        : "max-h-[73px]"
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

                {state.isProcessing && (
                    <div className="p-2 rounded text-xs bg-gray-700/50 mr-4">
                        <div className="text-gray-200">
                            Luna is thinking...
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
                        placeholder="Ask a question about the selected text..."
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
                <h3 className="text-white font-medium">Rewrite Style</h3>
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
