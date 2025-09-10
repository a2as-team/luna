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
 * AuthService class handles authentication operations for renderer processes
 * Token management is centralized in the main process
 * HTTP requests are made through the main process via IPC to avoid CORS issues
 */
export class AuthService {
    constructor() {
        // Token management is handled by main process
    }

    /**
     * Register a new user account
     * @param userData Registration information
     * @returns Authentication response with token
     */
    async register(userData: RegisterData): Promise<AuthResponse> {
        try {
            const authData = await window.electron.authRegister(userData);
            console.log(authData);
            // Token is automatically stored in main process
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
            console.log(authData);
            // Token is automatically stored in main process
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
        const token = await window.electron.authGetToken();
        if (!token) {
            throw new Error("No authentication token available");
        }

        try {
            return await window.electron.authGetCurrentUser(token);
        } catch (error: any) {
            // Clean up the error message by removing IPC prefix
            const cleanMessage = this.cleanErrorMessage(error.message);
            throw new Error(cleanMessage);
        }
    }

    /**
     * Logout and clear all authentication data
     */
    async logout(): Promise<void> {
        await window.electron.authClearToken();
    }

    /**
     * Refresh the current JWT token
     * @returns True if refresh successful, false otherwise
     */
    async refreshToken(): Promise<boolean> {
        const token = await window.electron.authGetToken();
        if (!token) {
            return false;
        }

        try {
            await window.electron.authRefreshToken(token);
            // Token is automatically updated in main process
            console.log("Token refreshed successfully");
            return true;
        } catch (error: any) {
            const cleanMessage = this.cleanErrorMessage(error.message);
            console.error("Token refresh failed:", cleanMessage);
            await this.logout();
            return false;
        }
    }

    /**
     * Check if token needs refreshing
     * @returns True if token should be refreshed
     */
    async checkTokenRefresh(): Promise<boolean> {
        const token = await window.electron.authGetToken();
        if (!token) {
            return false;
        }

        try {
            return await window.electron.authCheckTokenRefresh(token);
        } catch (error: any) {
            const cleanMessage = this.cleanErrorMessage(error.message);
            console.error("Error checking token refresh:", cleanMessage);
            return true; // Assume refresh needed on error
        }
    }

    /**
     * Get the current authentication token from main process
     * @returns Current JWT token or null if not authenticated
     */
    async getToken(): Promise<string | null> {
        return await window.electron.authGetToken();
    }

    /**
     * Check if user is currently authenticated
     * @returns True if authenticated with valid token
     */
    async isAuthenticated(): Promise<boolean> {
        return await window.electron.authIsAuthenticated();
    }

    /**
     * Initialize service - no longer needed as tokens are managed by main process
     */
    initialize(): void {
        // Token management is handled by main process
    }

    /**
     * Initialize service and refresh token if needed
     * Should be called on app startup
     */
    async initializeAndRefresh(): Promise<void> {
        // Token management and refresh is handled by main process
        // This method is kept for backward compatibility
    }

    // Private helper methods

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
}

// Export singleton instance
export const authService = new AuthService();
