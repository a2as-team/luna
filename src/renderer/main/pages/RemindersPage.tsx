import React, { useState, useEffect, ChangeEvent, FormEvent } from "react";
import { Button } from "../components/main/Button";

interface RemindersPageProps {
    goBack: () => void;
}

type ReminderType = "one-shot" | "repeatable";

interface Reminder {
    id: string;
    title: string;
    description?: string;
    trigger_time: string;
    type?: ReminderType;
    trigger_type?: "one_time" | "recurring";
    repeat_pattern?: "daily" | "weekly" | "monthly";
    repeat_interval?: number;
    end_date?: string;
    status: "active" | "completed" | "cancelled" | "inactive";
    created_at: string;
    updated_at: string;
}

type ReminderStatus = Reminder["status"];

type RepeatPattern = "daily" | "weekly" | "monthly";

interface ReminderFormState {
    title: string;
    description: string;
    triggerDateTime: string;
    type: ReminderType;
    repeatPattern: RepeatPattern;
    repeatInterval: number;
    endDate: string;
    status: ReminderStatus;
}

const REMINDER_TYPES: Array<{ label: string; value: ReminderType }> = [
    { label: "One-time", value: "one-shot" },
    { label: "Recurring", value: "repeatable" },
];

const REMINDER_STATUSES: ReminderStatus[] = [
    "active",
    "completed",
    "cancelled",
    "inactive",
];

const REPEAT_PATTERNS: Array<{ label: string; value: RepeatPattern }> = [
    { label: "Daily", value: "daily" },
    { label: "Weekly", value: "weekly" },
    { label: "Monthly", value: "monthly" },
];

const SYNC_DELAY_MS = 300;

/**
 * @description Convert a Date into a value suitable for a datetime-local input
 */
const toDateTimeLocalString = (date: Date): string => {
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

/**
 * @description Convert an ISO string into a datetime-local compatible string
 */
const isoToDateTimeLocal = (iso: string | undefined): string => {
    if (!iso) {
        return "";
    }

    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
        return "";
    }

    return toDateTimeLocalString(parsed);
};

/**
 * @description Parse a datetime-local value into an ISO string
 */
const dateTimeLocalToISO = (value: string): string | null => {
    if (!value) {
        return null;
    }

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
        return null;
    }

    return parsed.toISOString();
};

/**
 * @description Return a default reminder form state with sensible defaults
 */
const createDefaultFormState = (): ReminderFormState => {
    const defaultStart = new Date();
    defaultStart.setMinutes(defaultStart.getMinutes() + 5);

    return {
        title: "",
        description: "",
        triggerDateTime: toDateTimeLocalString(defaultStart),
        type: "one-shot",
        repeatPattern: "daily",
        repeatInterval: 1,
        endDate: "",
        status: "active",
    };
};

/**
 * @description Small async helper to wait for IPC side-effects to persist
 */
const pause = (ms: number) =>
    new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
    });

/**
 * @description Apply a field change to a reminder form state
 */
const applyFieldChange = (
    form: ReminderFormState,
    field: keyof ReminderFormState,
    value: string
): ReminderFormState => {
    switch (field) {
        case "type": {
            const nextType = value as ReminderType;
            return {
                ...form,
                type: nextType,
                repeatPattern:
                    nextType === "repeatable" ? form.repeatPattern : "daily",
                repeatInterval:
                    nextType === "repeatable" ? form.repeatInterval : 1,
                endDate: nextType === "repeatable" ? form.endDate : "",
            };
        }
        case "repeatPattern":
            return {
                ...form,
                repeatPattern: value as RepeatPattern,
            };
        case "repeatInterval": {
            const parsed = Number(value);
            const sanitized = Number.isNaN(parsed) || parsed < 1 ? 1 : parsed;
            return {
                ...form,
                repeatInterval: sanitized,
            };
        }
        case "status":
            return {
                ...form,
                status: value as ReminderStatus,
            };
        case "triggerDateTime":
        case "endDate":
            return {
                ...form,
                [field]: value,
            } as ReminderFormState;
        case "title":
        case "description":
        default:
            return {
                ...form,
                [field]: value,
            } as ReminderFormState;
    }
};

