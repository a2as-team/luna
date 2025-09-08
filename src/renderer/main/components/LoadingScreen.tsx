import React from "react";

const LoadingScreen: React.FC = () => {
    return (
        <div className="flex items-center justify-center min-h-screen bg-gray-900">
            <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
                <h2 className="text-xl font-semibold text-white mb-2">
                    Luna AI
                </h2>
                <p className="text-gray-400">Initializing authentication...</p>
            </div>
        </div>
    );
};

export default LoadingScreen;
