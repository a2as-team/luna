const Store = require("electron-store").default;
const { logger } = require("../../utils");
const { v4: uuidv4 } = require("uuid");

/**
 * @class MemoryService
 * @description A service for storing and managing user memories with confidence scoring.
 */
class MemoryService {
    constructor() {
        this.store = new Store({
            name: "luna-memories",
            projectName: "luna-ai",
            clearInvalidConfig: true,
        });

        this.toolExecutionStore = new Store({
            name: "luna-tool-executions",
            projectName: "luna-ai",
            clearInvalidConfig: true,
        });

        this.initialized = false;

        this.autoCleanupThreshold = 0.1; // Confidence threshold for auto-deletion
    }

    async initialize() {
        this.initialized = true;
        logger.debug("MEMORY", "Memory service initialized.");
    }

    /**
     * Save a new memory
     * @param {Object} memoryData - The memory data
     * @returns {Object} - Result with status and memory
     */
    async saveMemory(memoryData) {
        try {
            const { text, confidence = 0.5 } = memoryData;

            if (!text) {
                return { status: "error", message: "Memory text is required" };
            }

            if (confidence < 0.0 || confidence > 1.0) {
                return {
                    status: "error",
                    message: "Confidence must be between 0.0 and 1.0",
                };
            }

            const now = new Date().toISOString();
            const memory = {
                id: uuidv4(),
                memory: text,
                confidence: confidence,
                created_at: now,
                last_updated: now,
            };

            this.store.set(`memories.${memory.id}`, memory);

            logger.debug(
                "MEMORY",
                `Saved memory: ${memory.memory.substring(0, 50)}... (${memory.id})`
            );

            return { status: "success" };
        } catch (error) {
            logger.error("MEMORY", "Error saving memory:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get all memories
     * @param {Object|number} requestData - Request data object containing minConfidence, or legacy minConfidence number
     * @returns {Array|Object} - Memories array on success, or error object on failure
     */
    getAllMemories(requestData) {
        try {
            const { minConfidence = 0.1 } = requestData;

            const memoriesData = this.store.get("memories", {});

            const allMemories = Object.values(memoriesData);

            const memories = allMemories
                .filter((memory) => memory.confidence >= minConfidence)
                .sort((a, b) => {
                    if (b.confidence !== a.confidence) {
                        return b.confidence - a.confidence;
                    }
                    return new Date(b.last_updated) - new Date(a.last_updated);
                });

            return { data: memories };
        } catch (error) {
            console.error("[MEMORY] Error getting memories:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get a specific memory by ID
     * @param {string} id - Memory ID
     * @returns {Object|null} - The memory or null if not found
     */
    getMemory(id) {
        try {
            return this.store.get(`memories.${id}`, null);
        } catch (error) {
            console.error("[MEMORY] Error getting memory:", error);
            return null;
        }
    }

    /**
     * Update an existing memory
     * @param {Object} requestData - Request data containing id and updates
     * @returns {Object} - Result with status
     */
    async updateMemory(requestData) {
        try {
            const { id, updates } = requestData;
            const existingMemory = this.getMemory(id);

            if (!existingMemory) {
                return { status: "error", message: "Memory not found" };
            }

            const { text, confidence } = updates;

            if (
                confidence !== undefined &&
                (confidence < 0.0 || confidence > 1.0)
            ) {
                return {
                    status: "error",
                    message: "Confidence must be between 0.0 and 1.0",
                };
            }

            const updatedMemory = {
                ...existingMemory,
                last_updated: new Date().toISOString(),
            };

            if (text !== undefined) {
                updatedMemory.memory = text;
            }

            if (confidence !== undefined) {
                updatedMemory.confidence = confidence;
            }

            this.store.set(`memories.${id}`, updatedMemory);

            logger.debug(
                "MEMORY",
                `Updated memory: ${updatedMemory.memory.substring(0, 50)}... (${id})`
            );

            return { status: "success" };
        } catch (error) {
            logger.error("MEMORY", "Error updating memory:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Reinforce a memory by increasing its confidence
     * @param {Object} requestData - Request data containing id and optional factor
     * @returns {Object} - Result with status
     */
    async reinforceMemory(requestData) {
        try {
            const { id, factor = 0.1 } = requestData;

            const memory = this.getMemory(id);

            if (!memory) {
                return { status: "error", message: "Memory not found" };
            }

            const currentConfidence = memory.confidence;

            const newConfidence = Math.min(
                1.0,
                currentConfidence + factor * (1.0 - currentConfidence)
            );

            return await this.updateMemory({
                id,
                updates: { confidence: newConfidence },
            });
        } catch (error) {
            logger.error("[MEMORY] Error reinforcing memory:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Weaken a memory by decreasing its confidence
     * @param {Object} requestData - Request data containing id, optional factor, and optional autoCleanupThreshold
     * @returns {Object} - Result with status
     */
    async weakenMemory(requestData) {
        try {
            const { id, factor = 0.2 } = requestData;

            const memory = this.getMemory(id);

            if (!memory) {
                return { status: "error", message: "Memory not found" };
            }

            const currentConfidence = memory.confidence;
            const newConfidence = Math.max(
                0.0,
                currentConfidence * (1.0 - factor)
            );

            // Auto-delete if below threshold
            if (newConfidence < this.autoCleanupThreshold) {
                return this.deleteMemory({ id });
            }

            return await this.updateMemory({
                id,
                updates: { confidence: newConfidence },
            });
        } catch (error) {
            logger.error("[MEMORY] Error weakening memory:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Delete a memory
     * @param {Object} requestData - Request data containing id
     * @returns {Object} - Result with status
     */
    deleteMemory(requestData) {
        try {
            const { id } = requestData;
            const memory = this.getMemory(id);

            if (!memory) {
                return { status: "error", message: "Memory not found" };
            }

            this.store.delete(`memories.${id}`);

            logger.debug(
                "MEMORY",
                `Deleted memory: ${memory.memory.substring(0, 50)}... (${id})`
            );

            return { status: "success" };
        } catch (error) {
            logger.error("MEMORY", "Error deleting memory:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Clear all memories
     * @returns {Object} - Result with status and count
     */
    clearAllMemories() {
        try {
            this.store.delete("memories");

            logger.debug("MEMORY", "Cleared all memories");

            return { status: "success" };
        } catch (error) {
            logger.error("MEMORY", "Error clearing memories:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Log a tool execution
     * @param {Object} executionData - The tool execution data
     * @returns {Object} - Result with status and execution ID
     */
    logToolExecution(executionData) {
        try {
            logger.debug(
                "MEMORY",
                "Logging tool execution:",
                JSON.stringify(executionData)
            );
            const { tool, arguments: args, result } = executionData;

            const now = new Date().toISOString();

            const execution = {
                id: uuidv4(),
                tool: tool,
                arguments: args || {},
                result: result || "",
                timestamp: now,
            };

            this.toolExecutionStore.set(
                `executions.${execution.id}`,
                execution
            );

            logger.debug(
                "MEMORY",
                `Logged tool execution: ${tool} (${execution.id})`
            );

            return { status: "success" };
        } catch (error) {
            logger.error("MEMORY", "Error logging tool execution:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get tool executions
     * @param {Object} requestData - Request data containing optional toolName and limit
     * @returns {Array|Object} - Executions array on success, or error object on failure
     */
    getToolExecutions(requestData = {}) {
        try {
            const { toolName = null, limit = 100 } = requestData;
            const executionsData = this.toolExecutionStore.get(
                "executions",
                {}
            );
            let allExecutions = Object.values(executionsData);

            if (toolName) {
                allExecutions = allExecutions.filter(
                    (execution) => execution.tool === toolName
                );
            }

            const executions = allExecutions
                .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
                .slice(0, limit);

            return { executions: executions };
        } catch (error) {
            console.error("[MEMORY] Error getting tool executions:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get memory statistics
     * @returns {Object} - Memory statistics object on success, or error object on failure
     */
    getStats() {
        try {
            const allMemoriesResult = this.getAllMemories({
                minConfidence: 0.0,
            });

            if (allMemoriesResult.status === "error") {
                return allMemoriesResult;
            }
            const allMemories = allMemoriesResult.data;

            const highConfidenceMemories = allMemories.filter(
                (m) => m.confidence >= 0.7
            );
            const lowConfidenceMemories = allMemories.filter(
                (m) => m.confidence < 0.4
            );
            const totalConfidence = allMemories.reduce(
                (sum, m) => sum + m.confidence,
                0
            );
            const avgConfidence =
                allMemories.length > 0
                    ? totalConfidence / allMemories.length
                    : 0;

            // Get tool execution stats
            const allExecutionsResult = this.getToolExecutions({ limit: 1000 });
            if (allExecutionsResult.status === "error") {
                return allExecutionsResult;
            }
            const allExecutions = allExecutionsResult.executions;

            const uniqueTools = new Set(allExecutions.map((e) => e.tool)).size;
            const mostUsedTools = {};

            // Count tool usage
            allExecutions.forEach((execution) => {
                const toolName = execution.tool;
                mostUsedTools[toolName] = (mostUsedTools[toolName] || 0) + 1;
            });

            // Sort tools by usage (top 5)
            const topTools = Object.fromEntries(
                Object.entries(mostUsedTools)
                    .sort(([, a], [, b]) => b - a)
                    .slice(0, 5)
            );

            const stats = {
                total: allMemories.length,
                averageConfidence: Math.round(avgConfidence * 1000) / 1000,
                highConfidenceCount: highConfidenceMemories.length,
                lowConfidenceCount: lowConfidenceMemories.length,
                executionCount: allExecutions.length,
                uniqueToolsUsed: uniqueTools,
                topTools: topTools,
                memories: allMemories,
            };

            return stats;
        } catch (error) {
            console.error("[MEMORY] Error getting stats:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Clean up low-confidence memories
     * @param {number} threshold - Confidence threshold
     * @returns {number} - Number of memories deleted
     */
    cleanupLowConfidenceMemories(threshold = 0.1) {
        try {
            const allMemoriesResult = this.getAllMemories({
                minConfidence: 0.0,
            });
            if (allMemoriesResult.status === "error") {
                logger.error(
                    "[MEMORY] Error getting memories for cleanup:",
                    allMemoriesResult.message
                );
                return 0;
            }
            const allMemories = allMemoriesResult.data;

            let deletedCount = 0;

            for (const memory of allMemories) {
                if (memory.confidence < threshold) {
                    const result = this.deleteMemory(memory.id);
                    if (result.status === "success") {
                        deletedCount++;
                    }
                }
            }

            if (deletedCount > 0) {
                logger.debug(
                    "MEMORY",
                    `Cleaned up ${deletedCount} low-confidence memories`
                );
            }

            return deletedCount;
        } catch (error) {
            logger.error("MEMORY", "Error during cleanup:", error);
            return 0;
        }
    }

    /**
     * Clear all tool executions
     * @returns {Object} - Result with status and count
     */
    clearAllToolExecutions() {
        try {
            const allExecutionsResult = this.getToolExecutions({
                limit: 10000,
            });
            if (allExecutionsResult.status === "error") {
                return allExecutionsResult;
            }
            const allExecutions = allExecutionsResult.executions;

            const count = allExecutions.length;
            this.toolExecutionStore.delete("executions");

            logger.debug("MEMORY", `Cleared ${count} tool execution(s)`);
            return { status: "success", deleted_count: count };
        } catch (error) {
            console.error("MEMORY", "Error clearing tool executions:", error);
            return { status: "error", message: error.message };
        }
    }
}

let memoryService = null;

/**
 * @description Get the singleton memory service instance.
 * @returns {MemoryService} The memory service instance.
 */
async function getMemoryService() {
    if (!memoryService) {
        logger.debug("MEMORY", "Initializing memory service");
        memoryService = new MemoryService();
        await memoryService.initialize();
        logger.success("MEMORY", "Memory service ready");
    }
    return memoryService;
}

module.exports = { getMemoryService };
