import React from "react";

interface TextWidgetProps {
    editMode: boolean;
    variant: "standard" | "greeting";
    username?: string;
}

const TextWidget: React.FC<TextWidgetProps> = ({ editMode, variant, username }) => {
    const now = new Date();
    const hour = now.getHours();
    
    let timeOfDay: string;
    if (hour >= 4 && hour < 12) {
        timeOfDay = "Morning";
    } else if (hour >= 12 && hour < 18) {
        timeOfDay = "Afternoon";
    } else if (hour >= 18 && hour < 22) {
        timeOfDay = "Evening";
    } else {
        timeOfDay = "Night"; // 22-23 and 0-3
    }

    if (variant === "greeting") {
        return (
            <div className={`flex widget-content h-full w-full items-center justify-center text-[30px] text-[rgba(255,255,255,0.7)] text-center rounded-lg relative ${
                editMode
                    ? 'bg-[rgba(255,255,255,0.05)]'
                    : 'bg-transparent'
            }`}>
                Good Afternoon!
                {/*username ? `${timeOfDay}, ${username}.` : `Good ${timeOfDay}.`*/}
            </div>
        )
    }

}

export { TextWidget };