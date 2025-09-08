const { logger } = require("../../utils");

/**
 * @class AuthService
 * @description Main process authentication service for Luna AI
 * Handles JWT-based authentication with the Luna AI server
 * All HTTP requests are made from the main process to avoid CORS issues
 */
class AuthService {
    constructor() {
        this.baseUrl = "http://localhost:8765/auth";
    }

    /**
     * @description Parse server error response and format user-friendly message
     * @param {Object} errorResponse Error response from server
     * @returns {string} User-friendly error message
     */
    parseServerError(errorResponse) {
        // Handle Pydantic validation errors
        if (errorResponse.detail && Array.isArray(errorResponse.detail)) {
            const errors = errorResponse.detail.map((error) => {
                // Extract field name from location path (excluding 'body')
                const fieldPath = error.loc
                    .filter((loc) => loc !== "body")
                    .join(".");
                const fieldName = fieldPath || "field";

                // Transform Pydantic validation messages to user-friendly messages
                const userFriendlyMessage = this.transformValidationMessage(
                    fieldName,
                    error
                );

                return userFriendlyMessage;
            });

            if (errors.length === 1) {
                return errors[0];
            } else {
                return `Please fix the following issues:\n${errors.map((err) => `• ${err}`).join("\n")}`;
            }
        }

        // Handle single detail string
        if (typeof errorResponse.detail === "string") {
            return errorResponse.detail;
        }

        // Fallback for other error formats
        return (
            errorResponse.message ||
            errorResponse.error ||
            "An unknown error occurred"
        );
    }

    /**
     * @description Transform Pydantic validation messages to user-friendly messages
     * @param {string} fieldName Field that failed validation
     * @param {Object} error Pydantic validation error object
     * @returns {string} User-friendly error message
     */
    transformValidationMessage(fieldName, error) {
        const { type, msg, ctx = {} } = error;

        // Capitalize field name for display
        const displayName =
            fieldName.charAt(0).toUpperCase() + fieldName.slice(1);

        // Transform based on validation type and field
        switch (type) {
            case "string_too_short":
                if (fieldName === "username") {
                    return `Username must be between 3 and 50 characters`;
                } else if (fieldName === "password") {
                    return `Password must be at least 8 characters long`;
                } else {
                    const min = ctx.min_length || "required";
                    return `${displayName} must be at least ${min} characters long`;
                }

            case "string_too_long":
                if (fieldName === "username") {
                    return `Username must be between 3 and 50 characters`;
                } else if (fieldName === "email") {
                    return `Email address cannot exceed 255 characters`;
                } else {
                    const max = ctx.max_length || "limit";
                    return `${displayName} cannot exceed ${max} characters`;
                }

            case "value_error":
                if (fieldName === "email") {
                    return `Please enter a valid email address`;
                }
                return `${displayName} format is invalid`;

            case "missing":
                return `${displayName} is required`;

            case "type_error":
                if (msg.includes("string")) {
                    return `${displayName} must be text`;
                }
                return `${displayName} has an invalid format`;

            default:
                // For any unhandled validation types, try to make the message more friendly
                if (msg.includes("String should have at least")) {
                    const minLength = msg.match(/(\d+)/)?.[1];
                    if (fieldName === "username" && minLength === "3") {
                        return `Username must be between 3 and 50 characters`;
                    } else if (fieldName === "password" && minLength === "8") {
                        return `Password must be at least 8 characters long`;
                    }
                }

                // Fallback: clean up the original message
                return msg
                    .replace(
                        "String should have at least",
                        `${displayName} must be at least`
                    )
                    .replace("characters", "characters long");
        }
    }

