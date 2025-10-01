const { BrowserWindow, screen, ipcMain, app } = require("electron");

let orbWindow = null;

/**
 * @description Creates the floating orb window.
 * @returns {Promise<Electron.BrowserWindow>} A promise that resolves with the created window.
 * @throws {Error} If window creation fails.
 */
async function createOrbWindow() {
    return new Promise((resolve) => {
        const { width } = screen.getPrimaryDisplay().workAreaSize;

        orbWindow = new BrowserWindow({
            width: 300,
            height: 300,
            x: width - 370,
            y: 100,
            frame: false, // Remove window frame/headers
            transparent: true,
            alwaysOnTop: true,
            skipTaskbar: true,
            resizable: false,
            hasShadow: false,
            roundedCorners: false,
            backgroundThrottling: false,
            webPreferences: {
                preload: ORB_WINDOW_PRELOAD_WEBPACK_ENTRY,
                contextIsolation: true,
                nodeIntegration: false,
            },
        });

        orbWindow.setAlwaysOnTop(true, "floating");
        
        if (!app.isPackaged) {
            orbWindow.webContents.once("did-finish-load", () => {
                orbWindow.webContents.openDevTools({ mode: "detach" });
            });
        }

        orbWindow.webContents.once("did-finish-load", () => {
            resolve(orbWindow);
        });

        orbWindow.webContents.on("crashed", (event, killed) => {
            console.error(
                `[OrbWindow] Renderer process crashed. Killed: ${killed}`
            );
        });

        // Always use webpack entry - it handles both dev and production URLs
        orbWindow.loadURL(ORB_WINDOW_WEBPACK_ENTRY);

        orbWindow.hide();
    });
}

/**
 * @description Gets the current orb window instance.
 * @returns {Electron.BrowserWindow|null} The orb window instance or null if it doesn't exist.
 */
function getOrbWindow() {
    return orbWindow;
}

// Set up IPC handler for getting window bounds
ipcMain.handle("get-window-bounds", () => {
    if (orbWindow) {
        return orbWindow.getBounds();
    }
    return { x: 0, y: 0, width: 400, height: 400 };
});

module.exports = {
    createOrbWindow,
    getOrbWindow,
};
