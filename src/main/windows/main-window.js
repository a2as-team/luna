const { BrowserWindow, app } = require("electron");

let mainWindow = null;

/**
 * @description Creates the main application window.
 * @returns {Promise<Electron.BrowserWindow>} A promise that resolves with the created window.
 * @throws {Error} If window creation fails.
 */
function createMainWindow() {
    return new Promise((resolve, reject) => {
        mainWindow = new BrowserWindow({
            width: 1000,
            height: 750,
            backgroundColor: "#000000",
            titleBarStyle: "hidden",
            ...(process.platform !== "darwin" ? { titleBarOverlay: true } : {}),
            titleBarOverlay: {
                color: "#00000000",
                symbolColor: "#ffffff99",
            },
            webPreferences: {
                preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY,
                contextIsolation: true,
                nodeIntegration: false,
                enableRemoteModule: false,
                webSecurity: true,
                zoomFactor: 1.0,
            },
        });

        if (!app.isPackaged) {
            mainWindow.webContents.once("did-finish-load", () => {
                mainWindow.webContents.openDevTools({ mode: "detach" });
            });
        }

        // Enable zoom functionality for Windows
        if (process.platform !== "darwin") {
            mainWindow.webContents.on("before-input-event", (event, input) => {
                // Handle Ctrl+Plus for zoom in
                if (
                    input.control &&
                    (input.key === "Plus" || input.key === "=")
                ) {
                    const currentZoom = mainWindow.webContents.getZoomFactor();
                    if (currentZoom < 3.0) {
                        mainWindow.webContents.setZoomFactor(currentZoom + 0.1);
                    }
                    event.preventDefault();
                }
                // Handle Ctrl+Minus for zoom out
                else if (input.control && input.key === "Minus") {
                    const currentZoom = mainWindow.webContents.getZoomFactor();
                    if (currentZoom > 0.3) {
                        mainWindow.webContents.setZoomFactor(currentZoom - 0.1);
                    }
                    event.preventDefault();
                }
                // Handle Ctrl+0 for reset zoom
                else if (input.control && input.key === "0") {
                    mainWindow.webContents.setZoomFactor(1.0);
                    event.preventDefault();
                }
            });
        }

        // Resolve promise when window is ready
        mainWindow.webContents.once("did-finish-load", () => {
            resolve(mainWindow);
        });

        mainWindow.webContents.on("crashed", (event, killed) => {
            console.error(
                `[MainWindow] Renderer process crashed. Killed: ${killed}`
            );
        });

        // Reject promise if there's an error
        mainWindow.webContents.on(
            "did-fail-load",
            async (_, errorCode, errorDescription) => {
                const error = new Error(
                    `Failed to load main window: ${errorDescription} (${errorCode})`
                );

                reject(error);
            }
        );

        // Always use webpack entry - it handles both dev and production URLs
        mainWindow.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);

        mainWindow.on("closed", () => {
            mainWindow = null;
        });
    });
}

/**
 * @description Gets the current main window instance.
 * @returns {Electron.BrowserWindow|null} The main window instance or null if it doesn't exist.
 */
function getMainWindow() {
    return mainWindow;
}

module.exports = {
    createMainWindow,
    getMainWindow,
};
