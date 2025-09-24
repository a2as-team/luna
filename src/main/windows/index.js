const { getMainWindow, createMainWindow } = require("./main-window");
const { getOrbWindow, createOrbWindow } = require("./orb-window");
const {
    createOverlayWindow,
    showOverlay,
    hideOverlay,
    getOverlayWindow,
    destroyOverlay,
} = require("./overlay-window");

/**
 * @description Creates all application windows in parallel.
 * @returns {Promise<{mainWindow: Electron.BrowserWindow, orbWindow: Electron.BrowserWindow, overlayWindow: Electron.BrowserWindow}>} A promise that resolves with the created windows.
 * @throws {Error} If window creation fails.
 */
async function createWindows() {
    console.log("[DEBUG] Starting window creation...");

    // Create windows sequentially for debugging
    console.log("[DEBUG] Creating main window...");
    const mainWindow = await createMainWindow();
    console.log("[DEBUG] Main window created successfully");

    // Wait a bit to see if main window causes the error
    await new Promise((resolve) => setTimeout(resolve, 1000));
    console.log("[DEBUG] Main window test delay complete");

    console.log("[DEBUG] Creating orb window...");
    const orbWindow = await createOrbWindow();
    console.log("[DEBUG] Orb window created successfully");

    // Wait a bit to see if orb window causes the error
    await new Promise((resolve) => setTimeout(resolve, 1000));
    console.log("[DEBUG] Orb window test delay complete");

    console.log("[DEBUG] Creating overlay window...");
    const overlayWindow = await createOverlayWindow();
    console.log("[DEBUG] Overlay window created successfully");

    // Wait a bit to see if overlay window causes the error
    await new Promise((resolve) => setTimeout(resolve, 1000));
    console.log("[DEBUG] Overlay window test delay complete");

    return { mainWindow, orbWindow, overlayWindow };
}

module.exports = {
    createWindows,
    getMainWindow,
    getOrbWindow,
    createOverlayWindow,
    showOverlay,
    hideOverlay,
    getOverlayWindow,
    destroyOverlay,
};
