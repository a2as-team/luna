import React, { useState } from "react";

interface User {
    id: number;
    username: string;
    tier: string;
    email?: string;
    is_active: boolean;
    created_at: string;
}

interface LoginCredentials {
    username: string;
    password: string;
}

interface RegisterData {
    username: string;
    password: string;
    email?: string;
    tier?: string;
}

interface AuthModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAuthenticated: (user: User) => void;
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
}

const AuthenticationModal: React.FC<AuthModalProps> = ({
    isOpen,
    onClose,
    onAuthenticated,
    login,
    register,
}) => {
    const [mode, setMode] = useState<"login" | "register">("login");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Form states
    const [loginForm, setLoginForm] = useState<LoginCredentials>({
        username: "",
        password: "",
    });

    const [registerForm, setRegisterForm] = useState<RegisterData>({
        username: "",
        password: "",
        email: "",
        tier: "free",
    });

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            await login(loginForm);
            const user = await window.electron.getUserInfo();
            onAuthenticated(user);
            setTimeout(() => resetForms(), 100);
        } catch (error: any) {
            setError(error.message || "Login failed");
        } finally {
            setLoading(false);
        }
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            await register(registerForm);
            const user = await window.electron.getUserInfo();
            onAuthenticated(user);
            setTimeout(() => resetForms(), 100);
        } catch (error: any) {
            setError(error.message || "Registration failed");
        } finally {
            setLoading(false);
        }
    };

    const resetForms = () => {
        setLoginForm({ username: "", password: "" });
        setRegisterForm({
            username: "",
            password: "",
            email: "",
            tier: "free",
        });
        setError(null);
    };

    const switchMode = (newMode: "login" | "register") => {
        setMode(newMode);
        resetForms();
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-transparent flex items-center justify-center z-50 backdrop-blur-2xl overflow-hidden">
            <div className="flex flex-col items-center justify-center aspect-square border border-borderColor rounded-full w-full max-w-[1000px] mx-4 p-36">
                <div className="flex flex-col items-center justify-center aspect-square border border-borderColor rounded-full w-full max-w-[1000px] mx-4 p-16">
                    <div className="flex flex-col">
                        <h2 className="text-2xl font-bold text-white mb-6 text-center">
                            Luna AI Authentication
                        </h2>

                        {/* Tab buttons */}
                        <div className="flex mb-6 bg-glassy rounded-lg p-1 gap-1">
                            <button
                                onClick={() => switchMode("login")}
                                className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                                    mode === "login"
                                        ? "bg-white/10 text-white"
                                        : "text-gray-300 hover:text-white hover:bg-white/5"
                                }`}
                            >
                                Login
                            </button>
                            <button
                                onClick={() => switchMode("register")}
                                className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                                    mode === "register"
                                        ? "bg-white/10 text-white"
                                        : "text-gray-300 hover:text-white hover:bg-white/5"
                                }`}
                            >
                                Register
                            </button>
                        </div>

                        {/* Error messages */}
                        {error && (
                            <div className="mb-4 p-3 bg-red-600 bg-opacity-20 border border-red-500 rounded-md">
                                <p className="text-red-400 text-sm">{error}</p>
                            </div>
                        )}

                        {/* Login Form */}
                        {mode === "login" && (
                            <form onSubmit={handleLogin} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-300 mb-2">
                                        Username
                                    </label>
                                    <input
                                        type="text"
                                        value={loginForm.username}
                                        onChange={(e) =>
                                            setLoginForm((prev) => ({
                                                ...prev,
                                                username: e.target.value,
                                            }))
                                        }
                                        className="w-full px-3 py-2 bg-glassy border border-borderColor rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#70d8ebaa] focus:border-transparent"
                                        placeholder="Enter username"
                                        required
                                        disabled={loading}
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-300 mb-2">
                                        Password
                                    </label>
                                    <input
                                        type="password"
                                        value={loginForm.password}
                                        onChange={(e) =>
                                            setLoginForm((prev) => ({
                                                ...prev,
                                                password: e.target.value,
                                            }))
                                        }
                                        className="w-full px-3 py-2 bg-glassy border border-borderColor rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#70d8ebaa] focus:border-transparent"
                                        placeholder="Enter password"
                                        required
                                        disabled={loading}
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full py-2 px-4 bg-[#70d8eb22] hover:bg-[#9bf0ff55] disabled:bg-white/5 border border-[#70d8ebaa] disabled:text-gray-400 text-white font-medium rounded-md transition-colors"
                                >
                                    {loading ? "Logging in..." : "Login"}
                                </button>
                            </form>
                        )}

                        {/* Register Form */}
                        {mode === "register" && (
                            <form
                                onSubmit={handleRegister}
                                className="space-y-4"
                            >
                                <div>
                                    <label className="block text-sm font-medium text-gray-300 mb-2">
                                        Username
                                    </label>
                                    <input
                                        type="text"
                                        value={registerForm.username}
                                        onChange={(e) =>
                                            setRegisterForm((prev) => ({
                                                ...prev,
                                                username: e.target.value,
                                            }))
                                        }
                                        className="w-full px-3 py-2 bg-glassy border border-borderColor rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#70d8ebaa] focus:border-transparent"
                                        placeholder="Choose username"
                                        required
                                        disabled={loading}
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-300 mb-2">
                                        Email
                                    </label>
                                    <input
                                        type="email"
                                        value={registerForm.email}
                                        onChange={(e) =>
                                            setRegisterForm((prev) => ({
                                                ...prev,
                                                email: e.target.value,
                                            }))
                                        }
                                        className="w-full px-3 py-2 bg-glassy border border-borderColor rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#70d8ebaa] focus:border-transparent"
                                        placeholder="Enter email"
                                        required
                                        disabled={loading}
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-300 mb-2">
                                        Password
                                    </label>
                                    <input
                                        type="password"
                                        value={registerForm.password}
                                        onChange={(e) =>
                                            setRegisterForm((prev) => ({
                                                ...prev,
                                                password: e.target.value,
                                            }))
                                        }
                                        className="w-full px-3 py-2 bg-glassy border border-borderColor rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#70d8ebaa] focus:border-transparent"
                                        placeholder="Choose password"
                                        required
                                        disabled={loading}
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-300 mb-2">
                                        Tier
                                    </label>
                                    <select
                                        value={registerForm.tier}
                                        onChange={(e) =>
                                            setRegisterForm((prev) => ({
                                                ...prev,
                                                tier: e.target.value as
                                                    | "free"
                                                    | "premium"
                                                    | "enterprise",
                                            }))
                                        }
                                        className="w-full px-3 py-2 bg-glassy border border-borderColor rounded-md text-white focus:outline-none focus:ring-2 focus:ring-[#70d8ebaa] focus:border-transparent"
                                        disabled={loading}
                                    >
                                        <option value="free">Free</option>
                                        <option value="premium">Premium</option>
                                        <option value="enterprise">
                                            Enterprise
                                        </option>
                                    </select>
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full py-2 px-4 bg-[#70d8eb22] disabled:bg-white/5 border hover:bg-[#9bf0ff55] border-[#70d8ebaa] disabled:text-gray-400 text-white font-medium rounded-md transition-colors"
                                >
                                    {loading
                                        ? "Creating account..."
                                        : "Register"}
                                </button>
                            </form>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AuthenticationModal;
