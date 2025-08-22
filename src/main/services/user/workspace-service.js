const Store = require("electron-store").default;
const { spawn } = require("child_process");
const { shell } = require("electron");
const path = require("path");
const os = require("os");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");

/**
 * @class WorkspaceService
 * @description A service for managing user workspaces with program launching and organization.
 */
class WorkspaceService {
    constructor() {
        this.store = new Store({
            name: "luna-workspaces",
            encryptionKey: "luna-workspaces-key",
            clearInvalidConfig: true,
        });

        this.programIndex = new Map();
        this.initialized = false;
    }

    async initialize() {
        await this.buildProgramIndex();
        this.initialized = true;
        console.log("[WORKSPACE] Service initialized with program indexing");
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

        const aliases = {
            calculator: ["calc", "calculator"],
            notepad: ["notepad", "notepad++", "text editor"],
            browser: ["chrome", "firefox", "edge", "msedge"],
            terminal: ["cmd", "powershell", "bash"],
            "file manager": ["explorer", "file explorer"],
            paint: ["mspaint", "paint"],
        };

        for (const programName of programNames) {
            const searchTerms = [programName.toLowerCase()];

            if (aliases[programName.toLowerCase()]) {
                searchTerms.push(...aliases[programName.toLowerCase()]);
            }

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
        query = query.toLowerCase().trim();
        target = target.toLowerCase().trim();

        if (query === target) return 1.0;
        if (query.includes(target) || target.includes(query)) return 0.8;

        const queryChars = new Set(query);
        const targetChars = new Set(target);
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

        const foundPrograms =
            programs.length > 0 ? this.searchPrograms(programs) : [];

        let workspaceName = name;
        if (!workspaceName) {
            const components = [];
            if (foundPrograms.length > 0) {
                components.push(
                    ...foundPrograms.slice(0, 2).map((p) => p.found_name)
                );
            }
            if (links.length > 0) {
                components.push(
                    ...links.slice(0, 2).map((link) => {
                        const url = new URL(
                            link.startsWith("http") ? link : `https://${link}`
                        );
                        return url.hostname.replace("www.", "").split(".")[0];
                    })
                );
            }
            workspaceName =
                components.length > 0
                    ? `Workspace_${components.join("-")}`.substring(0, 50)
                    : "Custom_Workspace";
        }

        const workspace = {
            id: uuidv4(),
            name: workspaceName,
            description,
            programs,
            links,
            usage_count: 0,
            created_at: new Date().toISOString(),
            last_used: null,
        };

        this.store.set(`workspaces.${workspace.id}`, workspace);

        console.log(
            `[WORKSPACE] Created workspace: ${workspaceName} (${workspace.id})`
        );
        return {
            status: "success",
            workspace,
            found_programs: foundPrograms.map((p) => ({
                requested: p.name,
                found: p.found_name,
                path: p.path,
                score: p.score,
            })),
        };
    }

    /**
     * Launch a workspace
     * @param {string} workspaceId - Workspace ID or name
     * @returns {Object} - Result with status and launch results
     */
    async launchWorkspace(workspaceId) {
        const workspace = this.getWorkspace(workspaceId);
        if (!workspace) {
            return {
                status: "error",
                message: `Workspace not found: ${workspaceId}`,
            };
        }

        const foundPrograms =
            workspace.programs.length > 0
                ? this.searchPrograms(workspace.programs)
                : [];

        const launchResults = {};

        if (foundPrograms.length > 0) {
            launchResults.programs = await this.launchPrograms(foundPrograms);
        }

        if (workspace.links.length > 0) {
            launchResults.links = await this.launchBrowserLinks(
                workspace.links
            );
        }

        workspace.usage_count++;
        workspace.last_used = new Date().toISOString();
        this.store.set(`workspaces.${workspace.id}`, workspace);

        console.log(`[WORKSPACE] Launched workspace: ${workspace.name}`);
        return {
            status: "success",
            workspace_name: workspace.name,
            launch_results: launchResults,
        };
    }

    async launchPrograms(programs) {
        const launched = [];
        const failed = [];
        const platform = os.platform();

        for (const program of programs) {
            const programPath = program.path;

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
            }

            launched.push(program.found_name);
        }

        return {
            launched,
            failed,
            total_requested: programs.length,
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
     * @returns {Array} - Array of all workspaces
     */
    getAllWorkspaces() {
        const workspacesData = this.store.get("workspaces", {});
        return Object.values(workspacesData);
    }

    /**
     * Get a specific workspace by ID or name
     * @param {string} identifier - Workspace ID or name
     * @returns {Object|null} - The workspace or null if not found
     */
    getWorkspace(identifier) {
        const allWorkspaces = this.getAllWorkspaces();
        return (
            allWorkspaces.find(
                (ws) => ws.id === identifier || ws.name === identifier
            ) || null
        );
    }

    /**
     * Search workspaces
     * @param {string} query - Search query
     * @returns {Array} - Array of matching workspaces
     */
    searchWorkspaces(query) {
        const queryLower = query.toLowerCase();
        const allWorkspaces = this.getAllWorkspaces();

        return allWorkspaces.filter(
            (ws) =>
                ws.name.toLowerCase().includes(queryLower) ||
                (ws.description &&
                    ws.description.toLowerCase().includes(queryLower)) ||
                ws.programs.some((p) => p.toLowerCase().includes(queryLower)) ||
                ws.links.some((l) => l.toLowerCase().includes(queryLower))
        );
    }

    /**
     * Delete a workspace
     * @param {string} identifier - Workspace ID or name
     * @returns {Object} - Result with status
     */
    deleteWorkspace(identifier) {
        const workspace = this.getWorkspace(identifier);
        if (!workspace) {
            return {
                status: "error",
                message: `Workspace not found: ${identifier}`,
            };
        }

        this.store.delete(`workspaces.${workspace.id}`);
        console.log(
            `[WORKSPACE] Deleted workspace: ${workspace.name} (${workspace.id})`
        );
        return { status: "success" };
    }

    /**
     * Clear all workspaces
     * @returns {Object} - Result with status and count
     */
    clearAllWorkspaces() {
        const allWorkspaces = this.getAllWorkspaces();
        const count = allWorkspaces.length;
        this.store.delete("workspaces");

        console.log(`[WORKSPACE] Cleared ${count} workspace(s)`);
        return { status: "success", deleted_count: count };
    }

    /**
     * Get workspace statistics
     * @returns {Object} - Workspace statistics
     */
    getStats() {
        const allWorkspaces = this.getAllWorkspaces();
        return {
            total_workspaces: allWorkspaces.length,
            workspaces_with_programs: allWorkspaces.filter(
                (ws) => ws.programs.length > 0
            ).length,
            workspaces_with_links: allWorkspaces.filter(
                (ws) => ws.links.length > 0
            ).length,
            workspace_names: allWorkspaces.map((ws) => ws.name),
        };
    }
}

let workspaceService = null;

/**
 * @description Get the singleton workspace service instance.
 * @returns {WorkspaceService} The workspace service instance.
 */
async function getWorkspaceService() {
    if (!workspaceService) {
        workspaceService = new WorkspaceService();
        await workspaceService.initialize();
    }
    return workspaceService;
}

module.exports = { getWorkspaceService };
