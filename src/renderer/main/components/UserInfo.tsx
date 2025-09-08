import React from "react";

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
        <div className="bg-gray-800 rounded-lg p-4 mb-4">
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-lg font-semibold text-white">
                        {user.username}
                    </h3>
                    <p className="text-sm text-gray-400">{user.tier} tier</p>
                    {user.email && (
                        <p className="text-sm text-gray-400">{user.email}</p>
                    )}
                </div>
                <div className="flex items-center space-x-2">
                    <div
                        className={`w-2 h-2 rounded-full ${user.is_active ? "bg-green-500" : "bg-red-500"}`}
                    ></div>
                    <span className="text-sm text-gray-400">
                        {user.is_active ? "Active" : "Inactive"}
                    </span>
                </div>
            </div>
            <div className="mt-4 flex justify-end">
                <button
                    onClick={onLogout}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md text-sm font-medium transition-colors"
                >
                    Logout
                </button>
            </div>
        </div>
    );
};

export default UserInfo;
