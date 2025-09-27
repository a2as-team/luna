/**
 * @description Utility for generating reminder messages and prompts
 */

/**
 * @description Generate a natural, friendly initial message for proactive reminders
 * @param {Object|Array} reminderData - Single reminder object or array of reminder objects for grouped reminders
 * @returns {string} The formatted initial message for the agent
 */
function generateProactiveReminderMessage(reminderData) {
    // Handle grouped reminders
    if (Array.isArray(reminderData)) {
        return generateGroupedReminderMessage(reminderData);
    }

    // Handle single reminder (existing logic)
    const reminder = reminderData;
    return `It's time to deliver a reminder the user asked you to give them. Here's what they wanted to be reminded about:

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
}

/**
 * @description Generate a natural message for multiple grouped reminders
 * @param {Array} reminders - Array of reminder objects
 * @returns {string} The formatted initial message for grouped reminders
 */
function generateGroupedReminderMessage(reminders) {
    if (!Array.isArray(reminders) || reminders.length === 0) {
        throw new Error("Reminders must be a non-empty array");
    }

    // Format the reminder list
    let reminderList = "";
    if (reminders.length === 1) {
        // Fallback to single reminder
        return generateProactiveReminderMessage(reminders[0]);
    } else if (reminders.length === 2) {
        reminderList = `1. "${reminders[0].title}" - ${reminders[0].description}
2. "${reminders[1].title}" - ${reminders[1].description}`;
    } else {
        reminderList = reminders
            .map(
                (reminder, index) =>
                    `${index + 1}. "${reminder.title}" - ${reminder.description}`
            )
            .join("\n");
    }

    return `The user has multiple reminders that were scheduled while you were away! Here are the things they asked you to remind them about:

${reminderList}

Your task: Act like a helpful friend who just got back and wants to check in about all the things they asked you to remember. Be warm and naturally organized about presenting multiple reminders.

DO:
- Acknowledge that there are several things to catch up on
- Present them in a natural, conversational way
- Prioritize based on what seems most time-sensitive
- Ask if they want to tackle them in a particular order
- Be encouraging about helping them get organized
- Use phrases like "while I was away" or "catching up on reminders"

DON'T:
- Read the list robotically
- Overwhelm them with all details at once
- Sound systematic or formal
- Say "you have X reminders" - be more natural
- Call any reminder functions

EXAMPLES of natural grouped reminders:
- For 2 reminders: "Hey! I'm back and wanted to check in - you had asked me to remind you about calling your mom and picking up groceries. Which would you like to tackle first?"
- For 3+ reminders: "Hi there! I see I missed a few reminders while I was away. You wanted me to remind you about a few things - should we go through them one by one, or is there something urgent we should handle first?"

Remember: You're a thoughtful friend who's been away and wants to help them catch up on everything they asked you to remember. Be organized but warm and natural.`;
}

module.exports = {
    generateProactiveReminderMessage,
    generateGroupedReminderMessage,
};