/**
 * @description Build the reminder payload expected by the main process
 */
type ReminderPayload = {
    title: string;
    description?: string;
    trigger_time: string;
    trigger_type: "one_time" | "recurring";
    type?: ReminderType;
    repeat_pattern?: RepeatPattern;
    repeat_interval?: number;
    end_date?: string;
    status?: ReminderStatus;
};

const buildReminderPayload = (form: ReminderFormState): ReminderPayload => {
    const triggerISO = dateTimeLocalToISO(form.triggerDateTime);
    if (!triggerISO) {
        throw new Error("Please provide a valid trigger time");
    }

    const payload: ReminderPayload = {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        trigger_time: triggerISO,
        type: form.type,
        trigger_type: form.type === "repeatable" ? "recurring" : "one_time",
        status: form.status,
    };

    if (form.type === "repeatable") {
        payload.repeat_pattern = form.repeatPattern;
        payload.repeat_interval = form.repeatInterval;

        if (form.endDate) {
            const endIso = dateTimeLocalToISO(form.endDate);
            if (!endIso) {
                throw new Error("Please provide a valid end date");
            }
            payload.end_date = endIso;
        }
    } else {
        delete payload.repeat_pattern;
        delete payload.repeat_interval;
        delete payload.end_date;
    }

    if (!payload.description) {
        delete payload.description;
    }

    if (!payload.end_date) {
        delete payload.end_date;
    }

    return payload;
};

/**
 * @description Map a stored reminder into an editable form state
 */
const reminderToFormState = (reminder: Reminder): ReminderFormState => ({
    title: reminder.title,
    description: reminder.description ?? "",
    triggerDateTime: isoToDateTimeLocal(reminder.trigger_time),
    type:
        reminder.type ??
        (reminder.trigger_type === "recurring" ? "repeatable" : "one-shot"),
    repeatPattern: reminder.repeat_pattern ?? "daily",
    repeatInterval: reminder.repeat_interval ?? 1,
    endDate: isoToDateTimeLocal(reminder.end_date),
    status: reminder.status ?? "active",
});

