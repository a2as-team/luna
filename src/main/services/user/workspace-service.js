const Store = require("electron-store").default;
const { spawn } = require("child_process");
const { shell } = require("electron");
const path = require("path");
const os = require("os");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");
const { logger } = require("../../utils");

const PROGRAM_ALIASES = {
    calculator: ["calc", "calculator"],
    notepad: ["notepad", "notepad++", "text editor"],
    browser: ["chrome", "firefox", "edge", "msedge"],
    terminal: ["cmd", "powershell", "bash"],
    "file manager": ["explorer", "file explorer"],
    paint: ["mspaint", "paint"],
};

/**
 * @class WorkspaceService
 * @description A service for managing user workspaces with program launching and organization.
 */
class WorkspaceService {
    constructor() {
        this.store = new Store({
            name: "luna-workspaces",
            projectName: "luna-ai",
            clearInvalidConfig: true,
        });

        this.programIndex = new Map();
        this.initialized = false;
    }

    async initialize() {
        await this.buildProgramIndex();
        this.initialized = true;
    }

    async buildProgramIndex() {
        const platform = os.platform();

        switch (platform) {
            case "win32":
                await this.indexWindowsPrograms();
                break;
            case "darwin":
                await this.indexMacPrograms();
                break;
            case "linux":
                await this.indexLinuxPrograms();
                break;
        }
    }

    async indexWindowsPrograms() {
        const searchPaths = [
            process.env.PROGRAMFILES || "C:\\Program Files",
            process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)",
            path.join(process.env.LOCALAPPDATA || "", "Programs"),
            path.join(
                process.env.APPDATA || "",
                "Microsoft",
                "Windows",
                "Start Menu",
                "Programs"
            ),
            "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs",
            path.join(
                process.env.USERPROFILE || "",
                "AppData",
                "Roaming",
                "Microsoft",
                "Windows",
                "Start Menu",
                "Programs"
            ),
            path.join(process.env.USERPROFILE || "", "Desktop"),
        ];

