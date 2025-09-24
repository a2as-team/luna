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
    getSettingsService();
    await getAuthService(); // Initialize auth service and restore any persisted tokens
    await getReminderService();
    await getMemoryService();
    getOverlayService();
    await getMCPManagerService();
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
