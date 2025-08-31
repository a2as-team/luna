import React, { useState, useEffect } from "react";

interface CardProps {
    header: string;
    description?: string;
    children?: React.ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    loading?: boolean;
    variant?: "primary" | "secondary";
}

const PreferencesCard: React.FC<CardProps> = ({header, description, children, onClick, disabled, loading, variant}) => {
    return (
        <div className="flex flex-row bg-backgroundColor2 border border-borderColor p-3 rounded-[12px] backdrop-blur-lg">   
                <div className="flex flex-col w-full justify-start items-start gap-1">
                    <div className="text-sm text-semibold text-accent">
                        {header}
                    </div>
                    <div className="text-xs text-textColor">
                        {description}
                    </div>
                </div>
                <div className="flex flex-row w-full items-center justify-end">
                    {children}
                </div>
            </div>
    )
}

export { PreferencesCard };