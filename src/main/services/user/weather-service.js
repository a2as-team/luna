const { logger } = require("../../utils");

/**
 * @class WeatherService
 * @description Main process weather service for Luna AI
 * Handles weather API requests from the main process to avoid CORS issues
 */
class WeatherService {
    constructor() {
        this.baseUrl = "https://luna-ai-server-e32wusaf5a-uc.a.run.app/weather";
    }

    /**
     * @description Fetch weather data for a specific city
     * @param {string} city City name to fetch weather for
     * @returns {Promise<Object>} Weather data from Luna AI server
     */
    async fetchWeather(city) {
        try {
            const url = `${this.baseUrl}?city=${encodeURIComponent(city)}`;

            logger.debug(
                "WeatherService",
                `Fetching weather for city: ${city}`
            );

            const response = await fetch(url);

            if (!response.ok) {
                if (response.status === 404) {
                    throw new Error(
                        `City "${city}" not found. Please check the city name spelling.`
                    );
                } else if (response.status === 500) {
                    throw new Error(
                        "Weather service temporarily unavailable. Please try again later."
                    );
                } else {
                    throw new Error(
                        `Weather API request failed with status ${response.status}`
                    );
                }
            }

            const data = await response.json();

            logger.debug(
                "WeatherService",
                `Successfully fetched weather for ${city}`
            );

            return data;
        } catch (error) {
            logger.error(
                "WeatherService",
                `Failed to fetch weather for ${city}: ${error.message}`
            );
            throw error;
        }
    }

    /**
     * @description Get formatted weather data for a specific city
     * @param {string} city City name to fetch weather for
     * @returns {Promise<Object>} Formatted weather data
     */
    async getWeatherData(city) {
        try {
            const rawData = await this.fetchWeather(city);

            // Handle different possible response formats from your server
            // If your server returns OpenWeatherMap-like format
            if (rawData.main && rawData.weather && rawData.weather.length > 0) {
                return {
                    temp: Math.round(rawData.main.temp),
                    condition: rawData.weather[0].main,
                    description: rawData.weather[0].description,
                    icon: `https://openweathermap.org/img/wn/${rawData.weather[0].icon}@2x.png`,
                    humidity: rawData.main.humidity,
                    pressure: rawData.main.pressure,
                    feelsLike: Math.round(rawData.main.feels_like),
                    city: rawData.name,
                    country: rawData.sys.country,
                };
            }
            // If your server returns a simplified format
            else if (rawData.temperature !== undefined) {
                return {
                    temp: Math.round(rawData.temperature),
                    condition: rawData.condition || rawData.weather,
                    description: rawData.description,
                    icon: rawData.icon,
                    humidity: rawData.humidity,
                    pressure: rawData.pressure,
                    feelsLike: Math.round(
                        rawData.feelsLike || rawData.temperature
                    ),
                    city: rawData.city || city,
                    country: rawData.country,
                };
            } else {
                throw new Error("Unexpected weather API response format");
            }
        } catch (error) {
            logger.error(
                "WeatherService",
                `Failed to get weather data for ${city}: ${error.message}`
            );
            throw error;
        }
    }
}

let weatherService = null;

/**
 * @description Get the singleton weather service instance
 * @returns {WeatherService} The weather service instance
 */
function getWeatherService() {
    if (!weatherService) {
        logger.debug("WeatherService", "Creating weather service instance");
        weatherService = new WeatherService();
        logger.success("WeatherService", "Weather service ready");
    }
    return weatherService;
}

module.exports = { getWeatherService };
