const { getSettingsService } = require("./user/settings-service.js");
const { getCredentialsService } = require("./user/credentials-service.js");
const { getReminderService } = require("./user/reminder-service.js");
const { getEventsService } = require("./events-service.js");
const {
    getStreamingServerService,
} = require("./agent/runner/streaming-server-service.js");
const {
    getDesktopCapturerService,
} = require("./agent/runner/desktop-capturer-service.js");
const logger = require("../utils/logger");

/**
 * @description Initializes all application services.
 * @returns {Promise<Object>} A promise that resolves with an object containing all service instances.
 */
async function initializeServices() {
    const eventsService = await getEventsService();
    const credentialsService = getCredentialsService();

    await initializeCredentialsFromEnv();

    const settingsService = getSettingsService();
    const streamingServerService = getStreamingServerService();
    const desktopCapturerService = getDesktopCapturerService();

    const reminderService = await getReminderService();

    // Start the streaming server
    const serverStarted = await streamingServerService.startServer();
    if (!serverStarted) {
        logger.error("Services", "Failed to start streaming server");
    }

    return {
        credentialsService,
        settingsService,
        reminderService,
        eventsService,
        streamingServerService,
        desktopCapturerService,
    };
}

/**
 * @description Initializes credentials from environment variables.
 * @returns {Promise<void>} A promise that resolves when credentials are initialized.
 */
async function initializeCredentialsFromEnv() {
    const credentialsService = getCredentialsService();

    // Define a map of credential keys to environment variable names
    const credentialsToStore = {
        "discord-client-id": process.env.DISCORD_CLIENT_ID,
        "discord-client-secret": process.env.DISCORD_CLIENT_SECRET,
        "notion-client-id": process.env.NOTION_CLIENT_ID,
        "notion-client-secret": process.env.NOTION_CLIENT_SECRET,
        "weather-api-key": process.env.WEATHERAPI_KEY,
        "gemini-key": process.env.GEMINI_API_KEY,
        "picovoice-key": process.env.PICOVOICE_ACCESS_KEY,
    };

    for (const [key, value] of Object.entries(credentialsToStore)) {
        if (value) {
            await credentialsService.setCredentials(key, value);
        }
    }
}

module.exports = {
    initializeServices,
    getCredentialsService,
    getSettingsService,
    getReminderService,
    getEventsService,
    getStreamingServerService,
};
