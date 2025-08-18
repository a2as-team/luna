const { EventEmitter } = require("events");
const { ipcMain, app } = require("electron");
const { getMainWindow, getOrbWindow } = require("../windows");
const logger = require("../utils/logger");

const { getScreenSources, getPrimaryScreenSource } = require("../commands");

const { getKey } = require("../utils/get-key");
const { getAsset } = require("../utils/get-asset");

const {
    updateSetting,
    getAllSettings,
    getSetting,
} = require("../utils/manage-settings");

let eventsService = null;

/**
 * @class EventsService
 * @description Centralized Events Service
 * Handles all event communication between main process components
 * and between main process and renderer process
 * @extends EventEmitter
 */
class EventsService extends EventEmitter {
    /**
     * @description Creates an instance of EventsService.
     */
    constructor() {
        super();

        this.debugMode = !app.isPackaged;
    }

    /**
     * @description Initialize the events service.
     */
    initialize() {
        this._setupIpcHandlers();
    }

    /**
     * @description Centralized error logging function
     * @param {Error|string} error - The error to log
     * @param {string} source - The source of the error
     */
    logError(error, source = "unknown") {
        const errorMessage = error instanceof Error ? error.message : error;

        logger.error(`${source}`, `${errorMessage}`);
    }

    /**
     * @description Set up IPC handlers for renderer communication
     * @private
     */
    _setupIpcHandlers() {
        const invokeHandlers = {
            "get-all-settings": getAllSettings,
            "get-setting": getSetting,
            error: this.logError,
            "get-key": getKey,
            "get-asset": (type, ...args) => getAsset(args[0], type),
            "screen-capturer:get-sources": getScreenSources,
            "screen-capturer:get-primary-source": getPrimaryScreenSource,
            "reminder:save": this.handleSaveReminder.bind(this),
            "reminder:list": this.handleListReminders.bind(this),
            "reminder:update": this.handleUpdateReminder.bind(this),
            "reminder:delete": this.handleDeleteReminder.bind(this),
        };

        for (const [name, handler] of Object.entries(invokeHandlers)) {
            ipcMain.handle(name, async (event, ...args) => {
                try {
                    return await handler(...args);
                } catch (error) {
                    this.logError(error, `IPC:${name}`);
                    throw error;
                }
            });
        }

        const commandHandlers = {
            "show-orb": this.showOrbWindow,
            "hide-orb": this.hideOrbWindow,
            "update-setting": updateSetting,
        };

        for (const [name, handler] of Object.entries(commandHandlers)) {
            ipcMain.on(name, (event, ...args) => handler(...args));
        }
    }

    /**
     * @description Handle saving a new reminder
     * @param {Object} reminderData - The reminder data to save
     * @returns {Promise<Object>} Result with status and reminder
     */
    async handleSaveReminder(reminderData) {
        try {
            const { getReminderService } = require("./user/reminder-service");
            const reminderService = await getReminderService();
            return await reminderService.saveReminder(reminderData);
        } catch (error) {
            this.logError(error, "EventsService:handleSaveReminder");
            return { status: "error", message: error.message };
        }
    }

    /**
     * @description Handle listing all reminders
     * @returns {Promise<Array>} Array of all reminders
     */
    async handleListReminders() {
        try {
            const { getReminderService } = require("./user/reminder-service");
            const reminderService = await getReminderService();
            return reminderService.getAllReminders();
        } catch (error) {
            this.logError(error, "EventsService:handleListReminders");
            return [];
        }
    }

    /**
     * @description Handle updating an existing reminder
     * @param {string} id - Reminder ID
     * @param {Object} updates - Updates to apply
     * @returns {Promise<Object>} Result with status and updated reminder
     */
    async handleUpdateReminder(id, updates) {
        try {
            const { getReminderService } = require("./user/reminder-service");
            const reminderService = await getReminderService();
            return await reminderService.updateReminder(id, updates);
        } catch (error) {
            this.logError(error, "EventsService:handleUpdateReminder");
            return { status: "error", message: error.message };
        }
    }

