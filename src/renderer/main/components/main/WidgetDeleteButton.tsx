import React, { useState, useEffect } from "react";

interface WidgetDeleteButtonProps {
    onClick: () => void;
}

const WidgetDeleteButton: React.FC<WidgetDeleteButtonProps> = ({ onClick }) => {

    return (
        <button
              className="absolute -top-1 -left-1 w-6 h-6 bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.2)] backdrop-blur-sm text-white rounded-full flex items-center justify-center text-sm font-bold transition-colors z-20"
              style={{ fontSize: '12px' }}
              onMouseDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
              }}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                onClick();
              }}
            >
              ✕
        </button>
    )
}

export { WidgetDeleteButton };