    /**
     * @description Register a new user account
     * @param {Object} userData Registration information
     * @param {string} userData.username Username for the account
     * @param {string} userData.password Password for the account
     * @param {string} [userData.email] Optional email address
     * @param {string} [userData.tier] Account tier (free, premium, enterprise)
     * @returns {Promise<Object>} Authentication response with token
     */
    async register(userData) {
        try {
            const response = await fetch(`${this.baseUrl}/register`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    username: userData.username,
                    password: userData.password,
                    email: userData.email,
                    tier: userData.tier || "free",
                }),
            });

            const responseData = await response.json();

            // Check for errors - either HTTP error status OR Pydantic validation errors in response
            if (
                !response.ok ||
                (responseData.detail && Array.isArray(responseData.detail))
            ) {
                const errorMessage = this.parseServerError(responseData);
                throw new Error(errorMessage);
            }

            logger.info(
                "AuthService",
                `User registered successfully: ${JSON.stringify(responseData)}`
            );

            return responseData;
        } catch (error) {
            logger.error(
                "AuthService",
                `Registration failed: ${error.message}`
            );
            throw error;
        }
    }

    /**
     * @description Login with existing credentials
     * @param {Object} credentials Username and password
     * @param {string} credentials.username Username for login
     * @param {string} credentials.password Password for login
     * @returns {Promise<Object>} Authentication response with token
     */
    async login(credentials) {
        try {
            const response = await fetch(`${this.baseUrl}/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(credentials),
            });

            const responseData = await response.json();

            // Check for errors - either HTTP error status OR Pydantic validation errors in response
            if (
                !response.ok ||
                (responseData.detail && Array.isArray(responseData.detail))
            ) {
                const errorMessage = this.parseServerError(responseData);
                throw new Error(errorMessage);
            }

            logger.info(
                "AuthService",
                `User logged in successfully: ${credentials.username}`
            );
            return responseData;
        } catch (error) {
            logger.error("AuthService", `Login failed: ${error.message}`);
            throw error;
        }
    }

    /**
     * @description Get current authenticated user information
     * @param {string} token JWT token for authentication
     * @returns {Promise<Object>} User data from server
     */
    async getCurrentUser(token) {
        try {
            const response = await fetch(`${this.baseUrl}/me`, {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            const responseData = await response.json();

            // Check for errors - either HTTP error status OR Pydantic validation errors in response
            if (
                !response.ok ||
                (responseData.detail && Array.isArray(responseData.detail))
            ) {
                const errorMessage = this.parseServerError(responseData);
                throw new Error(errorMessage);
            }

            logger.info(
                "AuthService",
                `Retrieved user info for user ID: ${responseData.id}`
            );
            return responseData;
        } catch (error) {
            logger.error(
                "AuthService",
                `Failed to get user info: ${error.message}`
            );
            throw error;
        }
    }

    /**
     * @description Refresh the current JWT token
     * @param {string} token Current JWT token
     * @returns {Promise<Object>} New authentication response with refreshed token
     */
    async refreshToken(token) {
        try {
            const response = await fetch(`${this.baseUrl}/refresh`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    token: token,
                }),
            });

            const responseData = await response.json();

            // Check for errors - either HTTP error status OR Pydantic validation errors in response
            if (
                !response.ok ||
                (responseData.detail && Array.isArray(responseData.detail))
            ) {
                const errorMessage = this.parseServerError(responseData);
                throw new Error(errorMessage);
            }

            logger.info("AuthService", "Token refreshed successfully");
            return responseData;
        } catch (error) {
            logger.error(
                "AuthService",
                `Token refresh failed: ${error.message}`
            );
            throw error;
        }
    }

    /**
     * @description Check if token needs refreshing
     * @param {string} token Current JWT token
     * @returns {Promise<boolean>} True if token should be refreshed
     */
    async checkTokenRefresh(token) {
        try {
            const response = await fetch(`${this.baseUrl}/check-refresh`, {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            if (!response.ok) {
                return false;
            }

            const result = await response.json();
            const needsRefresh = result.needs_refresh || false;

            if (needsRefresh) {
                logger.info("AuthService", "Token needs refresh");
            }

            return needsRefresh;
        } catch (error) {
            logger.error(
                "AuthService",
                `Error checking token refresh: ${error.message}`
            );
            return true; // Assume refresh needed on error
        }
    }
}

let authService = null;

/**
 * @description Get the singleton auth service instance
 * @returns {AuthService} The auth service instance
 */
function getAuthService() {
    if (!authService) {
        authService = new AuthService();
    }
    return authService;
}

module.exports = { getAuthService };
