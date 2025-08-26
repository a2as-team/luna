const Store = require("electron-store").default;
const { v4: uuidv4 } = require("uuid");

// Lazy loading to avoid circular dependencies
let geminiClient = null;

/**
 * @class MemoryService
 * @description A service for storing and managing user memories with confidence scoring.
 */
class MemoryService {
    constructor() {
        this.store = new Store({
            name: "luna-memories",
            clearInvalidConfig: true,
        });

        this.toolExecutionStore = new Store({
            name: "luna-tool-executions",
            clearInvalidConfig: true,
        });

        this.initialized = false;
        this.analysisInProgress = false;
        this.lastAnalysisTimestamp = null;
    }

    async initialize() {
        this.initialized = true;
        console.log("[MEMORY] Service initialized with electron-store");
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

            // Store in electron-store
            this.store.set(`memories.${memory.id}`, memory);

            console.log(
                `[MEMORY] Saved memory: ${memory.memory.substring(0, 50)}... (${memory.id})`
            );
            return { status: "success", memory, id: memory.id };
        } catch (error) {
            console.error("[MEMORY] Error saving memory:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get all memories
     * @param {number} minConfidence - Minimum confidence threshold
     * @returns {Array} - Array of all memories above threshold
     */
    getAllMemories(minConfidence = 0.1) {
        try {
            const memoriesData = this.store.get("memories", {});
            const allMemories = Object.values(memoriesData);

            // Filter by confidence and sort by confidence (desc) then last_updated (desc)
            return allMemories
                .filter((memory) => memory.confidence >= minConfidence)
                .sort((a, b) => {
                    if (b.confidence !== a.confidence) {
                        return b.confidence - a.confidence;
                    }
                    return new Date(b.last_updated) - new Date(a.last_updated);
                });
        } catch (error) {
            console.error("[MEMORY] Error getting memories:", error);
            return [];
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
     * Search memories by text content
     * @param {string} query - Search query
     * @param {number} minConfidence - Minimum confidence threshold
     * @returns {Array} - Array of matching memories
     */
    searchMemories(query, minConfidence = 0.3) {
        try {
            // Validate query parameter
            if (!query || typeof query !== "string") {
                console.error("[MEMORY] Invalid search query:", query);
                return [];
            }

            const allMemories = this.getAllMemories(minConfidence);
            const queryLower = query.toLowerCase();
            const searchTerms = queryLower
                .split(" ")
                .filter((term) => term.length > 0);

            // Simple text-based similarity search
            return allMemories
                .map((memory) => ({
                    ...memory,
                    relevanceScore: this.calculateRelevance(
                        memory.memory.toLowerCase(),
                        searchTerms
                    ),
                }))
                .filter((memory) => memory.relevanceScore > 0)
                .sort((a, b) => {
                    // Sort by relevance score first, then confidence
                    if (b.relevanceScore !== a.relevanceScore) {
                        return b.relevanceScore - a.relevanceScore;
                    }
                    return b.confidence - a.confidence;
                })
                .slice(0, 20); // Limit to top 20 results
        } catch (error) {
            console.error("[MEMORY] Error searching memories:", error);
            return [];
        }
    }

    /**
     * Calculate text relevance score for search
     * @param {string} text - Memory text to score
     * @param {Array} searchTerms - Array of search terms
     * @returns {number} - Relevance score (0-1)
     */
    calculateRelevance(text, searchTerms) {
        // Validate inputs
        if (!text || typeof text !== "string" || !Array.isArray(searchTerms)) {
            return 0;
        }

        let score = 0;
        let maxScore = searchTerms.length;

        for (const term of searchTerms) {
            if (!term || typeof term !== "string") continue;

            if (text.includes(term)) {
                // Exact match gets full points
                score += 1.0;
            } else {
                // Partial match - check if any words contain the term
                const words = text.split(" ");
                for (const word of words) {
                    if ((word && word.includes(term)) || term.includes(word)) {
                        score += 0.5;
                        break;
                    }
                }
            }
        }

        return maxScore > 0 ? score / maxScore : 0;
    }

    /**
     * Update an existing memory
     * @param {string} id - Memory ID
     * @param {Object} updates - Updates to apply
     * @returns {Object} - Result with status
     */
    async updateMemory(id, updates) {
        try {
            const existingMemory = this.getMemory(id);
            if (!existingMemory) {
                return { status: "error", message: "Memory not found" };
            }

            const { text, confidence } = updates;

            // Validate confidence if provided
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

            // Update text if provided
            if (text !== undefined) {
                updatedMemory.memory = text;
            }

            // Update confidence if provided
            if (confidence !== undefined) {
                updatedMemory.confidence = confidence;
            }

            // Store updated memory
            this.store.set(`memories.${id}`, updatedMemory);

            console.log(
                `[MEMORY] Updated memory: ${updatedMemory.memory.substring(0, 50)}... (${id})`
            );
            return { status: "success", memory: updatedMemory };
        } catch (error) {
            console.error("[MEMORY] Error updating memory:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Reinforce a memory by increasing its confidence
     * @param {string} id - Memory ID
     * @param {number} factor - Reinforcement factor (0.0-1.0)
     * @returns {Object} - Result with status
     */
    async reinforceMemory(id, factor = 0.1) {
        try {
            const memory = this.getMemory(id);
            if (!memory) {
                return { status: "error", message: "Memory not found" };
            }

            // Increase confidence with diminishing returns (can't exceed 1.0)
            const currentConfidence = memory.confidence;
            const newConfidence = Math.min(
                1.0,
                currentConfidence + factor * (1.0 - currentConfidence)
            );

            return await this.updateMemory(id, { confidence: newConfidence });
        } catch (error) {
            console.error("[MEMORY] Error reinforcing memory:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Weaken a memory by decreasing its confidence
     * @param {string} id - Memory ID
     * @param {number} factor - Weakening factor (0.0-1.0)
     * @param {number} autoCleanupThreshold - Auto-delete if confidence drops below this
     * @returns {Object} - Result with status
     */
    async weakenMemory(id, factor = 0.2, autoCleanupThreshold = 0.1) {
        try {
            const memory = this.getMemory(id);
            if (!memory) {
                return { status: "error", message: "Memory not found" };
            }

            // Decrease confidence
            const currentConfidence = memory.confidence;
            const newConfidence = Math.max(
                0.0,
                currentConfidence * (1.0 - factor)
            );

            // Auto-delete if below threshold
            if (newConfidence < autoCleanupThreshold) {
                return this.deleteMemory(id);
            }

            return await this.updateMemory(id, { confidence: newConfidence });
        } catch (error) {
            console.error("[MEMORY] Error weakening memory:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Delete a memory
     * @param {string} id - Memory ID
     * @returns {Object} - Result with status
     */
    deleteMemory(id) {
        try {
            const memory = this.getMemory(id);
            if (!memory) {
                return { status: "error", message: "Memory not found" };
            }

            // Remove from storage
            this.store.delete(`memories.${id}`);

            console.log(
                `[MEMORY] Deleted memory: ${memory.memory.substring(0, 50)}... (${id})`
            );
            return { status: "success" };
        } catch (error) {
            console.error("[MEMORY] Error deleting memory:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Clear all memories
     * @returns {Object} - Result with status and count
     */
    clearAllMemories() {
        try {
            const allMemories = this.getAllMemories(0.0); // Get all memories
            const count = allMemories.length;
            this.store.delete("memories");

            console.log(`[MEMORY] Cleared ${count} memory(ies)`);
            return { status: "success", deleted_count: count };
        } catch (error) {
            console.error("[MEMORY] Error clearing memories:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get memory statistics
     * @returns {Object} - Memory statistics
     */
    getStats() {
        try {
            const allMemories = this.getAllMemories(0.0); // Get all memories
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
            const allExecutions = this.getToolExecutions(null, 1000);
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

            return {
                total: allMemories.length,
                averageConfidence: Math.round(avgConfidence * 1000) / 1000,
                highConfidenceCount: highConfidenceMemories.length,
                lowConfidenceCount: lowConfidenceMemories.length,
                executionCount: allExecutions.length,
                uniqueToolsUsed: uniqueTools,
                topTools: topTools,
                lastAnalysis: this.lastAnalysisTimestamp,
                analysisInProgress: this.analysisInProgress,
                memories: allMemories,
            };
        } catch (error) {
            console.error("[MEMORY] Error getting stats:", error);
            return {
                total: 0,
                averageConfidence: 0.0,
                highConfidenceCount: 0,
                lowConfidenceCount: 0,
                executionCount: 0,
                uniqueToolsUsed: 0,
                topTools: {},
                lastAnalysis: null,
                analysisInProgress: false,
                memories: [],
            };
        }
    }

    /**
     * Log a tool execution for pattern analysis
     * @param {Object} executionData - Tool execution data
     * @returns {Object} - Result with status
     */
    async logToolExecution(executionData) {
        try {
            const { tool, arguments: args, result, context } = executionData;

            if (!tool) {
                return { status: "error", message: "Tool name is required" };
            }

            const now = new Date().toISOString();
            const execution = {
                id: uuidv4(),
                tool: tool,
                arguments: args || null,
                result: result || null,
                context: context || null,
                timestamp: now,
            };

            // Store in tool executions store
            this.toolExecutionStore.set(
                `executions.${execution.id}`,
                execution
            );

            console.log(
                `[MEMORY] Logged tool execution: ${tool} (${execution.id})`
            );

            // Trigger pattern analysis if needed (non-blocking)
            setImmediate(() => this.triggerPatternAnalysis(tool));

            return { status: "success", id: execution.id };
        } catch (error) {
            console.error("[MEMORY] Error logging tool execution:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get tool executions
     * @param {string} toolName - Optional tool name filter
     * @param {number} limit - Limit number of results
     * @returns {Array} - Array of tool executions
     */
    getToolExecutions(toolName = null, limit = 100) {
        try {
            const executionsData = this.toolExecutionStore.get(
                "executions",
                {}
            );
            let allExecutions = Object.values(executionsData);

            // Filter by tool name if provided
            if (toolName) {
                allExecutions = allExecutions.filter(
                    (exec) => exec.tool === toolName
                );
            }

            // Sort by timestamp (most recent first) and limit
            return allExecutions
                .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
                .slice(0, limit);
        } catch (error) {
            console.error("[MEMORY] Error getting tool executions:", error);
            return [];
        }
    }

    /**
     * Trigger pattern analysis (non-blocking)
     * @param {string} lastTool - Last executed tool name
     */
    async triggerPatternAnalysis(lastTool) {
        // Skip analysis for memory-related tools and if analysis is already in progress
        const skipTools = new Set([
            "search_memory",
            "save_memory",
            "get_all_memories",
            "modify_memory",
            "delete_memory",
            "end_conversation_session",
        ]);

        if (skipTools.has(lastTool) || this.analysisInProgress) {
            return;
        }

        try {
            this.analysisInProgress = true;

            // Get tool execution count to determine if we should analyze
            const totalExecutions = this.getToolExecutions(null, 1000);

            // For development: analyze every time
            // For production: analyze every 10 tool calls
            const shouldAnalyze =
                process.env.NODE_ENV === "development" ||
                totalExecutions.length % 10 === 0;

            if (!shouldAnalyze) {
                console.log(
                    `[MEMORY] Skipping analysis (tool count: ${totalExecutions.length})`
                );
                return;
            }

            console.log(
                `[ANALYZING] Tool: ${lastTool} | Total executions: ${totalExecutions.length} | Time: ${new Date().toISOString()}`
            );

            // Perform Gemini-based pattern analysis
            await this.performGeminiAnalysis(totalExecutions);
        } catch (error) {
            console.error("[MEMORY] Pattern analysis error:", error);
        } finally {
            this.analysisInProgress = false;
        }
    }

    /**
     * Perform Gemini-based pattern analysis on tool executions
     * @param {Array} toolExecutions - Recent tool executions
     */
    async performGeminiAnalysis(toolExecutions) {
        try {
            // Lazy load Gemini client
            if (!geminiClient) {
                const { GoogleGenAI } = require("@google/genai");
                const geminiApiKey = process.env.GEMINI_API_KEY;

                if (!geminiApiKey) {
                    console.log(
                        "[MEMORY] GEMINI_API_KEY not found, skipping analysis"
                    );
                    return;
                }

                geminiClient = new GoogleGenAI({
                    apiKey: geminiApiKey,
                });
            }

            // Get current memories for context
            const currentMemories = this.getAllMemories(0.0);

            // Create analysis prompt
            const analysisData = {
                tool_executions: toolExecutions.slice(0, 50), // Last 50 executions
                stored_memories: currentMemories,
                total_executions: toolExecutions.length,
                analysis_trigger: "comprehensive_analysis",
            };

            const prompt = this.createAnalysisPrompt(analysisData);

            console.log("[MEMORY] Calling Gemini for pattern analysis...");

            const response = await geminiClient.models.generateContent({
                model: "gemini-2.5-flash",
                contents: prompt,
                config: {
                    temperature: 0.3,
                    candidateCount: 1,
                    maxOutputTokens: 4096,
                    responseMimeType: "application/json",
                    systemInstruction: this.getSystemInstruction(),
                },
            });

            const analysisResult = JSON.parse(
                response.candidates[0].content.parts[0].text
            );

            console.log(
                `[GEMINI RESPONSE] Analysis completed with ${analysisResult.memory_modifications?.length || 0} modifications`
            );

            // Process memory modifications
            const memoryResults = await this.processMemoryModifications(
                analysisResult.memory_modifications || []
            );

            // Log memory modifications
            this.logMemoryModifications(memoryResults.saved_insights || []);

            // Clean up low-confidence memories
            const cleanupCount = this.cleanupLowConfidenceMemories(0.1);

            this.lastAnalysisTimestamp = new Date().toISOString();

            console.log(
                `[MEMORY] Analysis complete: ${memoryResults.saved_insights?.length || 0} insights saved, ${cleanupCount} memories cleaned up`
            );
        } catch (error) {
            console.error("[MEMORY] Gemini analysis error:", error);
        }
    }

    /**
     * Create analysis prompt for Gemini
     * @param {Object} analysisData - Analysis data
     * @returns {string} - Formatted prompt
     */
    createAnalysisPrompt(analysisData) {
        const { tool_executions, stored_memories, total_executions } =
            analysisData;

        return `Analyze the following Luna AI tool execution data and existing memories to identify behavioral patterns and learning opportunities.

TOOL EXECUTIONS (${tool_executions.length} recent executions):
${JSON.stringify(tool_executions, null, 2)}

EXISTING MEMORIES (${stored_memories.length} memories):
${JSON.stringify(stored_memories, null, 2)}

ANALYSIS CONTEXT:
- Total executions analyzed: ${total_executions}
- Analysis trigger: ${analysisData.analysis_trigger}

Please analyze and provide memory modifications in the following JSON format:
{
  "memory_modifications": [
    {
      "action": "create|reinforce|weaken|update_content",
      "memory": "text content for new/updated memories",
      "id": "memory_id for existing memories",
      "reasoning": "explanation of why this modification is needed"
    }
  ],
  "analysis_summary": "brief summary of patterns found"
}`;
    }

    /**
     * Get system instruction for Gemini
     * @returns {string} - System instruction
     */
    getSystemInstruction() {
        return `You are Luna AI's memory analysis system. Your role is to:

1. Analyze tool execution patterns to understand user behavior and preferences
2. Create new memories for important insights about user habits, preferences, and workflows
3. Reinforce memories that are being validated by recent tool usage
4. Weaken or update memories that seem outdated or contradicted by recent behavior
5. Focus on actionable insights that will help Luna provide better assistance

Guidelines:
- Create memories for repeated patterns (e.g., user always uses certain tools together)
- Note user preferences inferred from tool usage
- Track workflow patterns and optimization opportunities
- Avoid creating memories for one-time events unless they're significant
- Keep memory text concise but informative
- Use confidence reinforcement/weakening to maintain memory quality

Respond only with valid JSON containing memory_modifications array.`;
    }

    /**
     * Process memory modifications from Gemini analysis
     * @param {Array} modifications - Memory modifications from Gemini
     * @returns {Object} - Processing results
     */
    async processMemoryModifications(modifications) {
        const saved_insights = [];
        const failed_saves = [];

        for (const mod of modifications) {
            try {
                const {
                    action,
                    memory: memoryText,
                    id: memoryId,
                    reasoning,
                } = mod;

                switch (action) {
                    case "create":
                        if (memoryText) {
                            const result = await this.saveMemory({
                                text: memoryText,
                                confidence: 0.5,
                            });
                            if (result.status === "success") {
                                saved_insights.push({
                                    action: "created",
                                    id: result.id,
                                    memory: memoryText,
                                    reasoning,
                                });
                            } else {
                                failed_saves.push({
                                    action,
                                    error: result.message,
                                    reasoning,
                                });
                            }
                        }
                        break;

                    case "reinforce":
                        if (memoryId) {
                            const result = await this.reinforceMemory(
                                memoryId,
                                0.1
                            );
                            if (result.status === "success") {
                                saved_insights.push({
                                    action: "reinforced",
                                    id: memoryId,
                                    reasoning,
                                });
                            } else {
                                failed_saves.push({
                                    action,
                                    id: memoryId,
                                    error: result.message,
                                    reasoning,
                                });
                            }
                        }
                        break;

                    case "weaken":
                        if (memoryId) {
                            const result = await this.weakenMemory(
                                memoryId,
                                0.2
                            );
                            if (result.status === "success") {
                                saved_insights.push({
                                    action: "weakened",
                                    id: memoryId,
                                    reasoning,
                                });
                            } else {
                                failed_saves.push({
                                    action,
                                    id: memoryId,
                                    error: result.message,
                                    reasoning,
                                });
                            }
                        }
                        break;

                    case "update_content":
                        if (memoryId && memoryText) {
                            const result = await this.updateMemory(memoryId, {
                                text: memoryText,
                            });
                            if (result.status === "success") {
                                saved_insights.push({
                                    action: "updated",
                                    id: memoryId,
                                    memory: memoryText,
                                    reasoning,
                                });
                            } else {
                                failed_saves.push({
                                    action,
                                    id: memoryId,
                                    error: result.message,
                                    reasoning,
                                });
                            }
                        }
                        break;

                    default:
                        failed_saves.push({
                            action,
                            error: "Unknown action",
                            reasoning,
                        });
                }
            } catch (error) {
                failed_saves.push({
                    action: mod.action,
                    id: mod.id,
                    error: error.message,
                    reasoning: mod.reasoning,
                });
            }
        }

        return {
            saved_insights,
            failed_saves,
            modifications_processed: modifications.length,
            success: failed_saves.length === 0,
            timestamp: new Date().toISOString(),
        };
    }

    /**
     * Log memory modifications for visibility
     * @param {Array} insights - Saved insights
     */
    logMemoryModifications(insights) {
        try {
            if (insights && insights.length > 0) {
                console.log("[MEMORY MODIFICATIONS]:");
                insights.forEach((insight, i) => {
                    const {
                        action,
                        memory: memoryText,
                        id,
                        reasoning,
                    } = insight;
                    switch (action) {
                        case "created":
                            console.log(
                                `   ${i + 1}. Created memory: '${memoryText}' (ID: ${id}) - ${reasoning}`
                            );
                            break;
                        case "reinforced":
                            console.log(
                                `   ${i + 1}. Reinforced memory ID ${id} - ${reasoning}`
                            );
                            break;
                        case "weakened":
                            console.log(
                                `   ${i + 1}. Weakened memory ID ${id} - ${reasoning}`
                            );
                            break;
                        case "updated":
                            console.log(
                                `   ${i + 1}. Updated memory ID ${id}: '${memoryText}' - ${reasoning}`
                            );
                            break;
                        default:
                            console.log(
                                `   ${i + 1}. ${action} memory ID ${id} - ${reasoning}`
                            );
                    }
                });
            } else {
                console.log("[MEMORY MODIFICATIONS]: No changes made");
            }
        } catch (error) {
            console.error("[MEMORY MODIFICATIONS LOGGING ERROR]:", error);
            console.log(
                `[MEMORY MODIFICATIONS]: ${insights?.length || 0} modifications processed (logging failed)`
            );
        }
    }

    /**
     * Clean up low-confidence memories
     * @param {number} threshold - Confidence threshold
     * @returns {number} - Number of memories deleted
     */
    cleanupLowConfidenceMemories(threshold = 0.1) {
        try {
            const allMemories = this.getAllMemories(0.0);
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
                console.log(
                    `[MEMORY] Cleaned up ${deletedCount} low-confidence memories`
                );
            }

            return deletedCount;
        } catch (error) {
            console.error("[MEMORY] Error during cleanup:", error);
            return 0;
        }
    }

    /**
     * Clear all tool executions
     * @returns {Object} - Result with status and count
     */
    clearAllToolExecutions() {
        try {
            const allExecutions = this.getToolExecutions(null, 10000);
            const count = allExecutions.length;
            this.toolExecutionStore.delete("executions");

            console.log(`[MEMORY] Cleared ${count} tool execution(s)`);
            return { status: "success", deleted_count: count };
        } catch (error) {
            console.error("[MEMORY] Error clearing tool executions:", error);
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
        memoryService = new MemoryService();
        await memoryService.initialize();
    }
    return memoryService;
}

module.exports = { getMemoryService };
