const { EventEmitter } = require("events");
const { logger } = require("../../utils");
const { getCredentialsService } = require("./credentials-service");

/**
 * @class AuthService
 * @description Main process authentication service for Luna AI
 * Handles JWT-based authentication with the Luna AI server
 * All HTTP requests are made from the main process to avoid CORS issues
 * Centralized token storage for all renderer windows
 * @extends EventEmitter
 */
class AuthService extends EventEmitter {
    constructor() {
        super();
        this.isDev = false;
        this.baseUrl = this.isDev
            ? "http://localhost:8765/auth"
            : "https://luna-ai-server-e32wusaf5a-uc.a.run.app/auth";
        this.token = null;
        this.refreshTimer = null;
        this.credentialsService = getCredentialsService();
        this.TOKEN_KEY = "auth-token"; // Key for storing token in keychain
    }

    /**
     * @description Persist token to secure keychain storage
     * @param {string} token JWT token to persist
     * @private
     */
    async persistToken(token) {
        await this.credentialsService.setCredentials(this.TOKEN_KEY, token);
    }

    /**
     * @description Load persisted token from secure keychain storage
     * @returns {Promise<string|null>} Persisted token or null if not found
     * @private
     */
    async loadPersistedToken() {
        return await this.credentialsService.getCredentials(this.TOKEN_KEY);
    }

    /**
     * @description Clear persisted token from secure keychain storage
     * @private
     */
    async clearPersistedToken() {
        await this.credentialsService.deleteCredentials(this.TOKEN_KEY);
    }

    /**
     * @description Initialize AuthService and restore any persisted tokens
     * @returns {Promise<void>}
     */
    async initialize() {
        try {
            const persistedToken = await this.loadPersistedToken();
            if (persistedToken) {
                // Verify token is still valid before setting it
                try {
                    const userData = await this.getCurrentUser(persistedToken);
                    this.token = persistedToken;
                    this.startTokenRefreshTimer();
                    logger.debug(
                        "AuthService",
                        "Restored valid token from keychain"
                    );
                    this.emit("authenticated", {
                        access_token: persistedToken,
                        ...userData,
                    });
                } catch (error) {
                    // Token is invalid, clear it
                    await this.clearPersistedToken();
                    logger.debug(
                        "AuthService",
                        `Cleared invalid persisted token: ${error.message}`
                    );
                }
            }
        } catch (error) {
            logger.error(
                "AuthService",
                `Failed to initialize token: ${error.message}`
            );
        }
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

        if (
            !response.ok ||
            (responseData.detail && Array.isArray(responseData.detail))
        ) {
            const errorMessage = this.parseServerError(responseData);
            throw new Error(errorMessage);
        }

        logger.debug(
            "AuthService",
            `User registered successfully: ${JSON.stringify(responseData)}`
        );

        // Store token automatically after successful registration
        if (responseData.access_token) {
            await this.setToken(responseData.access_token);
            this.emit("authenticated", responseData);
        }

        return responseData;
    }

    /**
     * @description Login with existing credentials
     * @param {Object} credentials Username and password
     * @param {string} credentials.username Username for login
     * @param {string} credentials.password Password for login
     * @returns {Promise<Object>} Authentication response with token
     */
    async login(credentials) {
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

        logger.debug(
            "AuthService",
            `User logged in successfully: ${credentials.username}`
        );

        // Store token automatically after successful login
        if (responseData.access_token) {
            await this.setToken(responseData.access_token);
            this.emit("authenticated", responseData);
        }

        return responseData;
    }

    /**
     * @description Get current authenticated user information
     * @param {string} token JWT token for authentication
     * @returns {Promise<Object>} User data from server
     */
    async getCurrentUser(token) {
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

        logger.debug(
            "AuthService",
            `Retrieved user info for user ID: ${responseData.id}`
        );

        return responseData;
    }

    /**
     * @description Refresh the current JWT token
     * @param {string} token Current JWT token
     * @returns {Promise<Object>} New authentication response with refreshed token
     */
    async refreshToken(token) {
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

        logger.debug("AuthService", "Token refreshed successfully");
        return responseData;
    }

    /**
     * @description Check if token needs refreshing
     * @param {string} token Current JWT token
     * @returns {Promise<boolean>} True if token should be refreshed
     */
    async checkTokenRefresh(token) {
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
            logger.debug("AuthService", "Token needs refresh");
        }

        return needsRefresh;
    }

    /**
     * @description Get the current authentication token
     * @returns {string|null} Current JWT token or null if not authenticated
     */
    getToken() {
        return this.token;
    }

    /**
     * @description Set the authentication token and start refresh timer
     * @param {string} token JWT token to store
     */
    async setToken(token) {
        this.token = token;
        await this.persistToken(token);
        this.startTokenRefreshTimer();
        logger.debug("AuthService", "Token stored and persisted securely");
    }

    /**
     * @description Clear the authentication token and stop refresh timer
     */
    async clearToken() {
        this.token = null;
        await this.clearPersistedToken();
        this.clearRefreshTimer();
        logger.debug("AuthService", "Token cleared from memory and keychain");
    }

    /**
     * @description Check if user is currently authenticated
     * @returns {boolean} True if authenticated with valid token
     */
    isAuthenticated() {
        return this.token !== null;
    }

    /**
     * @description Start automatic token refresh timer
     * @private
     */
    startTokenRefreshTimer() {
        this.clearRefreshTimer();

        // Check every 30 minutes
        this.refreshTimer = setInterval(
            async () => {
                if (this.token && (await this.checkTokenRefresh(this.token))) {
                    logger.debug(
                        "AuthService",
                        "Token expiring soon, refreshing..."
                    );
                    const authData = await this.refreshToken(this.token);
                    await this.setToken(authData.access_token);
                }
            },
            30 * 60 * 1000
        ); // 30 minutes
    }

    /**
     * @description Clear the refresh timer
     * @private
     */
    clearRefreshTimer() {
        if (this.refreshTimer) {
            clearInterval(this.refreshTimer);
            this.refreshTimer = null;
        }
    }
}

let authService = null;

/**
 * @description Get the singleton auth service instance
 * @returns {Promise<AuthService>} The auth service instance
 */
async function getAuthService() {
    if (!authService) {
        logger.debug("AuthService", "Initializing authentication service");
        authService = new AuthService();
        await authService.initialize(); // Initialize and restore any persisted tokens

        logger.success("AuthService", "Authentication service initialized.");
    }
    return authService;
}

module.exports = { getAuthService };
