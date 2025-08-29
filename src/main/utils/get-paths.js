const path = require("path");
const fs = require("fs");
const { app } = require("electron")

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
 * Get the correct path to the streaming server script or executable
 * Uses agent module in development, executable in production
 */
function getServerExecutablePath() {
    const resourcesPath = process.resourcesPath || path.join(process.cwd(), "resources");

    const executablePath = path.join(
        resourcesPath,
        "app.asar.unpacked",
        "__main__.exe"
    );

    if (fs.existsSync(executablePath)) {
        return executablePath;
    }

    throw new Error(
        `No streaming server executable found. Checked: ${executablePath}`
    );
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
    getServerExecutablePath,
    getWindowPath
};