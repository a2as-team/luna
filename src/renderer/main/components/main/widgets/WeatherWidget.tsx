import React, { useEffect, useState } from "react";

interface WeatherWidgetProps {
    editMode: boolean;
    city?: string; // default city if you want
}

interface WeatherData {
    temp: number;
    condition: string;
    icon: string;
}

const WeatherWidget: React.FC<WeatherWidgetProps> = ({ editMode, city = "Toronto" }) => {
    
    //START HERE
    const [weather, setWeather] = useState<WeatherData | null>(null);
    const [apiKey, setApiKey] = useState<string | null>(null);

    // Get API key from credentials service
    useEffect(() => {
    const getApiKey = async () => {
        try {
            const key = await (window as any).electron.getKey('weather-widget-api');
            console.log("Weather API key retrieved:", key);
            setApiKey(key);
        } catch (err) {
            console.error("Failed to get weather API key:", err);
        }
    };
    getApiKey();
}, []);

useEffect(() => {
    if (!apiKey) {
        console.log("No API key yet, waiting...");
        return;
    }
    
    const fetchWeather = async () => {
        try {
            console.log(`Fetching weather for ${city} with key: ${apiKey}`);
            const res = await fetch(
                `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${apiKey}&units=metric`
            );
            console.log("HTTP status:", res.status);
            const data = await res.json();
            console.log("Weather API response:", data);

            if (data.main && data.weather && data.weather.length > 0) {
                setWeather({
                    temp: Math.round(data.main.temp),
                    condition: data.weather[0].main,
                    icon: `https://openweathermap.org/img/wn/${data.weather[0].icon}@2x.png`,
                });
            } else {
                console.error("Unexpected weather API response:", data);
            }
        } catch (err) {
            console.error("Failed to fetch weather:", err);
        }
    };

    // Fetch weather immediately
    fetchWeather();
    
    // Set up interval to fetch weather every 10 minutes (600,000 ms)
    const interval = setInterval(() => {
        console.log("Auto-refreshing weather data...");
        fetchWeather();
    }, 10 * 60 * 1000);
    
    // Cleanup interval when component unmounts or dependencies change
    return () => {
        console.log("Clearing weather refresh interval");
        clearInterval(interval);
    };
    }, [city, apiKey]);


    //END HERE

    return (
        <div className={`flex widget-content h-full w-full flex-col items-center justify-center text-[24px] text-white rounded-lg relative ${
            editMode ? "bg-[rgba(255,255,255,0.05)]" : "bg-transparent"
        }`}
        >
        {weather ? (
            <div className="flex flex-col text-center items-center jusifty-center">
                {/* Weather icon 
                <img
                    src={weather.icon}
                    alt={weather.condition}
                    className="w-16 h-16 mb-2"
                />*/}
                <div className="text-md">{weather.temp}°C</div>
                <div className="text-sm">{weather.condition}</div>
            </div>
        ) : (
            <div>Loading...</div>
        )}
        </div>
    );
};

export { WeatherWidget };
