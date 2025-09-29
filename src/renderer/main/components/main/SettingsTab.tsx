import React, { useState, useEffect } from "react";

interface SettingsTabProps {
    label: string;
    onClick?: () => void;
    variant?: "primary" | "secondary";
    isActive?: boolean;
}

const SettingsTab: React.FC<SettingsTabProps> = ({label, onClick, isActive = false}) => {

    return (
        <div className={`flex flex-col pl-8 py-1 rounded-r-full text-sm text-textColor items-setart transition-all duration-300 cursor-pointer ${
            isActive 
                ? 'bg-[rgba(255,255,255,0.1)] text-accent' 
                : 'bg-transparent hover:bg-[rgba(150,150,150,0.04)]'
        }`}
            onClick={onClick}
        >
            {label}
        </div>
    )
}

export { SettingsTab };