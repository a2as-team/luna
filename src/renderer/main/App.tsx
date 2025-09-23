import React from "react";
import SettingsPage from "./pages/SettingsPage";
import Configuration from "./pages/Configuration";
import RemindersPage from "./pages/RemindersPage";
import WorkspacesPage from "./pages/WorkspacesPage";
import MemoryPage from "./pages/MemoryPage";
import "./styles/globals.css";
import { useState, useEffect, useRef } from "react";
import WidgetGrid, { WidgetGridRef } from "./components/main/WidgetGrid";
import { Button } from "./components/main/Button";
import { ThemeProvider, useTheme } from "./contexts/ThemeContext";
import { FontProvider } from "./contexts/FontContext";
import { OrbColorsProvider } from "./contexts/OrbColorsContext";

// Authentication components
import LoadingScreen from "./components/LoadingScreen";
import AuthenticationModal from "./components/AuthenticationModal";
import UserInfo from "./components/UserInfo";
import { useAuth } from "./hooks/useAuth";

// Main App content component (needs to be separate to use useTheme hook)
function AppContent() {
    const { theme } = useTheme();
    const { user, loading, authService, login, register, logout } = useAuth();

    const [page, setPage] = useState("");
    const [currentTime, setCurrentTime] = useState(new Date());
    const [menuOpen, setMenuOpen] = useState(false);
    const [isLoaded, setIsLoaded] = useState(false);
    const [editMode, setEditMode] = useState(false);
    const [backgroundImage, setBackgroundImage] = useState<string>(() => {
        return (
            localStorage.getItem("luna-background-image") ||
            require("./public/forest.jpg")
        );
    });
    const widgetGridRef = useRef<WidgetGridRef>(null);

    // Authentication state
    const [authModalOpen, setAuthModalOpen] = useState(false);
    const [authTestPanelOpen, setAuthTestPanelOpen] = useState(false);
    const [authenticationJustSucceeded, setAuthenticationJustSucceeded] =
        useState(false);

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentTime(new Date());
        }, 1000);

        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        // Trigger the blur-in effect after component mounts
        const loadTimer = setTimeout(() => {
            setIsLoaded(true);
        }, 100); // Small delay to ensure smooth transition

        return () => clearTimeout(loadTimer);
    }, []);

    useEffect(() => {
        // Listen for background image changes
        const handleBackgroundChange = (event: CustomEvent) => {
            setBackgroundImage(event.detail);
        };

        window.addEventListener(
            "background-image-changed",
            handleBackgroundChange as EventListener
        );

        return () => {
            window.removeEventListener(
                "background-image-changed",
                handleBackgroundChange as EventListener
            );
        };
    }, []);

    // Keyboard shortcut for auth test panel (Ctrl+Shift+A)
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.ctrlKey && event.shiftKey && event.key === "A") {
                event.preventDefault();
                setAuthTestPanelOpen((prev) => !prev);
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, []);

    // Show auth modal if not authenticated and not loading
    useEffect(() => {
        // Only open modal if:
        // 1. Not loading
        // 2. No user authenticated
        // 3. Modal is not already open
        // 4. Authentication didn't just succeed (prevent race condition)
        if (
            !loading &&
            !user &&
            !authModalOpen &&
            !authenticationJustSucceeded
        ) {
            setAuthModalOpen(true);
        }

        // Reset the flag after a short delay to allow for normal modal opening in future
        if (authenticationJustSucceeded) {
            const timer = setTimeout(() => {
                setAuthenticationJustSucceeded(false);
            }, 1000);
            return () => clearTimeout(timer);
        }
    }, [loading, user, authModalOpen, authenticationJustSucceeded]);

    const toggleMenu = () => {
        setMenuOpen(!menuOpen);
    };

    const toSettingsPage = () => {
        setPage("settings");
    };

    const toConfiguration = () => {
        setPage("configuration");
    };

    const toRemindersPage = () => {
        setPage("reminders");
    };

    const toWorkspacesPage = () => {
        setPage("workspaces");
    };

    const toMemoryPage = () => {
        setPage("memory");
    };

    const toHomePage = () => {
        setPage("");
    };

    const handleAuthRequired = () => {
        setAuthModalOpen(true);
    };

    const handleAuthSuccess = (authenticatedUser: any) => {
        // Close modal immediately and set flag to prevent reopening
        setAuthModalOpen(false);
        setAuthenticationJustSucceeded(true);

        // The useAuth hook will update the user state asynchronously
        // The flag prevents the modal from reopening due to race condition

        // Notify orb window to retry server connection after authentication
        window.electron.notifyAuthSuccess();
    };

    const handleLogout = async () => {
        // Notify orb window to disconnect from server before logout
        window.electron.notifyLogout();

        await logout();
        setAuthModalOpen(true);
    };

    // Show loading screen while initializing auth
    if (loading) {
        return <LoadingScreen />;
    }

    let pageComponent;

    switch (page) {
        case "settings":
            pageComponent = <SettingsPage goBack={toHomePage} />;
            break;
        case "configuration":
            pageComponent = <Configuration goBack={toHomePage} />;
            break;
        case "reminders":
            pageComponent = <RemindersPage goBack={toHomePage} />;
            break;
        case "workspaces":
            pageComponent = <WorkspacesPage goBack={toHomePage} />;
            break;
        case "memory":
            pageComponent = <MemoryPage goBack={toHomePage} />;
            break;
        default:
            // Home page
            pageComponent = (
                <div className="relative min-h-screen w-full bg-black overflow-x-hidden">
                    <img
                        src={backgroundImage}
                        alt="Background"
                        className="absolute inset-0 object-cover w-full h-full z-0"
                    />
                    <div className="absolute top-[-30rem] left-1/2 transform -translate-x-1/2 w-[90rem] h-[45rem] border-[0.05px] border-[rgba(255,255,255,0.2)] rounded-b-full z-5 backdrop-blur-[2px]"></div>
                    <div className="relative z-10 tracking-tighter">
                        {/* Overlay for menu */}
                        {menuOpen && (
                            <div
                                className="fixed inset-0 transition-opacity duration-300 z-20"
                                onClick={toggleMenu}
                            />
                        )}

                        {/* Collapsible sidebar menu */}
                        <div
                            className={`fixed top-0 left-0 h-full w-80 bg-black/10 backdrop-blur-lg border-[0.05px] border-[rgba(255,255,255,0.2)] z-30 transform transition-transform duration-300 ease-in-out ${
                                menuOpen ? "translate-x-0" : "-translate-x-full"
                            }`}
                        >
                            <div className="px-6 py-10">
                                <div
                                    onClick={toggleMenu}
                                    className="flex justify-between items-center mb-8 px-1 pt-8"
                                >
                                    <h2 className="text-xl font-semibold text-white">
                                        Widget Menu
                                    </h2>
                                    <button className="text-white hover:text-gray-300 transition-colors">
                                        ✕
                                    </button>
                                </div>

                                <nav className="space-y-4">
                                    {editMode && (
                                        <div className="flex flex-col gap-4">
                                            <Button
                                                label="Greeting"
                                                onClick={() =>
                                                    widgetGridRef.current?.addWidget(
                                                        "text"
                                                    )
                                                }
                                            />
                                            <Button
                                                label="Time"
                                                onClick={() =>
                                                    widgetGridRef.current?.addWidget(
                                                        "time"
                                                    )
                                                }
                                            />
                                            <Button
                                                label="Reminder"
                                                onClick={() =>
                                                    widgetGridRef.current?.addWidget(
                                                        "reminder"
                                                    )
                                                }
                                            />
                                            <Button
                                                label="Weather"
                                                onClick={() =>
                                                    widgetGridRef.current?.addWidget(
                                                        "weather"
                                                    )
                                                }
                                            />
                                        </div>
                                    )}
                                </nav>
                            </div>
                        </div>

                        {/* Collapsible navbar - slides down on hover */}
                        <div className="group fixed top-[30px] left-0 right-0 z-20">
                            {/* Hover trigger area */}
                            <div className="h-12 w-full"></div>

                            {/* Actual navbar that slides down */}
                            <nav className="absolute top-0 left-0 right-0 flex flex-row text-white items-center py-3 px-4 backdrop-blur-sm transform -translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out">
                                <div className="justify-start w-full flex items-center gap-2">
                                    <button
                                        onClick={() => {
                                            setEditMode(!editMode);
                                        }}
                                        className={`transition-colors p-1 ${editMode ? "text-blue-400 hover:text-blue-300" : "text-white hover:text-gray-300"}`}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.animation =
                                                "wobble 0.3s ease-in-out";
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.animation =
                                                "";
                                        }}
                                    >
                                        <svg
                                            width="18"
                                            height="18"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.5"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        >
                                            <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                                            <path d="m15 5 4 4" />
                                        </svg>
                                    </button>
                                    <button
                                        onClick={() => {
                                            toggleMenu();
                                        }}
                                        className="transition-colors mx-2 text-white"
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.animation =
                                                "wobble 0.3s ease-in-out";
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.animation =
                                                "";
                                        }}
                                    >
                                        {editMode ? (
                                            <svg
                                                width="18"
                                                height="18"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="1.5"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            >
                                                <path d="M12 5v14" />
                                                <path d="M5 12h14" />
                                            </svg>
                                        ) : (
                                            " "
                                        )}
                                    </button>
                                </div>
                                <div className="flex flex-row items-center justify-end gap-4">
                                    <button
                                        onClick={() => {
                                            if (editMode) {
                                                setEditMode(false);
                                            }
                                            toMemoryPage();
                                        }}
                                        className="transition-colors p-1 hover:text-gray-300"
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.animation =
                                                "wobble 0.3s ease-in-out";
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.animation =
                                                "";
                                        }}
                                    >
                                        <svg
                                            width="18"
                                            height="18"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.5"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        >
                                            <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                                            <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                                        </svg>
                                    </button>
                                    <button
                                        onClick={() => {
                                            if (editMode) {
                                                setEditMode(false);
                                            }
                                            toWorkspacesPage();
                                        }}
                                        className="transition-colors p-1 hover:text-gray-300"
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.animation =
                                                "wobble 0.3s ease-in-out";
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.animation =
                                                "";
                                        }}
                                    >
                                        <svg
                                            width="18"
                                            height="18"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.5"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        >
                                            <rect
                                                x="2"
                                                y="3"
                                                width="20"
                                                height="14"
                                                rx="2"
                                                ry="2"
                                            />
                                            <line
                                                x1="8"
                                                y1="21"
                                                x2="16"
                                                y2="21"
                                            />
                                            <line
                                                x1="12"
                                                y1="17"
                                                x2="12"
                                                y2="21"
                                            />
                                        </svg>
                                    </button>
                                    <button
                                        onClick={() => {
                                            if (editMode) {
                                                setEditMode(false);
                                            }
                                            toRemindersPage();
                                        }}
                                        className="transition-colors p-1 hover:text-gray-300"
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.animation =
                                                "wobble 0.3s ease-in-out";
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.animation =
                                                "";
                                        }}
                                    >
                                        <svg
                                            width="18"
                                            height="18"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.5"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        >
                                            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                                            <path d="m13.73 21a2 2 0 0 1-3.46 0" />
                                        </svg>
                                    </button>
                                    <button
                                        onClick={() => {
                                            if (editMode) {
                                                setEditMode(false);
                                            }
                                            toConfiguration();
                                        }}
                                        className="transition-all duration-300 ease-in-out hover:rotate-90 p-1"
                                    >
                                        <svg
                                            width="18"
                                            height="18"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.5"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        >
                                            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                                            <circle cx="12" cy="12" r="3" />
                                        </svg>
                                    </button>
                                </div>
                            </nav>
                        </div>

                        <div className="flex flex-col items-center justify-center h-full p-12 pt-16">
                            {/* Added pt-16 to account for hover area */}
                            {/* User Info - show when authenticated */}
                            {user && (
                                <div className="absolute top-20 right-6 z-20">
                                    <UserInfo
                                        user={user}
                                        onLogout={handleLogout}
                                    />
                                </div>
                            )}

                            {/* Widget Grid placed in the center content area */}
                            <div className="w-full flex justify-center mb-8">
                                <WidgetGrid
                                    ref={widgetGridRef}
                                    editMode={editMode}
                                    setEditMode={setEditMode}
                                    onReminderClick={toRemindersPage}
                                />
                            </div>
                            {/* 
                            <div className="flex flex-row gap-6">
                                <Card header="Reminder" description="Lorem ipsum dolor sit amet, consectetur adipiscing elit, 
                                    sed do eiusmod tempor incididunt ut labore et dolore magna." onClick={toRemindersPage} />
                                <Card header="Reminder" description="Lorem ipsum dolor sit amet, consectetur adipiscing elit, 
                                    sed do eiusmod tempor incididunt ut labore et dolore magna." onClick={toRemindersPage} />
                            </div>*/}
                        </div>
                    </div>
                </div>
            );
    }

    return (
        <div
            className={`transition-all duration-1000 ease-out ${
                isLoaded ? "blur-0 opacity-100" : "blur-md opacity-0"
            }`}
        >
            {/* Background image - only visible in glass mode, fixed to viewport */}
            {theme === "glass" && (
                <img
                    src={backgroundImage}
                    alt="Background"
                    className="fixed inset-0 object-cover w-screen h-screen z-0"
                />
            )}
            {/* Content container */}
            <div className="relative min-h-screen w-full">
                <div className="relative z-10">{pageComponent}</div>

                {/* Authentication Modal */}
                <AuthenticationModal
                    isOpen={authModalOpen}
                    onClose={() => (user ? setAuthModalOpen(false) : null)} // Only allow closing if authenticated
                    onAuthenticated={handleAuthSuccess}
                    authService={authService}
                    login={login}
                    register={register}
                />
            </div>
        </div>
    );
}

// Main App wrapper with providers
function App() {
    return (
        <ThemeProvider>
            <FontProvider>
                <OrbColorsProvider>
                    <AppContent />
                </OrbColorsProvider>
            </FontProvider>
        </ThemeProvider>
    );
}

export default App;
