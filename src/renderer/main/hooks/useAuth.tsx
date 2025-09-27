import { useState, useEffect } from "react";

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
    isAuthenticated: boolean;
}

export const useAuth = (): UseAuthReturn => {
    const [user, setUser] = useState<User | null>(null);
    const [isAuthenticated, setIsAuthenticated] = useState(false);

    useEffect(() => {
        initializeAuth();

        // Listen for authentication state changes from main process
        const handleAuthChange = (data: {
            isAuthenticated: boolean;
            user: User | null;
        }) => {
            console.log("Authentication state changed:", data);
            setIsAuthenticated(data.isAuthenticated);
            setUser(data.user);
        };

        window.electron.onAuthenticationChanged(handleAuthChange);

        return () => {
            window.electron.removeAuthenticationChangedListener(
                handleAuthChange
            );
        };
    }, []);

    const initializeAuth = async () => {
        try {
            const currentUser = await window.electron.getUserInfo();
            setUser(currentUser);
            setIsAuthenticated(true);
            console.log(currentUser);
        } catch (error) {
            console.log("Not authenticated on initialization:", error);
            setUser(null);
            setIsAuthenticated(false);
        }
    };

    const login = async (credentials: {
        username: string;
        password: string;
    }): Promise<void> => {
        // Just call the main process directly - authentication event will handle UI updates
        await window.electron.login(credentials);
        console.log(
            "Login request completed - waiting for authentication event"
        );
    };

    const register = async (userData: {
        username: string;
        password: string;
        email?: string;
        tier?: string;
    }): Promise<void> => {
        // Just call the main process directly - authentication event will handle UI updates
        await window.electron.register({
            ...userData,
            tier:
                (userData.tier as "free" | "premium" | "enterprise") || "free",
        });
        console.log(
            "Registration request completed - waiting for authentication event"
        );
    };

    const logout = async (): Promise<void> => {
        // Just call the main process directly - authentication event will handle UI updates
        await window.electron.logout();
        console.log(
            "Logout request completed - waiting for authentication event"
        );
    };

    return {
        user,
        login,
        register,
        logout,
        isAuthenticated,
    };
};
