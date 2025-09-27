const Store = require("electron-store").default;
const { v4: uuidv4 } = require("uuid");
const { logger } = require("../../utils");

/**
 * @class ReminderService
 * @description A service for storing and managing user reminders with intelligent scheduling.
 */
class ReminderService {
    constructor() {
        this.store = new Store({
            name: "luna-reminders",
            clearInvalidConfig: true,
        });

        // Track active timers for scheduled reminders
        this.activeTimers = new Map();

        // Track active intervals for repeatable reminders
        this.activeIntervals = new Map();

        // Reference to events service for proactive triggers
        this.eventsService = null;
    }

    async initialize() {
        const { getEventsService } = require("../events-service");
        this.eventsService = await getEventsService();

        await this.restoreActiveReminders();

        logger.info("[REMINDER] Reminder service initialized.");
    }

    /**
     * Save a new reminder and schedule its trigger
     * @param {Object} reminderData - The reminder data
     * @returns {Object} - Result with status and reminder
     */
    async saveReminder(reminderData) {
        try {
            const now = new Date().toISOString();
            const reminder = {
                id: uuidv4(),
                ...reminderData,
                created_at: now,
                updated_at: now,
                status: "active",
            };

            // Store in electron-store
            this.store.set(`reminders.${reminder.id}`, reminder);

            // Schedule the reminder if it's active
            if (reminder.status === "active") {
                await this.scheduleReminder(reminder);
            }

            logger.debug(
                "ReminderService",
                `Saved reminder: ${reminder.title} (${reminder.id})`
            );

            return { status: "success", reminder };
        } catch (error) {
            logger.error("[REMINDER] Error saving reminder:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get all reminders
     * @returns {Object} - Result with status and array of all reminders
     */
    getAllReminders() {
        try {
            const remindersData = this.store.get("reminders", {});
            const reminders = Object.values(remindersData);
            return { status: "success", data: reminders };
        } catch (error) {
            console.error("[REMINDER] Error getting reminders:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get a specific reminder by ID
     * @param {string} id - Reminder ID
     * @returns {Object} - Result with status and reminder data or error message
     */
    getReminder(id) {
        try {
            const reminder = this.store.get(`reminders.${id}`, null);
            if (!reminder) {
                return { status: "error", message: "Reminder not found" };
            }
            return { status: "success", data: reminder };
        } catch (error) {
            console.error("[REMINDER] Error getting reminder:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Update an existing reminder
     * @param {Object} requestData - Request data containing id and updates
     * @returns {Object} - Result with status
     */
    async updateReminder(requestData) {
        try {
            const { id, updates } = requestData;
            const reminderResult = this.getReminder(id);
            if (reminderResult.status !== "success") {
                return reminderResult;
            }

            const existingReminder = reminderResult.data;
            const updatedReminder = {
                ...existingReminder,
                ...updates,
                updated_at: new Date().toISOString(),
            };

            this.store.set(`reminders.${id}`, updatedReminder);

            this.cancelReminderScheduling(id);

            if (updatedReminder.status === "active") {
                await this.scheduleReminder(updatedReminder);
            }

            logger.debug(
                "ReminderService",
                `Updated reminder: ${updatedReminder.title} (${id})`
            );

            return { status: "success", reminder: updatedReminder };
        } catch (error) {
            logger.error("[REMINDER] Error updating reminder:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Delete a reminder
     * @param {Object} requestData - Request data containing id
     * @returns {Object} - Result with status
     */
    deleteReminder(requestData) {
        try {
            const { id } = requestData;
            const reminderResult = this.getReminder(id);

            if (reminderResult.status !== "success") {
                return reminderResult;
            }

            const reminder = reminderResult.data;

            this.cancelReminderScheduling(id);

            this.store.delete(`reminders.${id}`);

            logger.debug(
                "ReminderService",
                `Deleted reminder: ${reminder.title} (${id})`
            );
            return { status: "success" };
        } catch (error) {
            logger.error("[REMINDER] Error deleting reminder:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Schedule a reminder for execution
     * @param {Object} reminder - The reminder to schedule
     */
    async scheduleReminder(reminder) {
        const now = new Date();
        const triggerTime = new Date(reminder.trigger_time);
        const timeUntilTrigger = triggerTime.getTime() - now.getTime();

        if (reminder.type === "one-shot") {
            if (timeUntilTrigger > 0) {
                // Schedule one-time reminder
                const timer = setTimeout(async () => {
                    await this.triggerReminder(reminder);
                    this.cleanupCompletedReminder(reminder.id);
                }, timeUntilTrigger);

                this.activeTimers.set(reminder.id, timer);
                logger.debug(
                    `[REMINDER] Scheduled one-shot reminder "${reminder.title}" for ${triggerTime.toLocaleString()}`
                );
            } else {
                // Trigger immediately if in the past (missed reminder)
                logger.debug(
                    `[REMINDER] One-shot reminder "${reminder.title}" was missed, triggering immediately`
                );
                await this.triggerReminder(reminder);
                this.cleanupCompletedReminder(reminder.id);
            }
        } else if (reminder.type === "repeatable") {
            // For repeatable reminders, schedule the first occurrence
            if (timeUntilTrigger > 0) {
                const timer = setTimeout(async () => {
                    await this.triggerReminder(reminder);
                    this.scheduleNextRepeat(reminder);
                }, timeUntilTrigger);

                this.activeTimers.set(reminder.id, timer);
                logger.debug(
                    `[REMINDER] Scheduled repeatable reminder "${reminder.title}" for ${triggerTime.toLocaleString()}`
                );
            } else {
                // If first occurrence is in the past, schedule next repeat immediately
                this.scheduleNextRepeat(reminder);
            }
        }
    }

    /**
     * Schedule the next occurrence of a repeatable reminder
     * @param {Object} reminder - The repeatable reminder
     */
    scheduleNextRepeat(reminder) {
        if (!reminder.repeat_pattern) return;

        let intervalMs;
        const repeatInterval = reminder.repeat_interval || 1;

        switch (reminder.repeat_pattern) {
            case "daily":
                intervalMs = 24 * 60 * 60 * 1000 * repeatInterval;
                break;
            case "weekly":
                intervalMs = 7 * 24 * 60 * 60 * 1000 * repeatInterval;
                break;
            case "monthly":
                // Approximate month as 30 days
                intervalMs = 30 * 24 * 60 * 60 * 1000 * repeatInterval;
                break;
            default:
                console.error(
                    `[REMINDER] Unknown repeat pattern: ${reminder.repeat_pattern}`
                );
                return;
        }

        // Check if we've reached the end date
        if (reminder.end_date) {
            const endDate = new Date(reminder.end_date);
            const nextTrigger = new Date(Date.now() + intervalMs);
            if (nextTrigger > endDate) {
                logger.debug(
                    `[REMINDER] Repeatable reminder "${reminder.title}" has reached its end date`
                );
                this.cleanupCompletedReminder(reminder.id);
                return;
            }
        }

        // Set up interval for future occurrences
        const interval = setInterval(async () => {
            await this.triggerReminder(reminder);

            // Check if we should stop repeating
            if (reminder.end_date) {
                const endDate = new Date(reminder.end_date);
                const nextTrigger = new Date(Date.now() + intervalMs);
                if (nextTrigger > endDate) {
                    clearInterval(interval);
                    this.activeIntervals.delete(reminder.id);
                    this.cleanupCompletedReminder(reminder.id);
                }
            }
        }, intervalMs);

        this.activeIntervals.set(reminder.id, interval);
        logger.debug(
            "ReminderService",
            `Set up ${reminder.repeat_pattern} interval for "${reminder.title}"`
        );
    }

    /**
     * Execute a reminder trigger
     * @param {Object} reminder - The reminder to trigger
     */
    async triggerReminder(reminder) {
        const message = {
            type: "trigger_reminder",
            reminder: reminder,
            initial_message: `Hey, you asked me to remind you: ${reminder.title}`,
        };

        logger.info(
            `[REMINDER] Triggering proactive conversation with message: "${message.initial_message}"`
        );

        await this.eventsService.triggerProactiveReminder(reminder);
    }

    /**
     * Cancel scheduling for a reminder
     * @param {string} id - Reminder ID
     */
    cancelReminderScheduling(id) {
        if (this.activeTimers.has(id)) {
            clearTimeout(this.activeTimers.get(id));
            this.activeTimers.delete(id);
        }

        if (this.activeIntervals.has(id)) {
            clearInterval(this.activeIntervals.get(id));
            this.activeIntervals.delete(id);
        }
    }

    /**
     * Clean up a completed one-shot reminder
     * @param {string} id - Reminder ID
     */
    cleanupCompletedReminder(id) {
        this.cancelReminderScheduling(id);
        this.deleteReminder(id);
        logger.debug("ReminderService", `Cleaned up completed reminder: ${id}`);
    }

    /**
     * Restore and reschedule active reminders on application startup
     */
    async restoreActiveReminders() {
        const allRemindersResult = this.getAllReminders();
        if (allRemindersResult.status !== "success") {
            console.error(
                "[REMINDER] Failed to get reminders for restoration:",
                allRemindersResult.message
            );
            return;
        }

        const allReminders = allRemindersResult.data;
        const activeReminders = allReminders.filter(
            (r) => r.status === "active"
        );

        logger.debug(
            "ReminderService",
            `Restoring ${activeReminders.length} active reminders: ${activeReminders
                .map((r) => r.title)
                .join(", ")}`
        );

        // Collect missed one-shot reminders for grouping
        const missedOneShots = [];
        const futureReminders = [];

        for (const reminder of activeReminders) {
            const triggerTime = new Date(reminder.trigger_time);
            const now = new Date();

            if (reminder.type === "one-shot" && triggerTime < now) {
                missedOneShots.push(reminder);
            } else {
                futureReminders.push(reminder);
            }
        }

        // Handle missed one-shot reminders
        if (missedOneShots.length > 0) {
            if (missedOneShots.length === 1) {
                // Single missed reminder
                const reminder = missedOneShots[0];
                logger.debug(
                    `[REMINDER] Triggering missed one-shot reminder immediately: ${reminder.title}`
                );
                await this.triggerReminder(reminder);
                this.cleanupCompletedReminder(reminder.id);
            } else {
                // Multiple missed reminders - group them
                logger.debug(
                    `[REMINDER] Triggering ${missedOneShots.length} missed one-shot reminders as a group`
                );
                await this.triggerGroupedReminders(missedOneShots);

                // Clean up all grouped reminders
                for (const reminder of missedOneShots) {
                    this.cleanupCompletedReminder(reminder.id);
                }
            }
        }

        // Reschedule future reminders
        for (const reminder of futureReminders) {
            await this.scheduleReminder(reminder);
        }
    }

    /**
     * Trigger multiple missed reminders as a single grouped message
     * @param {Array} reminders - Array of missed reminder objects
     */
    async triggerGroupedReminders(reminders) {
        try {
            if (!this.eventsService) {
                console.error(
                    "[REMINDER] Events service not available for grouped reminder trigger"
                );
                return;
            }

            logger.debug(
                `[REMINDER] Triggering ${reminders.length} grouped reminders`
            );

            // Pass the reminders array directly to triggerProactiveReminder
            // The events service and message generator will handle the grouping
            await this.eventsService.triggerProactiveReminder(reminders);
        } catch (error) {
            logger.error(
                "[REMINDER] Error triggering grouped reminders:",
                error
            );
        }
    }

    /**
     * Get statistics about reminders
     * @returns {Object} - Result with status and reminder statistics
     */
    getStats() {
        try {
            const allRemindersResult = this.getAllReminders();
            if (allRemindersResult.status !== "success") {
                return allRemindersResult;
            }

            const allReminders = allRemindersResult.data;
            const stats = {
                total: allReminders.length,
                active: allReminders.filter((r) => r.status === "active")
                    .length,
                inactive: allReminders.filter((r) => r.status === "inactive")
                    .length,
                oneShot: allReminders.filter((r) => r.type === "one-shot")
                    .length,
                repeatable: allReminders.filter((r) => r.type === "repeatable")
                    .length,
                scheduledTimers: this.activeTimers.size,
                scheduledIntervals: this.activeIntervals.size,
            };

            return { status: "success", data: stats };
        } catch (error) {
            console.error("[REMINDER] Error getting stats:", error);
            return { status: "error", message: error.message };
        }
    }
}

let reminderService = null;

/**
 * @description Get the singleton reminder service instance.
 * @returns {ReminderService} The reminder service instance.
 */
async function getReminderService() {
    if (!reminderService) {
        reminderService = new ReminderService();
        await reminderService.initialize();
    }
    return reminderService;
}

module.exports = { getReminderService };
