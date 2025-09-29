import React from "react";
import { useTheme } from "../../contexts/ThemeContext";

const LoadingScreen: React.FC = () => {
    const { theme } = useTheme();
    
    // Use dark theme background for glass mode, otherwise use normal backgroundColor
    const backgroundClass = theme === 'glass' ? 'bg-[#0D1117]' : 'bg-backgroundColor';
    
    return (
        <div className={`flex items-center justify-center min-h-screen ${backgroundClass}`}>
            <div className="p-40 aspect-square border-2 border-borderColor rounded-full">
                <div className="pt-6 text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#8862e3] shadow-md shadow-purple-500 mx-auto mb-4"></div>
                    <h2 className="text-xl font-semibold text-textColor mb-2">
                        Luna AI
                    </h2>
                    <p className="text-gray-400">Initializing, please wait...</p>
                </div>
            </div>
        </div>
    );
};

export default LoadingScreen;
