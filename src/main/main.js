const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");
const { app, session, BrowserWindow } = require("electron");

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require("electron-squirrel-startup")) {
    app.quit();
}

const { createTray } = require("./tray");
const { initializeServices, getServerInstance } = require("./services");
const { logger } = require("./utils");

function loadEnvironmentVariables() {
    const searchPaths = [];

    if (app.isPackaged) {
        searchPaths.push(path.join(process.resourcesPath, ".env"));
        searchPaths.push(
            path.join(process.resourcesPath, "app.asar.unpacked", ".env")
        );
        searchPaths.push(path.join(app.getAppPath(), ".env"));
    } else {
        searchPaths.push(path.join(process.cwd(), ".env"));
        searchPaths.push(path.join(__dirname, "..", "..", ".env"));
    }

    for (const candidate of searchPaths) {
        if (candidate && fs.existsSync(candidate)) {
            dotenv.config({ path: candidate });
            logger.info(
                "Main",
                `Loaded environment variables from ${candidate}`
            );
            return;
        }
    }

    dotenv.config();
    logger.warn(
        "Main",
        "Loaded default environment variables; .env file not found."
    );
}

loadEnvironmentVariables();

// Global error handlers for debugging
process.on("uncaughtException", (error) => {
    logger.error("Main", `Uncaught Exception: ${error.message}`);
    logger.error("Main", `Stack: ${error.stack}`);
    console.error("UNCAUGHT EXCEPTION:", error);
});

process.on("unhandledRejection", (reason, promise) => {
    logger.error("Main", `Unhandled Rejection at: ${promise}`);
    logger.error("Main", `Reason: ${reason}`);
    console.error("UNHANDLED REJECTION:", reason);
});

// Track cleanup state to prevent infinite loop
let isCleaningUp = false;

/**
 * @description Initializes the application, including services, windows, and tray.
 * @returns {Promise<void>} A promise that resolves when initialization is complete.
 */
async function initialize() {
    logger.info("Main", "Starting Luna AI initialization...");

    try {
        logger.info("Main", "Initializing services...");
        global.lunaServices = await initializeServices();
        logger.success("Main", "All services initialized successfully");

        logger.info("Main", "Creating tray...");
        await createTray();
        logger.success("Main", "Tray created successfully");
    } catch (error) {
        logger.error("Main", `Initialization failed: ${error.message}`);
        logger.error("Main", `Stack: ${error.stack}`);
        console.error("FULL ERROR OBJECT:", error);
        console.error("ERROR TYPE:", typeof error);
        console.error("ERROR CONSTRUCTOR:", error.constructor.name);
        console.error(
            "ERROR STRINGIFIED:",
            JSON.stringify(error, Object.getOwnPropertyNames(error))
        );

        // Additional logging for packaged environment
        if (app.isPackaged) {
            console.error("PACKAGED MODE ERROR DETAILS:");
            console.error("- Error message:", error.message);
            console.error("- Error name:", error.name);
            console.error("- Error cause:", error.cause);
            console.error("- Error code:", error.code);
        }

        app.quit();
    }

    logger.success("Main", "Luna AI initialized and ready");
}

// Entry point
app.whenReady().then(() => {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
        callback({
            responseHeaders: {
                ...details.responseHeaders,
                // WARNING: The current Content-Security-Policy is permissive and should be
                // tightened for production.
                "Content-Security-Policy": [
                    "default-src 'self' 'unsafe-inline'; connect-src 'self' file: luna-asset: http://localhost:* ws://localhost:* wss://localhost:* ws://192.168.1.23:* https://*.picovoice.ai https://*.picovoice.net https://kmp1.picovoice.net wss://*.picovoice.ai wss://*.picovoice.net https://generativelanguage.googleapis.com https://*.googleapis.com https://api.openweathermap.org https://*.openweathermap.org wss://luna-ai-server.onrender.com wss://luna-ai-server-e32wusaf5a-uc.a.run.app https://luna-ai-server-e32wusaf5a-uc.a.run.app wss://connect.browserbase.com; media-src 'self' blob:; script-src 'self' 'unsafe-eval' 'unsafe-inline' http://localhost:3000 blob:; script-src-elem 'self' 'unsafe-inline' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;",
                ],
            },
        });
    });
    initialize();
});

/**
 * @description Sets the app.isQuitting flag when the app is about to quit.
 * This ensures that windows close properly during app shutdown.
 */
app.on("before-quit", async (event) => {
    // If we're already cleaning up, allow the quit to proceed
    if (isCleaningUp) {
        return;
    }

    // Prevent immediate quit to allow cleanup
    event.preventDefault();
    isCleaningUp = true;
    app.isQuitting = true;

    logger.info("Main", "App is quitting, cleaning up services...");

    try {
        // Try to get the server instance directly, in case global.lunaServices wasn't fully initialized
        const localServerService =
            global.lunaServices?.localServerService || getServerInstance();

        if (localServerService) {
            await localServerService.stop();
            logger.info("Main", "Local server stopped");
        }
        logger.success("Main", "Services cleaned up successfully");
    } catch (error) {
        logger.error("Main", `Error during cleanup: ${error.message}`);
    } finally {
        app.quit();
    }
});

if (require("electron-squirrel-startup")) {
    app.quit();
}

/**
 * @description Quits the app when all windows are closed, except on macOS.
 */
app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
        app.quit();
    }
});

/**
 * @description Re-creates windows when the app is activated with no windows open.
 * This is common on macOS when the dock icon is clicked.
 * Note: Windows are now managed by EventsService, so we don't recreate them here.
 */
app.on("activate", () => {
    // On OS X it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    // However, windows are now managed by EventsService during initialization
    if (
        process.platform === "darwin" &&
        BrowserWindow.getAllWindows().length === 0
    ) {
        logger.info(
            "Main",
            "macOS activate with no windows - windows are managed by EventsService"
        );
    }
});

/**
 * @description Handle unexpected process termination
 */
process.on("SIGINT", async () => {
    logger.info("Main", "Received SIGINT, cleaning up...");
    app.quit();
});

process.on("SIGTERM", async () => {
    logger.info("Main", "Received SIGTERM, cleaning up...");
    app.quit();
});
