import React, { useState, useEffect } from "react";

interface CardProps {
    header: string;
    description: string;
    children?: React.ReactNode;
    onClick: () => void;
    disabled?: boolean;
    loading?: boolean;
    variant?: "primary" | "secondary";
}

const Card: React.FC<CardProps> = ({header, description, children, onClick, disabled, loading, variant}) => {
    return (
        <div className="flex flex-col p-4 w-[12rem] h-[12rem] rounded-[12px] bg-[rgb(252,252,252,0.04)] border border-[rgb(200,200,200,0.1)] backdrop-blur-sm items-start shadow-[rgba(255,255,255,0)] shadow-xl hover:shadow-[rgba(255,255,255,0.05)] transition-all duration-300 ease-in-out cursor-pointer" onClick={onClick}>
            <div className="flex flex-col justify-center items-start gap-1">
                <div className="text-sm text-semibold text-[rgba(230,230,240,0.6)]">
                    {header}
                </div>
                <div className="text-xs text-[rgba(230,230,240,0.3)]">
                    {description}
                </div>
            </div>
            <div className="flex flex-row w-full items-center justify-end">
                {children}
            </div>
        </div>
    )
}



export { Card };