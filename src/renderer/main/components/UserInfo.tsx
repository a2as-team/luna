import React from "react";
import { PreferencesCard } from "./main/PreferencesCard";

interface User {
    id: number;
    username: string;
    tier: string;
    email?: string;
    is_active: boolean;
    created_at: string;
}

interface UserInfoProps {
    user: User;
    onLogout: () => void;
}

const UserInfo: React.FC<UserInfoProps> = ({ user, onLogout }) => {
    return (
        <div className="flex flex-col gap-2">
            <PreferencesCard
                header="User Account"
                description={`Logged in as ${user.username} (${user.tier} tier)`}
            >
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                        <div
                            className={`w-2 h-2 rounded-full ${user.is_active ? "bg-green-500" : "bg-red-500"}`}
                        ></div>
                        <span className="text-xs text-textColor">
                            {user.is_active ? "Active" : "Inactive"}
                        </span>
                    </div>
                    <button
                        onClick={onLogout}
                        className="px-3 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-600/30 rounded-md text-xs font-medium transition-colors"
                    >
                        Logout
                    </button>
                </div>
            </PreferencesCard>
            
            {user.email && (
                <PreferencesCard
                    header="Email"
                    description={user.email}
                />
            )}
            
            <PreferencesCard
                header="Account Created"
                description={new Date(user.created_at).toLocaleDateString()}
            />
        </div>
    );
};

export default UserInfo;
