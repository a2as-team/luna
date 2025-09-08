import React, { useState, useEffect } from "react";
import { Button } from "../components/main/Button";

interface MemoryPageProps {
    goBack: () => void;
}

// Local type definitions matching global electron.d.ts types
interface Memory {
    id: string;
    memory: string;
    confidence: number;
    created_at: string;
    last_updated: string;
}

interface MemoryStats {
    total: number;
    averageConfidence: number;
    highConfidenceCount: number;
    lowConfidenceCount: number;
    executionCount: number;
    uniqueToolsUsed: number;
    topTools: Record<string, number>;
    lastAnalysis: string | null;
    analysisInProgress: boolean;
    memories: Memory[];
}

const MemoryPage: React.FC<MemoryPageProps> = ({ goBack }) => {
    const [memories, setMemories] = useState<Memory[]>([]);
    const [stats, setStats] = useState<MemoryStats | null>(null);
    const [toolExecutions, setToolExecutions] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [searchResults, setSearchResults] = useState<Memory[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [newMemoryText, setNewMemoryText] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [activeTab, setActiveTab] = useState<"memories" | "executions">(
        "memories"
    );

    // Fetch all memories
    const fetchMemories = async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await window.electron.handleMemoryRequest({
                action: "list",
                minConfidence: 0.1,
            });
            if (response.status === "success") {
                setMemories(response.data?.memories || []);
            } else {
                setError(response.message || "Failed to fetch memories");
            }
        } catch (err) {
            setError("Error fetching memories: " + (err as Error).message);
        } finally {
            setLoading(false);
        }
    };

    // Fetch memory stats
    const fetchStats = async () => {
        try {
            const response = await window.electron.handleMemoryRequest({
                action: "stats",
            });
            if (response.status === "success" && response.data) {
                setStats(response.data.stats || null);
            }
        } catch (err) {
            console.error("Error fetching stats:", err);
        }
    };

    // Search memories
    const handleSearch = async () => {
        if (!searchQuery.trim()) {
            setSearchResults([]);
            return;
        }

        setIsSearching(true);
        try {
            const response = await window.electron.handleMemoryRequest({
                action: "search",
                query: searchQuery,
                minConfidence: 0.3,
            });
            if (response.status === "success") {
                setSearchResults(response.data?.memories || []);
            } else {
                setError(response.message || "Failed to search memories");
                setSearchResults([]);
            }
        } catch (err) {
            setError("Error searching memories: " + (err as Error).message);
            setSearchResults([]);
        } finally {
            setIsSearching(false);
        }
    };

    // Save new memory
    const handleSaveMemory = async () => {
        if (!newMemoryText.trim()) return;

        setIsSaving(true);
        try {
            const response = await window.electron.handleMemoryRequest({
                action: "save",
                text: newMemoryText,
                confidence: 0.5,
            });
            if (response.status === "success") {
                setNewMemoryText("");
                await fetchMemories(); // Refresh the list
                await fetchStats(); // Refresh stats
            } else {
                setError(response.message || "Failed to save memory");
            }
        } catch (err) {
            setError("Error saving memory: " + (err as Error).message);
        } finally {
            setIsSaving(false);
        }
    };

    // Delete memory
    const handleDeleteMemory = async (memoryId: string) => {
        if (!confirm("Are you sure you want to delete this memory?")) return;

        try {
            const response = await window.electron.handleMemoryRequest({
                action: "delete",
                id: memoryId,
            });
            if (response.status === "success") {
                await fetchMemories(); // Refresh the list
                await fetchStats(); // Refresh stats
                // Clear search results if the deleted memory was in search results
                if (searchResults.some((m) => m.id === memoryId)) {
                    setSearchResults((prev) =>
                        prev.filter((m) => m.id !== memoryId)
                    );
                }
            } else {
                setError(response.message || "Failed to delete memory");
            }
        } catch (err) {
            setError("Error deleting memory: " + (err as Error).message);
        }
    };

    // Reinforce memory
    const handleReinforceMemory = async (memoryId: string) => {
        try {
            const response = await window.electron.handleMemoryRequest({
                action: "reinforce",
                id: memoryId,
                factor: 0.1,
            });
            if (response.status === "success") {
                await fetchMemories(); // Refresh to show updated confidence
                await fetchStats(); // Refresh stats
            } else {
                setError(response.message || "Failed to reinforce memory");
            }
        } catch (err) {
            setError("Error reinforcing memory: " + (err as Error).message);
        }
    };

    // Weaken memory
    const handleWeakenMemory = async (memoryId: string) => {
        try {
            const response = await window.electron.handleMemoryRequest({
                action: "weaken",
                id: memoryId,
                factor: 0.2,
            });
            if (response.status === "success") {
                await fetchMemories(); // Refresh to show updated confidence
                await fetchStats(); // Refresh stats
            } else {
                setError(response.message || "Failed to weaken memory");
            }
        } catch (err) {
            setError("Error weakening memory: " + (err as Error).message);
        }
    };

    // Clear all memories
    const handleClearAll = async () => {
        if (
            !confirm(
                "Are you sure you want to delete ALL memories? This cannot be undone."
            )
        )
            return;

        try {
            const response = await window.electron.handleMemoryRequest({
                action: "clear_all",
            });
            if (response.status === "success") {
                setMemories([]);
                setSearchResults([]);
                setStats(null);
                await fetchStats(); // Refresh stats
            } else {
                setError(response.message || "Failed to clear memories");
            }
        } catch (err) {
            setError("Error clearing memories: " + (err as Error).message);
        }
    };

    useEffect(() => {
        fetchMemories();
        fetchStats();
    }, []);

    const formatDate = (dateString: string) => {
        try {
            return new Date(dateString).toLocaleString();
        } catch {
            return dateString;
        }
    };

    const getConfidenceColor = (confidence: number) => {
        if (confidence >= 0.7) return "text-green-300";
        if (confidence >= 0.4) return "text-yellow-300";
        return "text-red-500";
    };

    const getConfidenceLabel = (confidence: number) => {
        if (confidence >= 0.7) return "High";
        if (confidence >= 0.4) return "Medium";
        return "Low";
    };

    return (
        <div className="p-8 h-screen bg-backgroundColor overflow-auto backdrop-blur-2xl">
            {/* Header */}
            <div className="my-4 flex items-center justify-between">
                <div className="flex items-center gap-3 ">
                    <Button onClick={goBack} variant="back" />
                </div>
                <button
                    onClick={fetchMemories}
                    className="px-3 py-2 bg-accent text-white text-xs rounded hover:opacity-80 transition-opacity"
                >
                    Refresh
                </button>
            </div>

            <h2 className="text-xl text-accent my-4">Memory Management</h2>
            <p className="text-textColor">
                Manage Luna's persistent memory and knowledge base
            </p>

            {/* Error Display */}
            {error && (
                <div className="mb-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
                    {error}
                    <button
                        onClick={() => setError(null)}
                        className="ml-2 text-red-500 hover:text-red-700"
                    >
                        ×
                    </button>
                </div>
            )}

            {/* Stats Section */}
            {stats && (
                <div className="mb-6 grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="border border-borderColor rounded-lg p-4 bg-glassy shadow-sm backdrop-blur-md">
                        <h3 className="text-sm font-medium text-textColor">
                            Total Memories
                        </h3>
                        <p className="text-2xl font-bold text-accent">
                            {stats.total}
                        </p>
                    </div>
                    <div className="border border-borderColor rounded-lg p-4 bg-glassy shadow-sm backdrop-blur-md">
                        <h3 className="text-sm font-medium text-textColor">
                            Avg Confidence
                        </h3>
                        <p className="text-2xl font-bold text-accent">
                            {(stats.averageConfidence || 0).toFixed(2)}
                        </p>
                    </div>
                    <div className="border border-borderColor rounded-lg p-4 bg-glassy shadow-sm backdrop-blur-md">
                        <h3 className="text-sm font-medium text-textColor">
                            High Confidence
                        </h3>
                        <p className="text-2xl font-bold text-green-500">
                            {stats.highConfidenceCount}
                        </p>
                    </div>
                    <div className="border border-borderColor rounded-lg p-4 bg-glassy shadow-sm backdrop-blur-md">
                        <h3 className="text-sm font-medium text-textColor">
                            Low Confidence
                        </h3>
                        <p className="text-2xl font-bold text-red-500">
                            {stats.lowConfidenceCount}
                        </p>
                    </div>
                </div>
            )}

            {/* Add New Memory Section */}
            <div className="flex flex-col gap-4 my-4">
                <div className="border border-borderColor rounded-lg p-4 bg-glassy shadow-sm backdrop-blur-md">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg font-semibold text-accent">
                            Add New Memory
                        </h2>
                        <button
                            onClick={handleSaveMemory}
                            disabled={!newMemoryText.trim() || isSaving}
                            className="transition-colors p-1 text-accent hover:text-accent/80 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <svg 
                                width="18" 
                                height="18" 
                                viewBox="0 0 24 24" 
                                fill="none" 
                                stroke="currentColor" 
                                strokeWidth="1.5" 
                                strokeLinecap="round" 
                                strokeLinejoin="round"
                            >
                                <path d="M12 5v14"/>
                                <path d="M5 12h14"/>
                            </svg>
                        </button>
                    </div>
                    <div className="flex gap-4">
                        <textarea
                            value={newMemoryText}
                            onChange={(e) => setNewMemoryText(e.target.value)}
                            placeholder="Enter new memory or fact to save..."
                            className="flex-1 p-3 border border-borderColor rounded-lg bg-backgroundColor text-textColor resize-none focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
                            rows={3}
                        />
                    </div>
                </div>

                {/* Search Section */}
                <div className="border border-borderColor rounded-lg p-4 bg-glassy shadow-sm backdrop-blur-md">
                    <h2 className="text-lg font-semibold text-accent mb-4">
                        Search Memories
                    </h2>
                    <div className="flex gap-4">
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onKeyPress={(e) =>
                                e.key === "Enter" && handleSearch()
                            }
                            placeholder="Search memories..."
                            className="flex-1 p-3 border border-borderColor rounded-lg bg-backgroundColor text-textColor resize-none focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
                        />
                        <button
                            onClick={handleSearch}
                            disabled={isSearching}
                            className="transition-colors p-3 text-white disabled:opacity-50"
                        >
                            <svg 
                                width="20" 
                                height="20" 
                                viewBox="0 0 24 24" 
                                fill="none" 
                                stroke="currentColor" 
                                strokeWidth="2" 
                                strokeLinecap="round" 
                                strokeLinejoin="round"
                            >
                                <circle cx="11" cy="11" r="8"/>
                                <path d="m21 21-4.35-4.35"/>
                            </svg>
                        </button>
                    </div>

                    {/* Search Results */}
                    {searchResults.length > 0 && (
                        <div className="mt-4">
                            <h3 className="text-sm font-medium text-textColor mb-2">
                                Search Results ({searchResults.length})
                            </h3>
                            <div className="space-y-2">
                                {searchResults.map((memory) => (
                                    <div
                                        key={memory.id}
                                        className="p-3 border border-borderColor rounded-lg bg-glassy"
                                    >
                                        <p className="text-textColor">
                                            {memory.memory}
                                        </p>
                                        <div className="mt-2 flex items-center justify-between text-sm text-textGlassy2">
                                            <span className={`font-medium ${getConfidenceColor(memory.confidence)}`}>
                                                Confidence: {(memory.confidence * 100).toFixed(0)}% ({getConfidenceLabel(memory.confidence)})
                                            </span>
                                            <span>
                                                Created: {formatDate(memory.created_at)}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

            </div>

            {/* All Memories Section */}
            <div className="border border-borderColor rounded-lg shadow-sm bg-glassy backdrop-blur-md">
                <div className="p-6 border-b border-borderColor">
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg font-semibold text-accent">
                            All Memories ({memories.length})
                        </h2>
                        <div className="flex gap-2">
                            <button
                                onClick={fetchMemories}
                                disabled={loading}
                                className="px-4 py-2 bg-backgroundColor2 text-textColor border border-borderColor rounded hover:bg-borderColor transition-colors disabled:opacity-50"
                            >
                                {loading ? "Loading..." : "Refresh"}
                            </button>
                            <button
                                onClick={handleClearAll}
                                className="px-4 py-2 bg-red-500 text-white font-medium rounded hover:bg-red-600 transition-colors"
                            >
                                Clear All
                            </button>
                        </div>
                    </div>
                </div>

                <div className="p-6">
                    {loading ? (
                        <div className="text-center py-8">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent mx-auto"></div>
                            <p className="mt-2 text-textColor">
                                Loading memories...
                            </p>
                        </div>
                    ) : memories.length === 0 ? (
                        <div className="text-center py-8">
                            <p className="text-textGlassy2">
                                No memories found. Add some memories above
                                to get started.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {memories.map((memory) => (
                                <div
                                    key={memory.id}
                                    className="p-4 border border-borderColor rounded-lg hover:border-borderColor transition-colors"
                                >
                                    <p className="text-textColor mb-3">
                                        {memory.memory}
                                    </p>

                                    <div className="flex items-center justify-between text-sm text-textGlassy2 mb-3">
                                        <div className="flex items-center gap-4">
                                            <span
                                                className={`font-medium ${getConfidenceColor(memory.confidence)}`}
                                            >
                                                Confidence:{" "}
                                                {(
                                                    memory.confidence * 100
                                                ).toFixed(0)}
                                                % (
                                                {getConfidenceLabel(
                                                    memory.confidence
                                                )}
                                                )
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <span>
                                                Created:{" "}
                                                {formatDate(
                                                    memory.created_at
                                                )}
                                            </span>
                                            <span>
                                                Last:{" "}
                                                {formatDate(
                                                    memory.last_updated
                                                )}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() =>
                                                handleReinforceMemory(
                                                    memory.id
                                                )
                                            }
                                            className="px-3 py-1 bg-[rgba(72,187,120,0.1)] text-green-300 text-sm font-medium rounded hover:bg-[rgba(72,187,120,0.2)] transition-colors"
                                        >
                                            Reinforce (+)
                                        </button>
                                        <button
                                            onClick={() =>
                                                handleWeakenMemory(
                                                    memory.id
                                                )
                                            }
                                            className="px-3 py-1 bg-[rgba(245,158,11,0.1)] text-yellow-300 text-sm font-medium rounded hover:bg-[rgba(245,158,11,0.2)] transition-colors"
                                        >
                                            Weaken (-)
                                        </button>
                                        <button
                                            onClick={() =>
                                                handleDeleteMemory(
                                                    memory.id
                                                )
                                            }
                                            className="px-3 py-1 bg-[rgba(239,68,68,0.1)] text-red-500 text-sm font-medium rounded hover:bg-[rgba(239,68,68,0.2)] transition-colors"
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <div className="mt-8 text-center">
                <p className="text-sm text-textGlassy2">
                    Total memories: {memories.length}
                </p>
            </div>
        </div>
    );
};

export default MemoryPage;
