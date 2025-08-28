import React, { useState, useEffect } from "react";

interface ButtonProps {
    label: string;
    onClick?: () => void;
    disabled?: boolean;
    loading?: boolean;
    variant?: "primary" | "secondary";
}

const Button: React.FC<ButtonProps> = ({label, onClick, disabled, loading, variant}) => {

    return (
        <div className={"flex flex-col p-4 rounded-[12px] text-white bg-[rgb(252,252,252,0.04)] border border-[rgb(200,200,200,0.1)] backdrop-blur-sm items-start shadow-[rgba(255,255,255,0)] shadow-lg hover:shadow-[rgba(255,255,255,0.05)] transition-all duration-300 ease-in-out cursor-pointer"}
            onClick={onClick}
        >
            {label}
        </div>
    )
}

export { Button };