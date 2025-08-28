import React from "react";
import { useState, useEffect } from "react";

interface Reminder {
    id: string;
    title: string;
    description: string;
    trigger_time: string;
    type: string;
    repeat_pattern?: string;
    status: string;
    created_at: string;
}

interface ReminderWidgetProps {
    editMode: boolean;
    onClick?: () => void;
}

const ReminderWidget: React.FC<ReminderWidgetProps> = ({ editMode, onClick }) => {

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
                const result = await (window as any).electron.getAllReminders();
    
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
                <div 
                    className="overflow-auto p-4 text-white w-full h-full rounded-[12px] bg-[rgba(252,252,252,0.04)] border border-[rgba(200,200,200,0.1)] backdrop-blur-sm items-start shadow-[rgba(255,255,255,0)] shadow-xl hover:shadow-[rgba(255,255,255,0.05)] transition-all duration-300 ease-in-out cursor-pointer"
                    onClick={!editMode ? onClick : undefined}
                >
                    <h1 className="text-md text-white mb-2">Reminders</h1>
                    <div className="text-center text-[rgba(252,252,252,0.7)] flex items-center justify-center h-full">
                        Loading reminders...
                    </div>
                </div>
            );
        }

    return (
        <div 
            className="overflow-auto p-4 text-white w-full h-full rounded-[12px] bg-[rgba(252,252,252,0.04)] border border-[rgba(200,200,200,0.1)] backdrop-blur-sm items-start shadow-[rgba(255,255,255,0)] shadow-xl hover:shadow-[rgba(255,255,255,0.05)] transition-all duration-300 ease-in-out cursor-pointer"
            onClick={!editMode ? onClick : undefined}
        >
                <h1 className="text-md text-white mb-2">Reminders</h1>

                {error && (
                    <div className="mb-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
                        {error}
                    </div>
                )}

                {reminders.length === 0 ? (
                    <div className="text-center text-[rgba(252,252,252,0.3)] items-start justify-center">
                        <p>No reminders found.</p>
                        <p className="text-sm mt-2">
                            Try asking Luna to create a reminder for you!
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4 w-full text-[rgba(255,255,255,0.7)]">
                        {reminders.map((reminder) => (
                            <div
                                key={reminder.id}
                                className="border-[0.05px] border-[rgba(200,200,200,0.1)] rounded-lg p-2 shadow-sm"
                            >
                                <div className="grid grid-cols-3 gap-4 mb-2">
                                    <div className="col-span-1">
                                        <h3 className="text-md font-semibold mb-2">
                                            {reminder.title}
                                        </h3>
                                        {/*
                                        <p className="mb-2">
                                            {reminder.description}
                                        </p>
                                        */}
                                        <div className="text-sm">
                                            {reminder.repeat_pattern && (
                                                <p>
                                                    <strong>Repeat:</strong>{" "}
                                                    {reminder.repeat_pattern}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="flex flex-col text-sm gap-2">
                                            <p>
                                                <strong>Trigger Time:</strong>
                                                <br/>
                                                <div className="text-xs">
                                                {formatDateTime(
                                                    reminder.trigger_time
                                                )}</div>
                                            </p>
                                            <p>
                                                <strong>Status:</strong>{" "}
                                                <span
                                                    className={`mx-2 px-2 py-1 rounded text-xs ${
                                                        reminder.status === "active"
                                                            ? "bg-[rgba(72,187,120,0.1)] text-green-500"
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
        </div>
        
    );
}

export { ReminderWidget };