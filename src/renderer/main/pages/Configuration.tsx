import React, { useEffect, useState } from "react";
import { PreferencesCard } from "../components/main/PreferencesCard";
import Switch from "../components/main/Switch";
import { ThemeToggle } from "../components/main/ThemeToggle";
import { SettingsTab } from "../components/main/SettingsTab";
import FontDropdown from "../components/main/FontDropdown";
import ColorPicker from "../components/main/Colorpicker";
import BackgroundImageUploader from "../components/main/BackgroundImageUploader";
import { useFont } from "../contexts/FontContext";

interface ConfigurationProps {
    goBack: () => void;
}

// Tab content components - moved outside to prevent recreation on each render
const GeneralContent: React.FC<{ enabled: boolean; setEnabled: (value: boolean) => void }> = ({ enabled, setEnabled }) => (
    <div className="flex flex-col gap-2">
        <h2 className="text-xl text-accent mt-10">General</h2>
        <PreferencesCard
            header="General Settings"
            description="Configure general application settings."
            onClick={() => console.log("General Settings Clicked")}
        >
            <Switch checked={enabled} onChange={setEnabled} />
        </PreferencesCard>
        <PreferencesCard
            header="Biyoo Mu"
            description="My cute shiwu."
            onClick={() => console.log("General Settings Clicked")}
        />
        <PreferencesCard
            header="I love shiwu"
            description="I am gonna touch u"
            onClick={() => console.log("General Settings Clicked")}
        />
    </div>
);

const AppearanceContent: React.FC = () => {
    const { font, setFont } = useFont();
    const [orbColor, setOrbColor] = useState("#8862E3");
    const [orbColor2, setOrbColor2] = useState("#ddaaff");
    
    return (
        <div className="flex flex-col gap-2">
            <h2 className="text-xl text-accent mt-10">Appearance</h2>
            {/* main ui subheading */}
            <div className="text-sm text-[rgba(76,80,90,0.5)]">Main Interface</div>
            <PreferencesCard
                header="Theme"
                description="Toggle Luna's theme."
            >
                <ThemeToggle />
                {/* TO BE IMPLEMENTED IN THE FUTURE (AFTER SPECIFIC COLOR CHOICES ARE DONE)
                <div className="flex gap-2">
                    <div className="flex flex-col p-1 w-16 h-16 rounded-lg bg-[rgba(255,255,255,0.1)] text-textColor gap-1">
                        <div className="text-xs">
                            Light
                        </div>
                        <div className="rounded-lg bg-gradient-to-br from-[#cfc4ed] to-[#efe6fa] h-full" />
                    </div>
                    <div className="flex flex-col p-1 w-16 h-16 rounded-lg bg-[rgba(255,255,255,0.1)] text-textColor gap-1">
                        <div className="text-xs">
                            Dark
                        </div>
                        <div className="rounded-lg bg-gradient-to-br from-[#1b1823] to-[#2b104f] h-full" />
                    </div>
                </div>
                */}
            </PreferencesCard>
            <PreferencesCard
                header="Background Image"
                description="Change Luna's main background image."
            >
                <BackgroundImageUploader />
            </PreferencesCard>
            <PreferencesCard
                header="Font"
                description="Change Luna's font."
            >
                <FontDropdown
                    options={[
                        { label: "Plus Jakarta Sans (Default)", value: "plus-jakarta" },
                        { label: "DM Sans", value: "dm-sans" },
                        { label: "Tektur", value: "tektur" },
                        { label: "Raleway", value: "raleway" },
                        { label: "Roboto Mono", value: "roboto-mono" },
                    ]}
                    value={font}
                    onChange={(value: string) => setFont(value as any)}
                />
            </PreferencesCard>
            <div className="h-2"/>
            <div className="text-sm text-[rgba(76,80,90,0.5)]">Orb Interface</div>
            <PreferencesCard
                header="Orb Colors"
                description="Change Luna's orb colors."
            >
            {/* colorpickers 
            
            <ColorPicker
                value={orbColor}
                onChange={(color) => {
                    setOrbColor(color);
                    console.log("Orb color changed to:", color);
                }}
                label="Primary Orb Color"
                placeholder="Select orb color"
            />
            <ColorPicker
                value={orbColor2}
                onChange={(color) => {
                    setOrbColor2(color);
                    console.log("Orb color changed to:", color);
                }}
                label="Secondary Orb Color"
                placeholder="Select orb color"
            />
            
            */}
            <div className="flex flex-col w-[188px] gap-3">
                <div
                    className="relative w-28 h-28 rounded-full flex items-center justify-center shadow-xl mx-auto"
                    style={{
                        background: `radial-gradient(circle, #ef4444, rgba(255,255,255,0.4))`,
                        boxShadow: `
                            inset 0px 0px 15px rgba(255,255,255,0.3), 
                            inset 20px 0px 30px #d946ef,
                            inset -10px 0px 40px #06b6d4
                        `
                    }}
                ></div>
            </div>
            </PreferencesCard>
        </div>
    );
};

const VoiceContent: React.FC = () => (
    <div className="flex flex-col gap-2">
        <h2 className="text-xl text-accent mt-10">Voice</h2>
        {/* TODO: Add voice settings */}
        <p className="text-textColor">Voice settings coming soon...</p>
    </div>
);

const Configuration: React.FC<ConfigurationProps> = ({ goBack }) => {
    const [enabled, setEnabled] = useState(false);
    const [windowType, setWindowType] = useState("general");

    // Render content based on active tab
    const renderContent = () => {
        switch (windowType) {
            case "general":
                return <GeneralContent enabled={enabled} setEnabled={setEnabled} />;
            case "appearance":
                return <AppearanceContent />;
            case "voice":
                return <VoiceContent />;
            default:
                return <GeneralContent enabled={enabled} setEnabled={setEnabled} />;
        }
    };
    
    return (
        <div className="grid grid-cols-[1fr_3fr] h-screen w-full bg-backgroundColor font-fontUrl">
            <div className="flex flex-col bg-backgroundColor2 h-full w-full border border-borderColor">
                {/* Sidebar */}
                <div className="pt-8 pb-2 px-8">
                    <button
                        onClick={goBack}
                        className="px-4 py-2 bg-backgroundColor2 text-textColor border border-borderColor rounded hover:bg-borderColor transition-colors"
                    >
                        Back
                    </button>
                    <h2 className="text-xl text-accent">Configuration</h2>
                </div>
                {/* menu tabs */}
                <div className="pr-4">
                    <SettingsTab label="General" onClick={() => setWindowType("general")} isActive={windowType === "general"} />
                    <SettingsTab label="Appearance" onClick={() => setWindowType("appearance")} isActive={windowType === "appearance"} />
                    <SettingsTab label="Voice" onClick={() => setWindowType("voice")} isActive={windowType === "voice"} />
                </div>
            </div>

            {/* window content */}
            <div className="flex flex-col p-8">
                {renderContent()}
            </div>
        </div>
    );
};

export default Configuration;
