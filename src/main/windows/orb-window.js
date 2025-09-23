const { BrowserWindow, screen, app, ipcMain } = require("electron");
const { getAsset } = require("../utils");
const dragAddon = require("electron-click-drag-plugin");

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

        if (!app.isPackaged) {
            orbWindow.loadURL(ORB_WINDOW_WEBPACK_ENTRY);
        } else {
            orbWindow.loadFile(getAsset("orb/index.html"));
        }

        orbWindow.hide();

        ipcMain.on("start-drag", () => {
            try {
                const hwndBuffer = orbWindow.getNativeWindowHandle();
                const windowId =
                    process.platform === "linux"
                        ? hwndBuffer.readUInt32LE(0)
                        : hwndBuffer;

                dragAddon.startDrag(windowId);
            } catch (error) {
                console.error("Error starting drag:", error);
            }
        });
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
