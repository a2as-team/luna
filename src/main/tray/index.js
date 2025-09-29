const { app, Menu, Tray, nativeImage } = require("electron");
const path = require("path");
const { getMainWindow, createMainWindow } = require("../windows/main-window");
const { getResourcesPath } = require("../utils");

/**
 * @description Creates a properly sized tray icon for the current platform.
 * @returns {Electron.NativeImage} A resized native image for the tray.
 */
function createTrayIcon() {
    // Choose the appropriate icon based on platform
    const iconFileName = process.platform === 'darwin' ? 'luna-tray-mac.png' : 'luna-tray.png';
    const iconPath = path.join(
        getResourcesPath(),
        "assets",
        "images",
        iconFileName
    );
    
    let image = nativeImage.createFromPath(iconPath);
    
    if (image.isEmpty()) {
        throw new Error(`Failed to load image from path '${iconPath}'`);
    }
    
    // Get the appropriate size for the current platform
    let size;
    switch (process.platform) {
        case 'darwin': // macOS
            size = 22;
            break;
        case 'win32': // Windows
            size = 16;
            break;
        case 'linux': // Linux
            size = 22;
            break;
        default:
            size = 22;
    }
    
    // Resize the image to the appropriate size
    image = image.resize({ width: size, height: size });
    
    // For macOS, mark as template image for proper dark/light mode handling
    if (process.platform === 'darwin') {
        image.setTemplateImage(true);
    }
    
    return image;
}

/**
 * @description Creates the system tray icon and menu.
 * @returns {Promise<Electron.Tray>} A promise that resolves with the created tray.
 * @throws {Error} If tray creation fails.
 */
async function createTray() {
    try {
        const trayIcon = createTrayIcon();
        const tray = new Tray(trayIcon);

        tray.setToolTip("Luna Assistant");
        tray.setContextMenu(
            Menu.buildFromTemplate([
                {
                    label: "Show",
                    click: () => {
                        const mainWindow = getMainWindow();
                        mainWindow ? mainWindow.show() : createMainWindow();
                    },
                },
                {
                    label: "Hide",
                    click: () => {
                        const mainWindow = getMainWindow();
                        if (mainWindow) {
                            mainWindow.hide();
                        }
                    },
                },
                {
                    label: "Quit",
                    click: () => {
                        app.quit();
                    },
                },
            ])
        );

        tray.on("double-click", () => {
            const mainWindow = getMainWindow();
            mainWindow ? mainWindow.show() : createMainWindow();
        });

        return tray;
    } catch (error) {
        throw new Error(`Failed to create tray: ${error.message}`);
    }
}

module.exports = {
    createTray,
};
