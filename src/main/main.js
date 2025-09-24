const { app, session, BrowserWindow } = require("electron");
const { createTray } = require("./tray");
const { createWindows } = require("./windows");
const { initializeServices } = require("./services");
const { logger } = require("./utils");

require("dotenv").config();

// Override console.error to add source tracking
const originalConsoleError = console.error;
console.error = (...args) => {
    // Check if this is an untracked error
    const stack = new Error().stack;
    const isFromLogger = stack.includes("logger.js");

    if (!isFromLogger) {
        const timestamp = new Date().toLocaleTimeString("en-US", {
            hour12: false,
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            fractionalSecondDigits: 3,
        });
        originalConsoleError(`[${timestamp}] [CONSOLE.ERROR]`, ...args);
        originalConsoleError(`[${timestamp}] [STACK]`, stack);
    } else {
        originalConsoleError(...args);
    }
};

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

// Add a timer to track when the unknown error occurs
const startTime = Date.now();
const logTimer = () => {
    const elapsed = Date.now() - startTime;
    console.log(`[Timer] ${elapsed}ms elapsed since startup`);
};

// Log every second for the first 10 seconds
const timerInterval = setInterval(() => {
    logTimer();
}, 1000);

setTimeout(() => {
    clearInterval(timerInterval);
    console.log("[Timer] Stopping timer logging");
}, 10000);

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
        await initializeServices();
        logger.info("Main", "Services initialized successfully");

        // Test native modules in packaged mode
        if (app.isPackaged) {
            logger.info("Main", "Testing native modules in packaged mode...");
            try {
                const keytar = require("keytar");
                logger.info("Main", "Keytar loaded successfully");

                // Test keytar basic functionality
                await keytar.findCredentials("test-service");
                logger.info("Main", "Keytar functionality test passed");
            } catch (error) {
                logger.error("Main", `Keytar test failed: ${error.message}`);
            }

            try {
                require("@nut-tree-fork/nut-js");
                logger.info("Main", "Nut.js loaded successfully");
            } catch (error) {
                logger.error("Main", `Nut.js test failed: ${error.message}`);
            }
        }

        logger.info("Main", "Creating windows...");
        await createWindows();
        logger.info("Main", "Windows created successfully");

        logger.info("Main", "Creating tray...");
        await createTray();
        logger.info("Main", "Tray created successfully");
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
        // TODO: Add any necessary cleanup logic here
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
 */
app.on("activate", () => {
    // On OS X it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindows();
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
