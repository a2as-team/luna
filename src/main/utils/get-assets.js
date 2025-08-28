const path = require("path");
const { app } = require("electron");
const fs = require("fs");
const isPackaged = app.isPackaged;

/**
 * @description Get asset paths for both resources and assets.
 * @param {string} assetName - The name/path of the asset.
 * @param {string|null} assetType - Optional asset type ('images', 'audio', 'models', etc.).
 *                                  If null, treats as resource path for app files.
 * @returns {string} Absolute path to the asset.
 */
function getAsset(assetName, assetType = null) {
    // Security: validate inputs
    if (!assetName) {
        throw new Error("Asset name is required");
    }

    // Prevent directory traversal
    if (assetName.includes("..") || (assetType && assetType.includes(".."))) {
        throw new Error("Invalid asset path");
    }

    if (assetType === null) {
        // Resource path behavior - for app files (HTML, JS, etc.)
        if (!isPackaged) {
            // Development: files are in the source directory structure
            return path.join(process.cwd(), "src", "renderer", assetName);
        } else {
            // Production: files are in the app resources
            return path.join(process.resourcesPath, "app", assetName);
        }
    } else {
        // Asset path behavior - for static assets (images, audio, models, etc.)
        const basePath = !isPackaged
            ? path.join(process.cwd(), "assets")
            : path.join(app.getAppPath(), "assets");

        return path.join(basePath, assetType, assetName);
    }
}

/**
 * @description Get keys/credentials from the credentials service.
 * @param {string} keyName - The name of the key to retrieve.
 * @returns {Promise<string | null>} The requested credential/key.
 */
function getKey(keyName) {
    const {
        getCredentialsService,
    } = require("../services/user/credentials-service");
    const credentialsService = getCredentialsService();
    return credentialsService.getCredentials(`${keyName}-key`);
}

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

module.exports = {
    getAsset,
    getKey,
    getPythonExecutablePath,
    getServerExecutablePath
};