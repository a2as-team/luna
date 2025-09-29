import React, { useState, useEffect } from "react";

interface ButtonProps {
    label?: string;
    onClick?: () => void;
    disabled?: boolean;
    loading?: boolean;
    variant?: "buttoooooon" | "back" | "refresh";
}

const Button: React.FC<ButtonProps> = ({label, onClick, disabled, loading, variant}) => {

    return variant === "buttoooooon" ? (
        <div className={"flex flex-col p-4 rounded-[12px] text-white bg-[rgb(252,252,252,0.04)] border border-[rgb(200,200,200,0.1)] backdrop-blur-sm items-start shadow-[rgba(255,255,255,0)] shadow-lg hover:shadow-[rgba(255,255,255,0.05)] transition-all duration-300 ease-in-out cursor-pointer"}
            onClick={onClick}
        >
            {label}
        </div>
    ) : variant === "back" ? (
        <button
            onClick={onClick}
            className="p-2 bg-backgroundColor2 text-textColor border border-borderColor rounded hover:bg-borderColor transition-colors"
        >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
        </button>
    ) : variant === "refresh" ? (
        <button
            onClick={onClick}
            className="p-2 bg-backgroundColor2 text-textColor border border-borderColor rounded hover:bg-borderColor transition-colors"
        >
            <svg 
                width="16" 
                height="16" 
                viewBox="0 0 24 24" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="1.5" 
                strokeLinecap="round" 
                strokeLinejoin="round"
            >
                <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/>
                <path d="M21 3v5h-5"/>
                <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/>
                <path d="M3 21v-5h5"/>
            </svg>
        </button>
    ) : (
        <div className={"flex flex-col p-4 rounded-[12px] text-white bg-[rgb(252,252,252,0.04)] border border-[rgb(200,200,200,0.1)] backdrop-blur-sm items-start shadow-[rgba(255,255,255,0.05)] transition-all duration-300 ease-in-out cursor-pointer"}
            onClick={onClick}
        >
            {label}
        </div>
    )
}

export { Button };