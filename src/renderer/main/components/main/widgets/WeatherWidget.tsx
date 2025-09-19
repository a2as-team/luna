import React, { useEffect, useState } from "react";

interface WeatherWidgetProps {
    editMode: boolean;
    city?: string; // default city if you want
}

interface WeatherData {
    temp: number;
    condition: string;
    description: string;
    icon: string;
    humidity: number;
    pressure: number;
    feelsLike: number;
    city: string;
    country: string;
}

const WeatherWidget: React.FC<WeatherWidgetProps> = ({
    editMode,
    city = "Toronto",
}) => {
    const [weather, setWeather] = useState<WeatherData | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchWeather = async () => {
            try {
                setLoading(true);
                setError(null);

                // Use IPC to fetch weather data from main process
                const data = await window.electron.fetchWeather(city);
                setWeather(data);
            } catch (err) {
                console.error("Failed to fetch weather:", err);
                setError(
                    err instanceof Error
                        ? err.message
                        : "Failed to fetch weather data"
                );
            } finally {
                setLoading(false);
            }
        };

        fetchWeather();

        // Auto-refresh every 10 minutes
        const interval = setInterval(
            () => {
                console.log("Auto-refreshing weather data...");
                fetchWeather();
            },
            10 * 60 * 1000
        );

        return () => {
            console.log("Clearing weather refresh interval");
            clearInterval(interval);
        };
    }, [city]);

    return (
        <div
            className={`flex widget-content h-full w-full flex-col items-center justify-center text-[24px] text-white rounded-lg relative ${
                editMode ? "bg-[rgba(255,255,255,0.05)]" : "bg-transparent"
            }`}
        >
            {loading ? (
                <div className="text-sm">Loading...</div>
            ) : error ? (
                <div className="text-center">
                    <div className="text-sm text-red-400">Error</div>
                    <div className="text-xs mt-1 opacity-70">{error}</div>
                </div>
            ) : weather ? (
                <div className="flex flex-col text-center items-center justify-center">
                    {/* Weather icon 
                    <img
                        src={weather.icon}
                        alt={weather.condition}
                        className="w-16 h-16 mb-2"
                    />*/}
                    <div className="text-md">{weather.temp}°C</div>
                    <div className="text-sm">{weather.condition}</div>
                    <div className="text-xs opacity-70">{weather.city}</div>
                </div>
            ) : (
                <div className="text-sm">No data</div>
            )}
        </div>
    );
};

export { WeatherWidget };
