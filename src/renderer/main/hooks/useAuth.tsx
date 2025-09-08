import { useState, useEffect, useRef } from "react";
import { AuthService } from "../services/AuthService";

interface User {
    id: number;
    username: string;
    tier: string;
    email?: string;
    is_active: boolean;
    created_at: string;
}

interface UseAuthReturn {
    user: User | null;
    loading: boolean;
    authService: AuthService;
    login: (credentials: {
        username: string;
        password: string;
    }) => Promise<void>;
    register: (userData: {
        username: string;
        password: string;
        email?: string;
        tier?: string;
    }) => Promise<void>;
    logout: () => void;
    refreshToken: () => Promise<boolean>;
    isAuthenticated: boolean;
}

export const useAuth = (): UseAuthReturn => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const authServiceRef = useRef<AuthService | null>(null);

    // Initialize AuthService once
    if (!authServiceRef.current) {
        authServiceRef.current = new AuthService();
    }

    const authService = authServiceRef.current;

    useEffect(() => {
        initializeAuth();
    }, []);

    const initializeAuth = async () => {
        setLoading(true);

        try {
            // Initialize and check for existing auth
            await authService.initializeAndRefresh();

            if (authService.isAuthenticated()) {
                const currentUser = await authService.getCurrentUser();
                setUser(currentUser);
            }
        } catch (error) {
            console.error("Auth initialization failed:", error);
            // User will need to login
            setUser(null);
        } finally {
            setLoading(false);
        }
    };

    const login = async (credentials: {
        username: string;
        password: string;
    }): Promise<void> => {
        const authData = await authService.login(credentials);
        const currentUser = await authService.getCurrentUser();
        setUser(currentUser);
    };

    const register = async (userData: {
        username: string;
        password: string;
        email?: string;
        tier?: string;
    }): Promise<void> => {
        const authData = await authService.register({
            ...userData,
            tier:
                (userData.tier as "free" | "premium" | "enterprise") || "free",
        });
        const currentUser = await authService.getCurrentUser();
        setUser(currentUser);
    };

    const logout = (): void => {
        authService.logout();
        setUser(null);
    };

    const refreshToken = async (): Promise<boolean> => {
        try {
            const success = await authService.refreshToken();
            if (!success) {
                setUser(null);
            }
            return success;
        } catch (error) {
            setUser(null);
            return false;
        }
    };

    return {
        user,
        loading,
        authService,
        login,
        register,
        logout,
        refreshToken,
        isAuthenticated: authService.isAuthenticated(),
    };
};
