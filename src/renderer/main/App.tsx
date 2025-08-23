import React from "react";
import SettingsPage from "./pages/SettingsPage";
import Configuration from "./pages/Configuration";
import RemindersPage from "./pages/RemindersPage";
import WorkspacesPage from "./pages/WorkspacesPage";
import MemoryPage from "./pages/MemoryPage";
import "./styles/globals.css";
import { useState } from "react";
import Lottie from "lottie-react";
import animationData from "../orb/public/animations/redsquare.json";

function App() {
    const [page, setPage] = useState("");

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
                <div className="App">
                    <h1 className="">Luna AI</h1>
                    <p>Configure your AI assistant</p>
                    <button onClick={toSettingsPage}>Settings</button>
                    <p> </p>
                    <button onClick={toConfiguration}>Configuration</button>
                    <Lottie animationData={animationData} loop={true} />;
                    <p> </p>
                    <button onClick={toRemindersPage}>Reminders</button>
                    <p> </p>
                    <button onClick={toWorkspacesPage}>Workspaces</button>
                    <p> </p>
                    <button onClick={toMemoryPage}>Memory</button>
                </div>
            );
    }

    return pageComponent;
}

export default App;
