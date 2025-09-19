const { getSettingsService } = require("./user/settings-service.js");
const { getCredentialsService } = require("./user/credentials-service.js");
const { getAuthService } = require("./user/auth-service.js");
const { getWeatherService } = require("./user/weather-service.js");
const { getReminderService } = require("./user/reminder-service.js");
const { getMemoryService } = require("./user/memory-service.js");
const { getEventsService } = require("./events-service.js");
const { getAutomationService } = require("./overlay/automation-service.js");
const { getOverlayService } = require("./overlay");
const { getMCPManagerService } = require("./agent/mcp-manager-service.js");

/**
 * @description Initializes all application services.
 * @returns {Promise<Object>} A promise that resolves with an object containing all service instances.
 */
async function initializeServices() {
    await getEventsService();
    getCredentialsService();
    await initializeCredentialsFromEnv();
    getSettingsService();
    await getAuthService(); // Initialize auth service and restore any persisted tokens
    await getReminderService();
    await getMemoryService();
    getOverlayService();
    await getMCPManagerService();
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
        "weather-widget-api-key": process.env.REACT_APP_OPENWEATHER_API_KEY,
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
    getAuthService,
    getWeatherService,
    getSettingsService,
    getReminderService,
    getMemoryService,
    getEventsService,
    getAutomationService,
    getOverlayService,
};
