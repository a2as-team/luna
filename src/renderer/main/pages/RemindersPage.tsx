import React, { useState, useEffect } from "react";
import { ThemeToggle } from "../components/main/ThemeToggle";

interface RemindersPageProps {
    goBack: () => void;
}

// Local type definition matching global electron.d.ts types
interface Reminder {
    id: string;
    title: string;
    description?: string;
    trigger_time: string;
    trigger_type: "one_time" | "recurring";
    recurring_pattern?: string;
    status: "active" | "completed" | "cancelled";
    created_at: string;
    updated_at: string;
}

const RemindersPage: React.FC<RemindersPageProps> = ({ goBack }) => {
    const [reminders, setReminders] = useState<Reminder[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        loadReminders();
    }, []);

    const loadReminders = async () => {
        try {
            setLoading(true);
            setError(null);

            // Call the Electron API to get all reminders
            const result = await window.electron.getAllReminders();

            if (Array.isArray(result)) {
                setReminders(result);
            } else {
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
            <div className="p-6">
                <div className="mb-4">
                    <button
                        onClick={goBack}
                        className="px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600"
                    >
                        Back
                    </button>
                </div>
                <h1 className="text-2xl font-bold mb-4">Reminders</h1>
                <p>Loading reminders...</p>
            </div>
        );
    }

    return (
        <div className="p-10 min-h-screen bg-backgroundColor">
            <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <button
                        onClick={goBack}
                        className="px-4 py-2 bg-backgroundColor2 text-textColor border border-borderColor rounded hover:bg-borderColor transition-colors"
                    >
                        Back
                    </button>
                    
                </div>
                <button
                    onClick={loadReminders}
                    className="px-4 py-2 bg-accent text-white rounded hover:opacity-80 transition-opacity"
                >
                    Refresh
                </button>
            </div>

            <h1 className="text-2xl font-bold mb-6 text-textColor">Reminders</h1>

            {error && (
                <div className="mb-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
                    {error}
                </div>
            )}

            {reminders.length === 0 ? (
                <div className="text-gray-500 text-center py-8">
                    <p>No reminders found.</p>
                    <p className="text-sm mt-2">
                        Try asking Luna to create a reminder for you!
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {reminders.map((reminder) => (
                        <div
                            key={reminder.id}
                            className="border border-gray-300 rounded-lg p-4 bg-white shadow-sm"
                        >
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <h3 className="text-lg font-semibold text-gray-800 mb-2">
                                        {reminder.title}
                                    </h3>
                                    <p className="text-gray-600 mb-2">
                                        {reminder.description}
                                    </p>
                                    <div className="text-sm text-gray-500">
                                        <p>
                                            <strong>ID:</strong> {reminder.id}
                                        </p>
                                        <p>
                                            <strong>Type:</strong>{" "}
                                            {reminder.trigger_type}
                                        </p>
                                        {reminder.recurring_pattern && (
                                            <p>
                                                <strong>Repeat:</strong>{" "}
                                                {reminder.recurring_pattern}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-sm text-gray-500 space-y-1">
                                        <p>
                                            <strong>Trigger Time:</strong>
                                            <br />
                                            {formatDateTime(
                                                reminder.trigger_time
                                            )}
                                        </p>
                                        <p>
                                            <strong>Created:</strong>
                                            <br />
                                            {formatDateTime(
                                                reminder.created_at
                                            )}
                                        </p>
                                        <p>
                                            <strong>Status:</strong>{" "}
                                            <span
                                                className={`px-2 py-1 rounded text-xs ${
                                                    reminder.status === "active"
                                                        ? "bg-green-100 text-green-800"
                                                        : "bg-gray-100 text-gray-800"
                                                }`}
                                            >
                                                {reminder.status}
                                            </span>
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <div className="mt-8 text-center">
                <p className="text-sm text-gray-500">
                    Total reminders: {reminders.length}
                </p>
            </div>
        </div>
    );
};

export default RemindersPage;
