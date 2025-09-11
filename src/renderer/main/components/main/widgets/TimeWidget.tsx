import React, { useEffect, useState } from "react";

interface TimeWidgetProps {
    editMode: boolean;
}

const TimeWidget: React.FC<TimeWidgetProps> = ({ editMode }) => {
    const [currentTime, setCurrentTime] = useState<Date>(new Date());

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentTime(new Date());
        }, 1000);
        return () => clearInterval(timer);
    }, []);

    return (
        <div className={`flex widget-content h-full w-full items-center justify-center text-[50px] text-white text-center rounded-lg relative ${
            editMode 
                ? 'bg-[rgba(255,255,255,0.05)]' 
                : 'bg-transparent'
            }`}>
                12:30 PM
                {/*currentTime.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })*/}

        </div>
    )
}

export { TimeWidget };
