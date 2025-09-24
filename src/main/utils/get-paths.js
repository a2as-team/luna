const path = require("path");
const { app } = require("electron");

/**
 * Get the correct Python executable path or use direct executable
 * Returns null for executable, Python path for module execution
 */
function getPythonExecutablePath() {
    const venvPythonPath =
        process.platform != "darwin"
            ? path.join(process.cwd(), ".venv", "Scripts", "python.exe")
            : path.join(process.cwd(), ".venv", "bin", "python");

    return venvPythonPath;
}

/**
 * Get the correct path to resources directory
 * In development: use app directory
 * In production: use app.asar.unpacked directory
 */
function getResourcesPath() {
    if (!app.isPackaged) {
        return path.join(process.cwd());
    } else {
        // In production, assets are unpacked from ASAR
        return path.join(process.resourcesPath, "app.asar.unpacked");
    }
}

/**
 * Get the path to MCP server executables and config files
 * @param {string} relativePath - Relative path within assets/servers
 */
function getMCPResourcePath(relativePath = "") {
    const resourcesPath = getResourcesPath();
    return path.join(resourcesPath, "assets", "servers", relativePath);
}

function getWindowPath(windowName) {
    windowName = windowName === "main" ? "" : windowName;
    if (!app.isPackaged) {
        return `http://localhost:3000/${windowName}`;
    } else {
        return path.join(app.getAppPath(), `renderer/${windowName}/index.html`);
    }
}

module.exports = {
    getPythonExecutablePath,
    getResourcesPath,
    getMCPResourcePath,
    getWindowPath,
};
