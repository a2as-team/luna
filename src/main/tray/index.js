const { app, Menu, Tray } = require("electron");
const path = require("path");
const { getMainWindow, createMainWindow } = require("../windows/main-window");
const { getResourcesPath } = require("../utils");

/**
 * @description Creates the system tray icon and menu.
 * @returns {Promise<Electron.Tray>} A promise that resolves with the created tray.
 * @throws {Error} If tray creation fails.
 */
async function createTray() {
    const iconPath = path.join(
        getResourcesPath(),
        "assets",
        "images",
        "luna-tray.png"
    );
    const tray = new Tray(iconPath);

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
}

module.exports = {
    createTray,
};