        for (const searchPath of searchPaths) {
            if (fs.existsSync(searchPath)) {
                await this.indexDirectory(searchPath, ["exe", "lnk"]);
            }
        }
    }

    async indexMacPrograms() {
        const searchPaths = [
            "/Applications",
            "/System/Applications",
            "/System/Library/CoreServices",
            path.join(os.homedir(), "Applications"),
            "/System/Applications/Utilities",
            "/Applications/Utilities",
        ];

        for (const searchPath of searchPaths) {
            if (fs.existsSync(searchPath)) {
                await this.indexDirectory(searchPath, ["app"]);
            }
        }
    }

    async indexLinuxPrograms() {
        const searchPaths = [
            "/usr/share/applications",
            path.join(os.homedir(), ".local/share/applications"),
            "/var/lib/snapd/desktop/applications",
            "/usr/local/share/applications",
        ];

        const pathDirs = (process.env.PATH || "").split(path.delimiter);
        searchPaths.push(...pathDirs);

        for (const searchPath of searchPaths) {
            if (fs.existsSync(searchPath)) {
                const extensions = searchPath.includes("applications")
                    ? ["desktop"]
                    : ["*"];
                await this.indexDirectory(searchPath, extensions);
            }
        }
    }

    async indexDirectory(dirPath, extensions) {
        const files = fs.readdirSync(dirPath);

        for (const file of files) {
            const filePath = path.join(dirPath, file);
            const stats = fs.statSync(filePath);

            if (stats.isFile()) {
                const ext = path.extname(file).substring(1).toLowerCase();
                if (extensions.includes("*") || extensions.includes(ext)) {
                    const name = path.basename(file, path.extname(file));
                    this.programIndex.set(name.toLowerCase(), {
                        name,
                        path: filePath,
                        displayName: name,
                        platform: os.platform(),
                    });
                }
            }
        }
    }

    searchPrograms(programNames) {
        const foundPrograms = [];

        for (const programName of programNames) {
            const normalizedProgramName = programName.toLowerCase();
            const searchTerms = [normalizedProgramName];
            const aliasTerms = PROGRAM_ALIASES[normalizedProgramName];
            if (aliasTerms) searchTerms.push(...aliasTerms);

            let bestMatch = null;
            let bestScore = 0;

            for (const searchTerm of searchTerms) {
                if (this.programIndex.has(searchTerm)) {
                    const program = this.programIndex.get(searchTerm);
                    foundPrograms.push({
                        name: programName,
                        path: program.path,
                        found_name: program.displayName,
                        score: 1.0,
                    });
                    break;
                }

                for (const [key, program] of this.programIndex) {
                    const score = this.calculateSimilarity(searchTerm, key);
                    if (score > bestScore && score > 0.3) {
                        bestScore = score;
                        bestMatch = {
                            name: programName,
                            path: program.path,
                            found_name: program.displayName,
                            score,
                        };
                    }
                }
            }

            if (bestMatch) {
                foundPrograms.push(bestMatch);
            }
        }

        return foundPrograms;
    }

    calculateSimilarity(query, target) {
        const normalizedQuery = query.toLowerCase().trim();
        const normalizedTarget = target.toLowerCase().trim();

        if (normalizedQuery === normalizedTarget) return 1.0;
        if (
            normalizedQuery.includes(normalizedTarget) ||
            normalizedTarget.includes(normalizedQuery)
        ) {
            return 0.8;
        }

        const queryChars = new Set(normalizedQuery);
        const targetChars = new Set(normalizedTarget);
        const intersection = new Set(
            [...queryChars].filter((x) => targetChars.has(x))
        );
        const union = new Set([...queryChars, ...targetChars]);

        return intersection.size / union.size;
    }

    /**
     * Create a new workspace
     * @param {Object} workspaceData - The workspace data
     * @returns {Object} - Result with status and workspace
     */
    async createWorkspace(workspaceData) {
        const { programs = [], name, description, links = [] } = workspaceData;

        const matchedPrograms =
            programs.length > 0 ? this.searchPrograms(programs) : [];

        const remainingMatches = [...matchedPrograms];
        const programPaths = [];
        const resolvedProgramNames = [];

        for (const programName of programs) {
            const matchIndex = remainingMatches.findIndex(
                (entry) =>
                    entry.name.toLowerCase() === programName.toLowerCase()
            );

            if (matchIndex >= 0) {
                const match = remainingMatches.splice(matchIndex, 1)[0];
                programPaths.push(match.path);
                resolvedProgramNames.push(match.found_name || match.name);
            } else {
                programPaths.push(null);
                resolvedProgramNames.push(programName);
            }
        }

        const unresolvedPrograms = programs.filter(
            (_, index) => !programPaths[index]
        );

        let workspaceName = name;

        const workspace = {
            id: uuidv4(),
            name: workspaceName,
            description,
            programs,
            programPaths,
            links,
            usage_count: 0,
            created_at: new Date().toISOString(),
            last_used: null,
        };

        this.store.set(`workspaces.${workspace.id}`, workspace);

        logger.debug(
            "WorkspaceService",
            `Created workspace: ${workspaceName} (${workspace.id})`
        );

        if (unresolvedPrograms.length > 0) {
            logger.warn(
                "WorkspaceService",
                `Unresolved program paths: ${unresolvedPrograms.join(", ")}`
            );
        }

        return {
            status: "success",
            workspace,
            resolvedPrograms: resolvedProgramNames,
            unresolvedPrograms,
        };
    }

    /**
     * Launch a workspace
     * @param {Object} requestData - Request data containing workspaceId (or legacy workspaceId string)
     * @returns {Object} - Result with status and launch results
     */
    async launchWorkspace(requestData) {
        logger.debug("WorkspaceService", "Launching workspace", requestData);
        const { id } = requestData;

        const workspaceResult = this.getWorkspace(id);

        if (workspaceResult.status == "error") {
            return workspaceResult;
        }

        const workspace = workspaceResult.data;

        const programNames = Array.isArray(workspace.programs)
            ? workspace.programs
            : [];

        let programPaths = Array.isArray(workspace.programPaths)
            ? workspace.programPaths
            : [];

        if (programPaths.length !== programNames.length) {
            const matchedPrograms =
                programNames.length > 0
                    ? this.searchPrograms(programNames)
                    : [];
            const remainingMatches = [...matchedPrograms];

            programPaths = programNames.map((programName) => {
                const matchIndex = remainingMatches.findIndex(
                    (entry) =>
                        entry.name.toLowerCase() === programName.toLowerCase()
                );

                if (matchIndex >= 0) {
                    const match = remainingMatches.splice(matchIndex, 1)[0];
                    return match.path;
                }

                return null;
            });

            workspace.programPaths = programPaths;
        }

        const programEntries = programNames.map((name, index) => ({
            name,
            path: programPaths[index],
        }));

        const launchResults = {};

        if (programEntries.length > 0) {
            launchResults.programs = await this.launchPrograms(programEntries);
        }

        if (workspace.links.length > 0) {
            launchResults.links = await this.launchBrowserLinks(
                workspace.links
            );
        }

        workspace.usage_count++;
        workspace.last_used = new Date().toISOString();
        this.store.set(`workspaces.${workspace.id}`, workspace);

        logger.debug(
            "WorkspaceService",
            `Launched workspace: ${workspace.name}`
        );

        const failedProgramsCount = launchResults.programs?.failed?.length || 0;

        return {
            status: failedProgramsCount > 0 ? "partial" : "success",
            launch_results: launchResults,
        };
    }

    async launchPrograms(programEntries) {
        logger.debug("WorkspaceService", "Launching programs", programEntries);
        const launched = [];
        const failed = [];
        const platform = os.platform();

        for (const entry of programEntries) {
            const { name, path: programPath } = entry;

            if (!programPath) {
                failed.push({ name, reason: "Program path not resolved" });
                continue;
            }

            try {
                switch (platform) {
                    case "win32":
                        if (programPath.endsWith(".lnk")) {
                            spawn("cmd", ["/c", "start", "", programPath], {
                                shell: true,
                                detached: true,
                            });
                        } else {
                            spawn(programPath, [], { detached: true });
                        }
                        break;

                    case "darwin":
                        if (programPath.endsWith(".app")) {
                            spawn("open", [programPath], { detached: true });
                        } else {
                            spawn(programPath, [], { detached: true });
                        }
                        break;

                    case "linux":
                        if (programPath.endsWith(".desktop")) {
                            spawn("gtk-launch", [path.basename(programPath)], {
                                detached: true,
                            });
                        } else {
                            spawn(programPath, [], { detached: true });
                        }
                        break;

                    default:
                        spawn(programPath, [], { detached: true });
                        break;
                }

                launched.push(name);
            } catch (error) {
                logger.error(
                    "WorkspaceService",
                    `Failed to launch program '${name}': ${error.message}`
                );
                failed.push({ name, reason: error.message });
            }
        }

        return {
            launched,
            failed,
            total_requested: programEntries.length,
            total_launched: launched.length,
        };
    }

    async launchBrowserLinks(links) {
        const launched = [];
        const failed = [];

        for (let link of links) {
            if (!link.startsWith("http://") && !link.startsWith("https://")) {
                if (link.startsWith("localhost")) {
                    link = `http://${link}`;
                } else if (link.includes(".") && !link.startsWith("www.")) {
                    link = `https://${link}`;
                } else if (link.startsWith("www.")) {
                    link = `https://${link}`;
                }
            }

            await shell.openExternal(link);
            launched.push(link);
        }

        return {
            launched,
            failed,
            total_requested: links.length,
            total_launched: launched.length,
        };
    }

    /**
     * Get all workspaces
     * @returns {Object} - Result with status and workspaces array
     */
    getAllWorkspaces() {
        try {
            const workspacesData = this.store.get("workspaces", {});
            const workspaces = Object.values(workspacesData);
            return { data: workspaces };
        } catch (error) {
            console.error("[WORKSPACE] Error getting workspaces:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get a specific workspace by ID or name
     * @param {string} id - Identifier string of the workspace
     * @returns {Object} - Result with status and workspace data
     */
    getWorkspace(id) {
        try {
            const allWorkspacesResult = this.getAllWorkspaces();

            if (allWorkspacesResult.status == "error") {
                return allWorkspacesResult;
            }

            const allWorkspaces = allWorkspacesResult.data;

            const workspace = allWorkspaces.find(
                (ws) => ws.id === id || ws.name === id
            );

            if (!workspace) {
                return { status: "error", message: "Workspace not found" };
            }

            return { data: workspace };
        } catch (error) {
            console.error("[WORKSPACE] Error getting workspace:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Search workspaces
     * @param {Object} requestData - Request data containing query
     * @returns {Object} - Result with status and matching workspaces array
     */
    searchWorkspaces(requestData) {
        const { query } = requestData;
        try {
            const queryLower = query.toLowerCase();
            const allWorkspacesResult = this.getAllWorkspaces();
            if (allWorkspacesResult.status == "error") {
                return allWorkspacesResult;
            }

            const allWorkspaces = allWorkspacesResult.data;

            const workspaces = allWorkspaces.filter(
                (ws) =>
                    ws.name.toLowerCase().includes(queryLower) ||
                    (ws.description &&
                        ws.description.toLowerCase().includes(queryLower)) ||
                    ws.programs.some((p) =>
                        p.toLowerCase().includes(queryLower)
                    ) ||
                    ws.links.some((l) => l.toLowerCase().includes(queryLower))
            );

            return { data: workspaces };
        } catch (error) {
            console.error("[WORKSPACE] Error searching workspaces:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Delete a workspace
     * @param {Object} requestData - Request data containing identifier
     * @returns {Object} - Result with status
     */
    deleteWorkspace(requestData) {
        const { id } = requestData;
        const workspaceResult = this.getWorkspace(id);

        if (workspaceResult.status == "error") {
            return workspaceResult;
        }

        const workspace = workspaceResult.data;

        this.store.delete(`workspaces.${workspace.id}`);

        logger.debug(
            "WorkspaceService",
            `Deleted workspace: ${workspace.name} (${workspace.id})`
        );

        return { status: "success" };
    }

    /**
     * Clear all workspaces
     * @returns {Object} - Result with status and count
     */
    clearAllWorkspaces() {
        try {
            const allWorkspacesResult = this.getAllWorkspaces();
            if (allWorkspacesResult.status == "error") {
                return allWorkspacesResult;
            }

            const allWorkspaces = allWorkspacesResult.data;
            const count = allWorkspaces.length;
            this.store.delete("workspaces");

            logger.debug(`[WORKSPACE] Cleared ${count} workspace(s)`);

            return { status: "success" };
        } catch (error) {
            console.error("[WORKSPACE] Error clearing workspaces:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get workspace statistics
     * @returns {Object} - Result with status and workspace statistics
     */
    getStats() {
        try {
            const allWorkspacesResult = this.getAllWorkspaces();
            if (allWorkspacesResult.status == "error") {
                return allWorkspacesResult;
            }

            const allWorkspaces = allWorkspacesResult.data;
            const stats = {
                total_workspaces: allWorkspaces.length,
                workspaces_with_programs: allWorkspaces.filter(
                    (ws) => ws.programs.length > 0
                ).length,
                workspaces_with_links: allWorkspaces.filter(
                    (ws) => ws.links.length > 0
                ).length,
                workspace_names: allWorkspaces.map((ws) => ws.name),
            };

            return { data: stats };
        } catch (error) {
            console.error("[WORKSPACE] Error getting stats:", error);
            return { status: "error", message: error.message };
        }
    }
}

let workspaceService = null;

/**
 * @description Get the singleton workspace service instance.
 * @returns {WorkspaceService} The workspace service instance.
 */
async function getWorkspaceService() {
    if (!workspaceService) {
        logger.debug("WorkspaceService", "Initializing workspace service");
        workspaceService = new WorkspaceService();
        await workspaceService.initialize();
        logger.success("WorkspaceService", "Workspace service ready");
    }
    return workspaceService;
}

module.exports = { getWorkspaceService };
