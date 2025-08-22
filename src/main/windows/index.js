const { getMainWindow, createMainWindow } = require("./main-window");
const { getOrbWindow, setOrbWindow, createOrbWindow } = require("./orb-window");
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
    // Parallelize window creation to improve startup time
    const [mainWindow, orbWindow, overlayWindow] = await Promise.all([
        createMainWindow(),
        createOrbWindow(),
        createOverlayWindow(),
    ]);

    return { mainWindow, orbWindow, overlayWindow };
}

module.exports = {
    createWindows,
    getMainWindow,
    getOrbWindow,
    setOrbWindow,
    createOverlayWindow,
    showOverlay,
    hideOverlay,
    getOverlayWindow,
    destroyOverlay,
};
