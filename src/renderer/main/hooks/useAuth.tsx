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
    logout: () => Promise<void>;
    refreshToken: () => Promise<boolean>;
    isAuthenticated: boolean;
}

export const useAuth = (): UseAuthReturn => {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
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

            const authenticated = await authService.isAuthenticated();
            setIsAuthenticated(authenticated);

            if (authenticated) {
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
        console.log("login method called")
        const currentUser = await authService.getCurrentUser();
        setUser(currentUser);
        setIsAuthenticated(true);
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
        setIsAuthenticated(true);
    };

    const logout = async (): Promise<void> => {
        await authService.logout();
        setUser(null);
        setIsAuthenticated(false);
    };

    const refreshToken = async (): Promise<boolean> => {
        try {
            const success = await authService.refreshToken();
            if (!success) {
                setUser(null);
                setIsAuthenticated(false);
            }
            return success;
        } catch (error) {
            setUser(null);
            setIsAuthenticated(false);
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
        isAuthenticated,
    };
};