const RemindersPage: React.FC<RemindersPageProps> = ({ goBack }) => {
    const [reminders, setReminders] = useState<Reminder[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [newReminderForm, setNewReminderForm] = useState<ReminderFormState>(
        createDefaultFormState
    );
    const [editingReminderId, setEditingReminderId] = useState<string | null>(
        null
    );
    const [editFormState, setEditFormState] =
        useState<ReminderFormState | null>(null);

    /**
     * @description Load reminders from the main process
     */
    const loadReminders = async () => {
        try {
            setLoading(true);
            setError(null);

            const result = await window.electron.listReminders();

            if (result?.status === "success") {
                setReminders((result.data as Reminder[]) || []);
            } else {
                setError(result?.message || "Failed to load reminders");
                setReminders([]);
            }
        } catch (err) {
            console.error("Error loading reminders:", err);
            setError("Failed to load reminders");
            setReminders([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadReminders();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /**
     * @description Handle field changes for the creation form
     */
    const handleNewInputChange = (
        event: ChangeEvent<
            HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >
    ) => {
        const { name, value } = event.target;
        setNewReminderForm((previous) =>
            applyFieldChange(previous, name as keyof ReminderFormState, value)
        );
    };

    /**
     * @description Handle field changes for the editing form
     */
    const handleEditInputChange = (
        event: ChangeEvent<
            HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >
    ) => {
        const { name, value } = event.target;
        setEditFormState((previous) => {
            if (!previous) {
                return previous;
            }
            return applyFieldChange(
                previous,
                name as keyof ReminderFormState,
                value
            );
        });
    };

    /**
     * @description Submit the creation form and refresh data
     */
    const handleCreateReminder = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!newReminderForm.title.trim()) {
            setError("Reminder title is required");
            return;
        }

        setIsSubmitting(true);
        setError(null);

        try {
            const payload = buildReminderPayload(newReminderForm);
            window.electron.saveReminder(payload);
            await pause(SYNC_DELAY_MS);
            await loadReminders();
            setNewReminderForm(createDefaultFormState());
        } catch (err) {
            console.error("Error creating reminder:", err);
            setError(
                err instanceof Error ? err.message : "Failed to create reminder"
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    /**
     * @description Enter editing mode for a specific reminder
     */
    const handleEditClick = (reminder: Reminder) => {
        setEditingReminderId(reminder.id);
        setEditFormState(reminderToFormState(reminder));
    };

    /**
     * @description Cancel editing state
     */
    const handleCancelEdit = () => {
        setEditingReminderId(null);
        setEditFormState(null);
    };

    /**
     * @description Persist reminder changes to the backend
     */
    const handleUpdateReminder = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!editingReminderId || !editFormState) {
            return;
        }

        setIsSubmitting(true);
        setError(null);

        try {
            const payload = buildReminderPayload(editFormState);
            window.electron.updateReminder({
                id: editingReminderId,
                updates: payload,
            });
            await pause(SYNC_DELAY_MS);
            await loadReminders();
            handleCancelEdit();
        } catch (err) {
            console.error("Error updating reminder:", err);
            setError(
                err instanceof Error ? err.message : "Failed to update reminder"
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    /**
     * @description Delete a reminder after user confirmation
     */
    const handleDeleteReminder = async (reminder: Reminder) => {
        const confirmed = window.confirm(
            `Delete reminder "${reminder.title}"?`
        );

        if (!confirmed) {
            return;
        }

        setIsSubmitting(true);
        setError(null);

        try {
            window.electron.deleteReminder({ id: reminder.id });
            await pause(SYNC_DELAY_MS);
            await loadReminders();
        } catch (err) {
            console.error("Error deleting reminder:", err);
            setError("Failed to delete reminder");
        } finally {
            setIsSubmitting(false);
        }
    };

    /**
     * @description Mark a reminder as completed
     */
    const handleMarkCompleted = async (reminder: Reminder) => {
        setIsSubmitting(true);
        setError(null);

        try {
            window.electron.updateReminder({
                id: reminder.id,
                updates: { status: "completed" },
            });
            await pause(SYNC_DELAY_MS);
            await loadReminders();
        } catch (err) {
            console.error("Error marking reminder complete:", err);
            setError("Failed to update reminder status");
        } finally {
            setIsSubmitting(false);
        }
    };

    const formatDateTime = (isoString: string) => {
        try {
            const date = new Date(isoString);
            return date.toLocaleString();
        } catch {
            return isoString;
        }
    };

    if (loading) {
        return (
            <div className="p-8 min-h-screen bg-backgroundColor">
                <div className="mb-4">
                    <button
                        onClick={goBack}
                        className="p-1 my-[6px] bg-backgroundColor2 text-textColor border border-borderColor rounded hover:bg-borderColor transition-colors"
                    >
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                        >
                            <path
                                d="M10 12L6 8L10 4"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        </svg>
                    </button>
                </div>
                <h2 className="text-xl text-accent mb-4">Reminders</h2>
                <p>Loading reminders...</p>
            </div>
        );
    }

    return (
        <div className="p-8 h-screen bg-backgroundColor overflow-auto backdrop-blur-2xl">
            {/* page buttons */}

            <div className="my-4 flex items-center justify-between">
                <div className="flex items-center gap-3 ">
                    <Button onClick={goBack} variant="back" />
                </div>
                <button
                    onClick={loadReminders}
                    className="px-3 py-2 bg-accent text-white text-xs rounded hover:opacity-80 transition-opacity"
                >
                    Refresh
                </button>
            </div>

            <section className="bg-glassy border border-borderColor rounded-lg p-6 shadow-sm backdrop-blur-md">
                <h2 className="text-lg font-semibold text-accent mb-4">
                    Create a new reminder
                </h2>
                <form className="space-y-4" onSubmit={handleCreateReminder}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <label className="flex flex-col text-sm text-textGlassy2">
                            Title
                            <input
                                type="text"
                                name="title"
                                required
                                value={newReminderForm.title}
                                onChange={handleNewInputChange}
                                className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                placeholder="Doctor appointment"
                            />
                        </label>
                        <label className="flex flex-col text-sm text-textGlassy2">
                            Status
                            <select
                                name="status"
                                value={newReminderForm.status}
                                onChange={handleNewInputChange}
                                className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                            >
                                {REMINDER_STATUSES.map((statusOption) => (
                                    <option
                                        key={statusOption}
                                        value={statusOption}
                                    >
                                        {statusOption}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="md:col-span-2 flex flex-col text-sm text-textGlassy2">
                            Description
                            <textarea
                                name="description"
                                value={newReminderForm.description}
                                onChange={handleNewInputChange}
                                className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                placeholder="Add any additional details"
                                rows={3}
                            />
                        </label>
                        <label className="flex flex-col text-sm text-textGlassy2">
                            Reminder type
                            <select
                                name="type"
                                value={newReminderForm.type}
                                onChange={handleNewInputChange}
                                className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                            >
                                {REMINDER_TYPES.map((typeOption) => (
                                    <option
                                        key={typeOption.value}
                                        value={typeOption.value}
                                    >
                                        {typeOption.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="flex flex-col text-sm text-textGlassy2">
                            Trigger time
                            <input
                                type="datetime-local"
                                name="triggerDateTime"
                                required
                                value={newReminderForm.triggerDateTime}
                                onChange={handleNewInputChange}
                                className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                            />
                        </label>
                        {newReminderForm.type === "repeatable" && (
                            <>
                                <label className="flex flex-col text-sm text-textGlassy2">
                                    Repeat pattern
                                    <select
                                        name="repeatPattern"
                                        value={newReminderForm.repeatPattern}
                                        onChange={handleNewInputChange}
                                        className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                    >
                                        {REPEAT_PATTERNS.map((pattern) => (
                                            <option
                                                key={pattern.value}
                                                value={pattern.value}
                                            >
                                                {pattern.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="flex flex-col text-sm text-textGlassy2">
                                    Repeat interval
                                    <input
                                        type="number"
                                        min={1}
                                        name="repeatInterval"
                                        value={newReminderForm.repeatInterval}
                                        onChange={handleNewInputChange}
                                        className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                    />
                                </label>
                                <label className="flex flex-col text-sm text-textGlassy2">
                                    End date (optional)
                                    <input
                                        type="datetime-local"
                                        name="endDate"
                                        value={newReminderForm.endDate}
                                        onChange={handleNewInputChange}
                                        className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                    />
                                </label>
                            </>
                        )}
                    </div>
                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="px-4 py-2 bg-accent text-white text-sm rounded hover:opacity-80 transition-opacity disabled:opacity-50"
                        >
                            {isSubmitting ? "Saving..." : "Create reminder"}
                        </button>
                    </div>
                </form>
            </section>

            {/* page heading */}
            <h2 className="text-xl text-accent my-6">Existing reminders</h2>

            {error && (
                <div className="mb-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
                    {error}
                </div>
            )}

            {reminders.length === 0 ? (
                <div className="text-textGlassy1 text-center py-8">
                    <p>No reminders found.</p>
                    <p className="text-sm mt-2">
                        Try asking Luna to create a reminder for you!
                    </p>
                </div>
            ) : (
                /* actual reminders */

                <div className="space-y-4">
                    {reminders.map((reminder) => {
                        const isEditing =
                            editingReminderId === reminder.id &&
                            editFormState !== null;

                        return (
                            <div
                                key={reminder.id}
                                className="border border-borderColor rounded-lg p-4 bg-glassy shadow-sm backdrop-blur-md"
                            >
                                <div className="flex flex-col gap-4">
                                    <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                                        <h3 className="text-lg text-accent font-semibold">
                                            {reminder.title}
                                        </h3>
                                        <div className="flex flex-wrap gap-2 text-xs">
                                            <button
                                                className="px-3 py-1 rounded bg-surface text-textColor hover:bg-borderColor transition-colors"
                                                onClick={() =>
                                                    handleEditClick(reminder)
                                                }
                                                disabled={isSubmitting}
                                            >
                                                Edit
                                            </button>
                                            <button
                                                className="px-3 py-1 rounded bg-red-500 text-white hover:bg-red-600 transition-colors disabled:opacity-50"
                                                onClick={() =>
                                                    handleDeleteReminder(
                                                        reminder
                                                    )
                                                }
                                                disabled={isSubmitting}
                                            >
                                                Delete
                                            </button>
                                            {reminder.status !==
                                                "completed" && (
                                                <button
                                                    className="px-3 py-1 rounded bg-green-500 text-white hover:bg-green-600 transition-colors disabled:opacity-50"
                                                    onClick={() =>
                                                        handleMarkCompleted(
                                                            reminder
                                                        )
                                                    }
                                                    disabled={isSubmitting}
                                                >
                                                    Mark completed
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {!isEditing && (
                                        <>
                                            <p className="text-textColor">
                                                {reminder.description ||
                                                    "No description"}
                                            </p>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-textGlassy2">
                                                <div className="space-y-2">
                                                    <p>
                                                        <strong>Type:</strong>{" "}
                                                        {reminder.type ||
                                                            reminder.trigger_type ||
                                                            "unknown"}
                                                    </p>
                                                    {reminder.repeat_pattern && (
                                                        <p>
                                                            <strong>
                                                                Repeat:
                                                            </strong>{" "}
                                                            {
                                                                reminder.repeat_pattern
                                                            }
                                                            {reminder.repeat_interval
                                                                ? ` every ${reminder.repeat_interval}`
                                                                : ""}
                                                        </p>
                                                    )}
                                                    {reminder.end_date && (
                                                        <p>
                                                            <strong>
                                                                Ends:
                                                            </strong>{" "}
                                                            {formatDateTime(
                                                                reminder.end_date
                                                            )}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="space-y-2">
                                                    <p>
                                                        <strong>
                                                            Trigger:
                                                        </strong>
                                                        <br />
                                                        {formatDateTime(
                                                            reminder.trigger_time
                                                        )}
                                                    </p>
                                                    <p>
                                                        <strong>
                                                            Created:
                                                        </strong>
                                                        <br />
                                                        {formatDateTime(
                                                            reminder.created_at
                                                        )}
                                                    </p>
                                                    <p>
                                                        <strong>Status:</strong>{" "}
                                                        <span
                                                            className={`px-2 py-1 rounded text-xs ${
                                                                reminder.status ===
                                                                "active"
                                                                    ? "bg-[rgba(72,187,120,0.1)] text-green-500"
                                                                    : reminder.status ===
                                                                        "completed"
                                                                      ? "bg-[rgba(59,130,246,0.1)] text-blue-500"
                                                                      : "bg-gray-100 text-gray-800"
                                                            }`}
                                                        >
                                                            {reminder.status}
                                                        </span>
                                                    </p>
                                                </div>
                                            </div>
                                        </>
                                    )}

                                    {isEditing && editFormState && (
                                        <form
                                            className="space-y-4 border-t border-borderColor pt-4"
                                            onSubmit={handleUpdateReminder}
                                        >
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                <label className="flex flex-col text-sm text-textGlassy2">
                                                    Title
                                                    <input
                                                        type="text"
                                                        name="title"
                                                        value={
                                                            editFormState.title
                                                        }
                                                        onChange={
                                                            handleEditInputChange
                                                        }
                                                        className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                                        required
                                                    />
                                                </label>
                                                <label className="flex flex-col text-sm text-textGlassy2">
                                                    Status
                                                    <select
                                                        name="status"
                                                        value={
                                                            editFormState.status
                                                        }
                                                        onChange={
                                                            handleEditInputChange
                                                        }
                                                        className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                                    >
                                                        {REMINDER_STATUSES.map(
                                                            (statusOption) => (
                                                                <option
                                                                    key={
                                                                        statusOption
                                                                    }
                                                                    value={
                                                                        statusOption
                                                                    }
                                                                >
                                                                    {
                                                                        statusOption
                                                                    }
                                                                </option>
                                                            )
                                                        )}
                                                    </select>
                                                </label>
                                                <label className="md:col-span-2 flex flex-col text-sm text-textGlassy2">
                                                    Description
                                                    <textarea
                                                        name="description"
                                                        value={
                                                            editFormState.description
                                                        }
                                                        onChange={
                                                            handleEditInputChange
                                                        }
                                                        className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                                        rows={3}
                                                    />
                                                </label>
                                                <label className="flex flex-col text-sm text-textGlassy2">
                                                    Reminder type
                                                    <select
                                                        name="type"
                                                        value={
                                                            editFormState.type
                                                        }
                                                        onChange={
                                                            handleEditInputChange
                                                        }
                                                        className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                                    >
                                                        {REMINDER_TYPES.map(
                                                            (typeOption) => (
                                                                <option
                                                                    key={
                                                                        typeOption.value
                                                                    }
                                                                    value={
                                                                        typeOption.value
                                                                    }
                                                                >
                                                                    {
                                                                        typeOption.label
                                                                    }
                                                                </option>
                                                            )
                                                        )}
                                                    </select>
                                                </label>
                                                <label className="flex flex-col text-sm text-textGlassy2">
                                                    Trigger time
                                                    <input
                                                        type="datetime-local"
                                                        name="triggerDateTime"
                                                        value={
                                                            editFormState.triggerDateTime
                                                        }
                                                        onChange={
                                                            handleEditInputChange
                                                        }
                                                        className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                                        required
                                                    />
                                                </label>
                                                {editFormState.type ===
                                                    "repeatable" && (
                                                    <>
                                                        <label className="flex flex-col text-sm text-textGlassy2">
                                                            Repeat pattern
                                                            <select
                                                                name="repeatPattern"
                                                                value={
                                                                    editFormState.repeatPattern
                                                                }
                                                                onChange={
                                                                    handleEditInputChange
                                                                }
                                                                className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                                            >
                                                                {REPEAT_PATTERNS.map(
                                                                    (
                                                                        pattern
                                                                    ) => (
                                                                        <option
                                                                            key={
                                                                                pattern.value
                                                                            }
                                                                            value={
                                                                                pattern.value
                                                                            }
                                                                        >
                                                                            {
                                                                                pattern.label
                                                                            }
                                                                        </option>
                                                                    )
                                                                )}
                                                            </select>
                                                        </label>
                                                        <label className="flex flex-col text-sm text-textGlassy2">
                                                            Repeat interval
                                                            <input
                                                                type="number"
                                                                min={1}
                                                                name="repeatInterval"
                                                                value={
                                                                    editFormState.repeatInterval
                                                                }
                                                                onChange={
                                                                    handleEditInputChange
                                                                }
                                                                className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                                            />
                                                        </label>
                                                        <label className="flex flex-col text-sm text-textGlassy2">
                                                            End date (optional)
                                                            <input
                                                                type="datetime-local"
                                                                name="endDate"
                                                                value={
                                                                    editFormState.endDate
                                                                }
                                                                onChange={
                                                                    handleEditInputChange
                                                                }
                                                                className="mt-1 rounded border border-borderColor bg-backgroundColor2 p-2 text-textColor focus:outline-none focus:ring-2 focus:ring-accent"
                                                            />
                                                        </label>
                                                    </>
                                                )}
                                            </div>
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    type="button"
                                                    onClick={handleCancelEdit}
                                                    className="px-4 py-2 rounded border border-borderColor text-textColor hover:bg-borderColor transition-colors"
                                                    disabled={isSubmitting}
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="submit"
                                                    className="px-4 py-2 bg-accent text-white rounded hover:opacity-80 transition-opacity disabled:opacity-50"
                                                    disabled={isSubmitting}
                                                >
                                                    {isSubmitting
                                                        ? "Saving..."
                                                        : "Save changes"}
                                                </button>
                                            </div>
                                        </form>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            <div className="mt-8 text-center">
                <p className="text-sm text-[rgba(100,100,150,0.3)]">
                    Total reminders: {reminders.length}
                </p>
            </div>
        </div>
    );
};

export default RemindersPage;