    /**
     * @description Handle deleting a reminder
     * @param {string} id - Reminder ID
     * @returns {Promise<Object>} Result with status
     */
    async handleDeleteReminder(id) {
        try {
            const { getReminderService } = require("./user/reminder-service");
            const reminderService = await getReminderService();
            return reminderService.deleteReminder(id);
        } catch (error) {
            this.logError(error, "EventsService:handleDeleteReminder");
            return { status: "error", message: error.message };
        }
    }

    /**
     * @description Emit an event with logging
     * @param {string} eventName - Name of the event
     * @param {any} payload - Event payload
     * @returns {boolean} Whether the event had listeners
     */
    emit(eventName, payload) {
        return super.emit(eventName, payload);
    }

    /**
     * @description Send an event to the renderer process
     * @param {string} windowName - Window name ('main' or 'orb')
     * @param {string} channel - Channel name
     * @param {any} data - Event data
     */
    sendToRenderer(windowName, channel, data) {
        const window = windowName === "main" ? getMainWindow() : getOrbWindow();

        if (!window || window.isDestroyed()) {
            throw new Error(`Window ${windowName} not found`);
        }

        window.webContents.send(channel, data);
    }

    /**
     * @description Show the orb window.
     */
    showOrbWindow() {
        const orbWindow = getOrbWindow();
        if (orbWindow && !orbWindow.isVisible()) {
            orbWindow.show();
        }
    }

    /**
     * @description Hide the orb window.
     */
    hideOrbWindow() {
        const orbWindow = getOrbWindow();
        if (orbWindow && orbWindow.isVisible()) {
            orbWindow.hide();
        }
    }

    /**
     * @description Trigger a proactive reminder by sending reminder data to renderer
     * Session management and orb visibility are handled by the renderer where the WebSocket connection exists
     * @param {Object} reminder - The reminder object to trigger
     * @returns {Promise<void>}
     */
    async triggerProactiveReminder(reminder) {
        try {
            console.log(
                `[EVENTS] Triggering proactive reminder: ${reminder.title}`
            );

            // Create initial message for the reminder
            const initialMessage = `It's time to deliver a reminder the user asked you to give them. Here's what they wanted to be reminded about:

"${reminder.title}" - ${reminder.description}
(They set this reminder for ${reminder.trigger_time})

Your task: Act like a helpful friend or family member giving them a gentle, natural reminder. Focus on understanding what they need to do and remind them in a warm, conversational way.

DO:
- Speak naturally as if you're checking in with a friend
- Use casual, friendly language
- Focus on the action they need to take
- Be encouraging and supportive
- Make it feel like you care about helping them

DON'T:
- Read off the title and description literally
- Sound robotic or systematic
- Say "your reminder is..." or "you have a reminder about..."
- Use formal language
- Call any reminder functions

EXAMPLES of natural reminders:
- If reminder is "call mom": "Hey! Just wanted to check in - have you had a chance to call your mom yet?"
- If reminder is "take medication": "Hi there! Time for your medication - don't forget to take it with some water."
- If reminder is "grocery shopping": "Hey! Just a friendly nudge - did you want to head out and grab those groceries today?"
- If reminder is "meeting prep": "Hope your day's going well! Just wanted to remind you about prepping for that meeting."

Remember: You're being a thoughtful friend who cares about helping them stay on top of things. Be warm, natural, and genuinely helpful.`;

            // Send reminder data to renderer - let renderer handle session management and orb visibility
            this.sendToRenderer("orb", "start-proactive-session", {
                type: "reminder",
                reminder: reminder,
                initialMessage: initialMessage,
            });

            console.log(
                `[EVENTS] Sent proactive reminder data to orb renderer`
            );
        } catch (error) {
            this.logError(error, "EventsService:triggerProactiveReminder");
        }
    }
}

/**
 * @description Create and export singleton instance
 * @returns {Promise<EventsService>} The events service instance
 */
async function getEventsService() {
    if (!eventsService) {
        eventsService = new EventsService();
        await eventsService.initialize();
    }
    return eventsService;
}

module.exports = {
    getEventsService,
};
