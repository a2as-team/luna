const Store = require("electron-store").default;
const { v4: uuidv4 } = require("uuid");

/**
 * @class ReminderService
 * @description A service for storing and managing user reminders with intelligent scheduling.
 */
class ReminderService {
    constructor() {
        this.store = new Store({
            name: "luna-reminders",
            encryptionKey: "luna-reminders-key",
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
        // Import events service for proactive reminder triggering
        const { getEventsService } = require("../events-service");
        this.eventsService = await getEventsService();

        // Restore and reschedule any active reminders on startup
        await this.restoreActiveReminders();

        console.log(
            "[REMINDER] Service initialized with active reminder restoration"
        );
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
                status: reminderData.status || "active",
            };

            // Store in electron-store
            this.store.set(`reminders.${reminder.id}`, reminder);

            // Schedule the reminder if it's active
            if (reminder.status === "active") {
                await this.scheduleReminder(reminder);
            }

            console.log(
                `[REMINDER] Saved reminder: ${reminder.title} (${reminder.id})`
            );
            return { status: "success", reminder };
        } catch (error) {
            console.error("[REMINDER] Error saving reminder:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Get all reminders
     * @returns {Array} - Array of all reminders
     */
    getAllReminders() {
        try {
            const remindersData = this.store.get("reminders", {});
            return Object.values(remindersData);
        } catch (error) {
            console.error("[REMINDER] Error getting reminders:", error);
            return [];
        }
    }

    /**
     * Get a specific reminder by ID
     * @param {string} id - Reminder ID
     * @returns {Object|null} - The reminder or null if not found
     */
    getReminder(id) {
        try {
            return this.store.get(`reminders.${id}`, null);
        } catch (error) {
            console.error("[REMINDER] Error getting reminder:", error);
            return null;
        }
    }

    /**
     * Update an existing reminder
     * @param {string} id - Reminder ID
     * @param {Object} updates - Updates to apply
     * @returns {Object} - Result with status
     */
    async updateReminder(id, updates) {
        try {
            const existingReminder = this.getReminder(id);
            if (!existingReminder) {
                return { status: "error", message: "Reminder not found" };
            }

            const updatedReminder = {
                ...existingReminder,
                ...updates,
                updated_at: new Date().toISOString(),
            };

            // Store updated reminder
            this.store.set(`reminders.${id}`, updatedReminder);

            // Cancel existing scheduling
            this.cancelReminderScheduling(id);

            // Reschedule if still active
            if (updatedReminder.status === "active") {
                await this.scheduleReminder(updatedReminder);
            }

            console.log(
                `[REMINDER] Updated reminder: ${updatedReminder.title} (${id})`
            );
            return { status: "success", reminder: updatedReminder };
        } catch (error) {
            console.error("[REMINDER] Error updating reminder:", error);
            return { status: "error", message: error.message };
        }
    }

    /**
     * Delete a reminder
     * @param {string} id - Reminder ID
     * @returns {Object} - Result with status
     */
    deleteReminder(id) {
        try {
            const reminder = this.getReminder(id);
            if (!reminder) {
                return { status: "error", message: "Reminder not found" };
            }

            // Cancel any scheduled timers/intervals
            this.cancelReminderScheduling(id);

            // Remove from storage
            this.store.delete(`reminders.${id}`);

            console.log(
                `[REMINDER] Deleted reminder: ${reminder.title} (${id})`
            );
            return { status: "success" };
        } catch (error) {
            console.error("[REMINDER] Error deleting reminder:", error);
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
                console.log(
                    `[REMINDER] Scheduled one-shot reminder "${reminder.title}" for ${triggerTime.toLocaleString()}`
                );
            } else {
                // Trigger immediately if in the past (missed reminder)
                console.log(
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
                console.log(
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
                console.log(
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
        console.log(
            `[REMINDER] Set up ${reminder.repeat_pattern} interval for "${reminder.title}"`
        );
    }

    /**
     * Execute a reminder trigger
     * @param {Object} reminder - The reminder to trigger
     */
    async triggerReminder(reminder) {
        try {
            console.log(`[REMINDER] Triggering reminder: ${reminder.title}`);

            if (!this.eventsService) {
                console.error(
                    "[REMINDER] Events service not available for reminder trigger"
                );
                return;
            }

            const message = {
                type: "trigger_reminder",
                reminder: reminder,
                initial_message: `Hey, you asked me to remind you: ${reminder.title}`,
            };

            console.log(
                `[REMINDER] Would trigger proactive conversation with message: "${message.initial_message}"`
            );

            await this.eventsService.triggerProactiveReminder(reminder);
        } catch (error) {
            console.error("[REMINDER] Error triggering reminder:", error);
        }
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
        console.log(`[REMINDER] Cleaned up completed reminder: ${id}`);
    }

    /**
     * Restore and reschedule active reminders on application startup
     */
    async restoreActiveReminders() {
        const allReminders = this.getAllReminders();
        const activeReminders = allReminders.filter(
            (r) => r.status === "active"
        );

        console.log(
            `[REMINDER] Restoring ${activeReminders.length} active reminders`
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
                console.log(
                    `[REMINDER] Triggering missed one-shot reminder immediately: ${reminder.title}`
                );
                await this.triggerReminder(reminder);
                this.cleanupCompletedReminder(reminder.id);
            } else {
                // Multiple missed reminders - group them
                console.log(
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

            // Create grouped message
            let groupedMessage;
            if (reminders.length === 2) {
                groupedMessage = `Hey, you asked me to remind you about a couple of things: ${reminders[0].title} and ${reminders[1].title}`;
            } else if (reminders.length === 3) {
                groupedMessage = `Hey, you asked me to remind you about a few things: ${reminders[0].title}, ${reminders[1].title}, and ${reminders[2].title}`;
            } else {
                // 4 or more reminders
                const firstTwo = reminders
                    .slice(0, 2)
                    .map((r) => r.title)
                    .join(", ");
                const remaining = reminders.length - 2;
                groupedMessage = `Hey, you asked me to remind you about several things: ${firstTwo}, and ${remaining} other reminder${remaining > 1 ? "s" : ""}`;
            }

            console.log(
                `[REMINDER] Triggering grouped reminders: ${groupedMessage}`
            );

            // Show orb window
            this.eventsService.showOrbWindow();

            // TODO: Send trigger message to WebSocket server for proactive conversation
            // This will be implemented in Phase 2 when we enhance the WebSocket server
            const message = {
                type: "trigger_reminder",
                reminders: reminders, // Send all reminders for context
                initial_message: groupedMessage,
                is_grouped: true,
            };

            console.log(
                `[REMINDER] Would trigger proactive conversation with grouped message: "${message.initial_message}"`
            );
            // await this.eventsService.triggerProactiveReminder(message);
        } catch (error) {
            console.error(
                "[REMINDER] Error triggering grouped reminders:",
                error
            );
        }
    }

    /**
     * Get statistics about reminders
     * @returns {Object} - Reminder statistics
     */
    getStats() {
        const allReminders = this.getAllReminders();
        return {
            total: allReminders.length,
            active: allReminders.filter((r) => r.status === "active").length,
            inactive: allReminders.filter((r) => r.status === "inactive")
                .length,
            oneShot: allReminders.filter((r) => r.type === "one-shot").length,
            repeatable: allReminders.filter((r) => r.type === "repeatable")
                .length,
            scheduledTimers: this.activeTimers.size,
            scheduledIntervals: this.activeIntervals.size,
        };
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
