const { getSettingsService } = require("./user/settings-service.js");
const { getCredentialsService } = require("./user/credentials-service.js");
const { getWeatherService } = require("./user/weather-service.js");
const { getReminderService } = require("./user/reminder-service.js");
const { getMemoryService } = require("./user/memory-service.js");
const { getWorkspaceService } = require("./user/workspace-service.js");
const { getEventsService } = require("./events-service.js");
const { getAutomationService } = require("./overlay/automation-service.js");
const { getOverlayService } = require("./overlay");
const { getMCPManagerService } = require("./agent/mcp-manager-service.js");
const {
    getLocalServerService,
    getServerInstance,
} = require("./system/local-server-service.js");

/**
 * @description Initializes all application services.
 * @returns {Promise<Object>} A promise that resolves with an object containing all service instances.
 */
async function initializeServices() {
    const settingsService = getSettingsService();
    const credentialsService = getCredentialsService();
    const weatherService = getWeatherService();
    const automationService = getAutomationService();

    const localServerService = await getLocalServerService();
    const mcpManagerService = await getMCPManagerService();
    const workspaceService = await getWorkspaceService();
    const memoryService = await getMemoryService();
    const reminderService = await getReminderService();
    const eventsService = await getEventsService();
    const overlayService = await getOverlayService();

    return {
        settingsService,
        credentialsService,
        weatherService,
        automationService,
        localServerService,
        mcpManagerService,
        workspaceService,
        memoryService,
        reminderService,
        eventsService,
        overlayService,
    };
}

module.exports = {
    initializeServices,
    getCredentialsService,
    getWeatherService,
    getSettingsService,
    getReminderService,
    getMemoryService,
    getWorkspaceService,
    getEventsService,
    getAutomationService,
    getOverlayService,
    getMCPManagerService,
    getLocalServerService,
    getServerInstance,
};
