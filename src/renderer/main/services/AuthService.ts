/**
 * AuthService - Centralized authentication service for Luna AI
 * Handles JWT-based authentication with the Luna AI server
 * Uses IPC to communicate with main process for HTTP requests
 */

// Export interfaces for use in other components
export interface User {
    id: number;
    username: string;
    tier: string;
    email?: string;
    is_active: boolean;
    created_at: string;
}

export interface AuthResponse {
    access_token: string;
    token_type: string;
    user_id: number;
    username: string;
    tier: string;
}

export interface LoginCredentials {
    username: string;
    password: string;
}

export interface RegisterData {
    username: string;
    password: string;
    email?: string;
    tier?: "free" | "premium" | "enterprise";
}

/**
 * AuthService class handles all authentication operations
 * including login, register, token management, and auto-refresh
 * HTTP requests are made through the main process via IPC to avoid CORS issues
 */
export class AuthService {
    private token: string | null = null;
    private refreshTimer: NodeJS.Timeout | null = null;

    constructor() {
        // Initialize service - will load stored token if available
    }

    /**
     * Register a new user account
     * @param userData Registration information
     * @returns Authentication response with token
     */
    async register(userData: RegisterData): Promise<AuthResponse> {
        try {
            const authData = await window.electron.authRegister(userData);
            this.setToken(authData.access_token);
            return authData;
        } catch (error: any) {
            // Clean up the error message by removing IPC prefix
            const cleanMessage = this.cleanErrorMessage(error.message);
            throw new Error(cleanMessage);
        }
    }

    /**
     * Login with existing credentials
     * @param credentials Username and password
     * @returns Authentication response with token
     */
    async login(credentials: LoginCredentials): Promise<AuthResponse> {
        try {
            const authData = await window.electron.authLogin(credentials);
            this.setToken(authData.access_token);
            return authData;
        } catch (error: any) {
            // Clean up the error message by removing IPC prefix
            const cleanMessage = this.cleanErrorMessage(error.message);
            throw new Error(cleanMessage);
        }
    }

    /**
     * Get current authenticated user information
     * @returns User data from server
     */
    async getCurrentUser(): Promise<User> {
        if (!this.token) {
            throw new Error("No authentication token available");
        }

        try {
            return await window.electron.authGetCurrentUser(this.token);
        } catch (error: any) {
            // Clean up the error message by removing IPC prefix
            const cleanMessage = this.cleanErrorMessage(error.message);
            throw new Error(cleanMessage);
        }
    }

    /**
     * Logout and clear all authentication data
     */
    logout(): void {
        this.token = null;
        this.clearRefreshTimer();
        this.clearTokenFromStorage();
    }

    /**
     * Refresh the current JWT token
     * @returns True if refresh successful, false otherwise
     */
    async refreshToken(): Promise<boolean> {
        if (!this.token) {
            return false;
        }

        try {
            const authData = await window.electron.authRefreshToken(this.token);
            this.setToken(authData.access_token);
            console.log("Token refreshed successfully");
            return true;
        } catch (error: any) {
            const cleanMessage = this.cleanErrorMessage(error.message);
            console.error("Token refresh failed:", cleanMessage);
            this.logout();
            return false;
        }
    }

    /**
     * Check if token needs refreshing
     * @returns True if token should be refreshed
     */
    async checkTokenRefresh(): Promise<boolean> {
        if (!this.token) {
            return false;
        }

        try {
            return await window.electron.authCheckTokenRefresh(this.token);
        } catch (error: any) {
            const cleanMessage = this.cleanErrorMessage(error.message);
            console.error("Error checking token refresh:", cleanMessage);
            return true; // Assume refresh needed on error
        }
    }

    /**
     * Get the current authentication token
     * @returns Current JWT token or null if not authenticated
     */
    getToken(): string | null {
        return this.token;
    }

    /**
     * Check if user is currently authenticated
     * @returns True if authenticated with valid token
     */
    isAuthenticated(): boolean {
        return this.token !== null;
    }

    /**
     * Initialize service and load stored token
     */
    initialize(): void {
        const storedToken = this.loadTokenFromStorage();
        if (storedToken) {
            this.token = storedToken;
            this.startTokenRefreshTimer();
        }
    }

    /**
     * Initialize service and refresh token if needed
     * Should be called on app startup
     */
    async initializeAndRefresh(): Promise<void> {
        this.initialize();

        if (this.isAuthenticated()) {
            // Check immediately on startup
            if (await this.checkTokenRefresh()) {
                await this.refreshToken();
            }
        }
    }

    // Private methods for internal token management

    /**
     * Clean error messages by removing IPC prefixes
     * @param errorMessage Raw error message from IPC
     * @returns Clean user-friendly error message
     */
    private cleanErrorMessage(errorMessage: string): string {
        // Remove "Error invoking remote method 'auth:*':" prefix
        const cleanMessage = errorMessage.replace(
            /^Error invoking remote method '[^']*':\s*Error:\s*/,
            ""
        );
        return cleanMessage || errorMessage; // Fallback to original if no match
    }

    /**
     * Set the authentication token and start refresh timer
     * @param token JWT token to store
     */
    private setToken(token: string): void {
        this.token = token;
        this.saveTokenToStorage(token);
        this.startTokenRefreshTimer();
    }

    /**
     * Save token to secure storage
     * @param token Token to save
     */
    private saveTokenToStorage(token: string): void {
        // Use Electron's secure storage (keytar recommended)
        // For development, localStorage is acceptable
        if (typeof window !== "undefined") {
            localStorage.setItem("luna_auth_token", token);
        }
        // TODO: Implement keytar for production
    }

    /**
     * Load token from secure storage
     * @returns Stored token or null if not found
     */
    private loadTokenFromStorage(): string | null {
        if (typeof window !== "undefined") {
            return localStorage.getItem("luna_auth_token");
        }
        return null;
        // TODO: Load from keytar for production
    }

    /**
     * Clear token from secure storage
     */
    private clearTokenFromStorage(): void {
        if (typeof window !== "undefined") {
            localStorage.removeItem("luna_auth_token");
        }
        // TODO: Clear from keytar for production
    }

    /**
     * Start automatic token refresh timer
     */
    private startTokenRefreshTimer(): void {
        this.clearRefreshTimer();

        // Check every 30 minutes
        this.refreshTimer = setInterval(
            async () => {
                if (await this.checkTokenRefresh()) {
                    console.log("Token expiring soon, refreshing...");
                    await this.refreshToken();
                }
            },
            30 * 60 * 1000
        ); // 30 minutes
    }

    /**
     * Clear the refresh timer
     */
    private clearRefreshTimer(): void {
        if (this.refreshTimer) {
            clearInterval(this.refreshTimer);
            this.refreshTimer = null;
        }
    }
}

// Export singleton instance
export const authService = new AuthService();
