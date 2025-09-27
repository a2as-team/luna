/**
 * AuthService - Handles authentication via IPC communication with main process
 * Simplified architecture - all token management is handled by main process
 */

// Re-export types that are already defined in the TypeScript definitions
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

export class AuthService {
    /**
     * Get current authenticated user
     * Token management is handled by main process
     */
    async getCurrentUser(): Promise<User> {
        try {
            return await window.electron.getUserInfo();
        } catch (error) {
            console.error("[AuthService] Failed to get current user:", error);
            throw error;
        }
    }

    /**
     * Login with credentials
     * Main process handles token storage and management
     * Returns user data on success
     */
    async login(credentials: LoginCredentials): Promise<User> {
        try {
            const user = await window.electron.login(credentials);
            console.log("[AuthService] Login successful");
            return user;
        } catch (error) {
            console.error("[AuthService] Login failed:", error);
            throw error;
        }
    }

    /**
     * Register new user
     * Main process handles token storage and management
     * Returns user data on success
     */
    async register(userData: RegisterData): Promise<User> {
        try {
            const user = await window.electron.register(userData);
            console.log("[AuthService] Registration successful");
            return user;
        } catch (error) {
            console.error("[AuthService] Registration failed:", error);
            throw error;
        }
    }

    /**
     * Logout current user
     * Main process handles token cleanup
     */
    async logout(): Promise<void> {
        try {
            await window.electron.logout();
            console.log("[AuthService] Logout successful");
        } catch (error) {
            console.error("[AuthService] Logout failed:", error);
            throw error;
        }
    }
}
