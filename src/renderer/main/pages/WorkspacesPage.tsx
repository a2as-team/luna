import React, { useState, useEffect } from "react";
import { Button } from "../components/main/Button";

interface WorkspacesPageProps {
    goBack: () => void;
}

// Local type definition matching global electron.d.ts types
interface Workspace {
    id: string;
    name: string;
    description?: string;
    programs: string[];
    links: string[];
    usage_count: number;
    created_at: string;
    last_used: string | null;
}

const WorkspacesPage: React.FC<WorkspacesPageProps> = ({ goBack }) => {
    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        loadWorkspaces();
    }, []);

    const loadWorkspaces = async () => {
        try {
            setLoading(true);
            setError(null);

            // Call the Electron API to get all workspaces
            const result = await window.electron.handleWorkspaceRequest({
                action: "list",
            });

            console.log(result);

            if (result?.status === "success" && result?.data?.workspaces) {
                setWorkspaces(result.data.workspaces);
            } else {
                setWorkspaces([]);
                if (result?.status === "error") {
                    setError(result.message || "Failed to load workspaces");
                }
            }
        } catch (err) {
            console.error("Error loading workspaces:", err);
            setError("Failed to load workspaces");
            setWorkspaces([]);
        } finally {
            setLoading(false);
        }
    };

    const launchWorkspace = async (workspaceName: string) => {
        try {
            const result = await window.electron.handleWorkspaceRequest({
                action: "launch",
                name: workspaceName,
            });

            if (result?.status === "success") {
                // Refresh the list to update usage count and last_used
                await loadWorkspaces();
            } else {
                setError(result?.message || "Failed to launch workspace");
            }
        } catch (err) {
            console.error("Error launching workspace:", err);
            setError("Failed to launch workspace");
        }
    };

    const deleteWorkspace = async (workspaceName: string) => {
        if (
            !confirm(
                `Are you sure you want to delete workspace "${workspaceName}"?`
            )
        ) {
            return;
        }

        try {
            const result = await window.electron.handleWorkspaceRequest({
                action: "delete",
                name: workspaceName,
            });

            if (result?.status === "success") {
                // Refresh the list
                await loadWorkspaces();
            } else {
                setError(result?.message || "Failed to delete workspace");
            }
        } catch (err) {
            console.error("Error deleting workspace:", err);
            setError("Failed to delete workspace");
        }
    };

    const formatDateTime = (isoString: string) => {
        try {
            const date = new Date(isoString);
            return date.toLocaleString();
        } catch {
            return isoString;
        }
    };

    if (loading) {
        return (
            <div className="p-8 h-screen bg-backgroundColor overflow-auto backdrop-blur-2xl">
                <div className="my-4 flex items-center justify-between">
                    <div className="flex items-center gap-3 ">
                        <Button onClick={goBack} variant="back" />
                    </div>
                </div>
                <h2 className="text-xl text-accent my-4">Workspaces</h2>
                <p className="text-textGlassy2">Loading workspaces...</p>
            </div>
        );
    }

    return (
        <div className="p-8 h-screen bg-backgroundColor overflow-auto backdrop-blur-2xl">

            {/* Headings */}

            <div className="my-4 flex items-center justify-between">
                <div className="flex items-center gap-3 ">
                    <Button onClick={goBack} variant="back" />
                </div>
                <button
                    onClick={loadWorkspaces}
                    className="px-3 py-2 bg-accent text-white text-xs rounded hover:opacity-80 transition-opacity"
                >
                    Refresh
                </button>
            </div>

            <h2 className="text-xl text-accent my-4">Workspaces</h2>

            {error && (
                <div className="mb-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
                    {error}
                    <button
                        onClick={() => setError(null)}
                        className="ml-2 text-red-500 hover:text-red-700"
                    >
                        ×
                    </button>
                </div>
            )}

            {workspaces.length === 0 ? (
                <div className="text-textGlassy2 text-center py-8">
                    <p>No workspaces found.</p>
                    <p className="text-sm mt-2">
                        Try asking Luna to create a workspace for you!
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {workspaces.map((workspace) => (
                        <div
                            key={workspace.id}
                            className="border border-borderColor rounded-lg p-4 bg-glassy shadow-sm backdrop-blur-md"
                        >
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                <div className="lg:col-span-2">
                                    <h3 className="text-lg text-accent font-semibold mb-2">
                                        {workspace.name}
                                    </h3>
                                    {workspace.description && (
                                        <p className="text-textColor mb-2">
                                            {workspace.description}
                                        </p>
                                    )}

                                    <div className="space-y-2">
                                        {workspace.programs.length > 0 && (
                                            <div>
                                                <strong className="text-textColor mb-2">
                                                    Programs:
                                                </strong>
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {workspace.programs.map(
                                                        (
                                                            program: string,
                                                            index: number
                                                        ) => (
                                                            <span
                                                                key={index}
                                                                className="px-2 py-1 bg-[rgba(120,140,210,0.1)] text-blue-500 text-xs rounded"
                                                            >
                                                                {program}
                                                            </span>
                                                        )
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        {workspace.links.length > 0 && (
                                            <div>
                                                <strong className="text-sm text-textGlassy2">
                                                    Links:
                                                </strong>
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {workspace.links.map(
                                                        (
                                                            link: string,
                                                            index: number
                                                        ) => (
                                                            <span
                                                                key={index}
                                                                className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded"
                                                            >
                                                                {link}
                                                            </span>
                                                        )
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <div className="text-sm text-textGlassy2 space-y-1">
                                        <p>
                                            <strong>Usage:</strong>{" "}
                                            {workspace.usage_count} times
                                        </p>
                                        <p>
                                            <strong>Created:</strong>
                                            <br />
                                            {formatDateTime(
                                                workspace.created_at
                                            )}
                                        </p>
                                        {workspace.last_used && (
                                            <p>
                                                <strong>Last Used:</strong>
                                                <br />
                                                {formatDateTime(
                                                    workspace.last_used
                                                )}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-2">
                                        <button
                                            onClick={() =>
                                                launchWorkspace(workspace.name)
                                            }
                                            className="px-3 py-2 bg-green-500 text-white text-sm rounded hover:bg-green-600 transition-colors"
                                        >
                                            Launch Workspace
                                        </button>
                                        <button
                                            onClick={() =>
                                                deleteWorkspace(workspace.name)
                                            }
                                            className="px-3 py-2 bg-red-500 text-white text-sm rounded hover:bg-red-600 transition-colors"
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <div className="mt-8 text-center">
                <p className="text-sm text-textGlassy2">
                    Total workspaces: {workspaces.length}
                </p>
            </div>
        </div>
    );
};

export default WorkspacesPage;
