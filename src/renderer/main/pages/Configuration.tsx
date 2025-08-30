import React, { useEffect, useState } from "react";
import { PreferencesCard } from "../components/main/PreferencesCard";
import Switch from "../components/main/Switch";
import { ThemeToggle } from "../components/main/ThemeToggle";
import { SettingsTab } from "../components/main/SettingsTab";
import FontDropdown from "../components/main/FontDropdown";
import ColorPicker from "../components/main/Colorpicker";
import BackgroundImageUploader from "../components/main/BackgroundImageUploader";
import { useFont } from "../contexts/FontContext";
import { useOrbColors } from "../contexts/OrbColorsContext";

interface ConfigurationProps {
    goBack: () => void;
}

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
            header="Username"
            description="What you'd like Luna to call you."
            onClick={() => console.log("General Settings Clicked")}
        />
        <div className="h-2"/>
        <div className="text-sm text-[rgba(76,80,90,0.5)]">About Luna</div>
        <div className="text-sm text-[rgba(85,90,100,1)]">
            Luna is your personal AI assistant developed by shiw x2.
            It is designed to help you with various tasks and provide information.
            Some features of Luna include:<br /><br />
            - Google Suite (Gmail, Calendar, Drive) and Spotify integration<br />
            - Reminders<br />
            - Highly customizable UI<br />
            - Information retrieval<br />
            - And much more!
        </div>
    </div>
);

const AppearanceContent: React.FC = () => {
    const { font, setFont } = useFont();
    const { 
        orbPrimaryColor, 
        orbSecondaryColor, 
        orbTertiaryColor,
        setOrbPrimaryColor,
        setOrbSecondaryColor,
        setOrbTertiaryColor,
        saveColors,
        hasUnsavedChanges,
        resetColors
    } = useOrbColors();
    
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
            <div className="flex flex-col gap-3">
                <ColorPicker
                    value={orbSecondaryColor}
                    onChange={setOrbSecondaryColor}
                    label="Left Color"
                    placeholder="Select left color"
                />
                <ColorPicker
                    value={orbPrimaryColor}
                    onChange={setOrbPrimaryColor}
                    label="Center Color"
                    placeholder="Select center color"
                />
                <ColorPicker
                    value={orbTertiaryColor}
                    onChange={setOrbTertiaryColor}
                    label="Right Color"
                    placeholder="Select right color"
                />
                <div className="text-sm text-[rgba(76,80,90,0.5)]">Preview</div>
                <div className="w-full h-24 rounded-lg flex items-center justify-center">
                    <div
                        className="relative w-20 h-20 rounded-full flex items-center justify-center shadow-xl"
                        style={{
                            background: `radial-gradient(circle, ${orbPrimaryColor}, rgba(255,255,255,0.4))`,
                            boxShadow: `
                                inset 0px 0px 15px rgba(255,255,255,0.3), 
                                inset 20px 0px 30px ${orbSecondaryColor},
                                inset -10px 0px 40px ${orbTertiaryColor},
                                inset 0px 0px 15px rgba(255,255,255,0.3)
                            `
                        }}
                    ></div>
                </div>
                {hasUnsavedChanges && (
                    <div className="text-sm text-orange-500 mb-2">
                        You have unsaved changes
                    </div>
                )}
                <div className="flex gap-2">
                    <button
                        onClick={saveColors}
                        disabled={!hasUnsavedChanges}
                        className="w-full px-3 py-[10px] text-sm bg-accent text-white rounded hover:bg-accent/80 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {hasUnsavedChanges ? 'Save Changes' : 'Saved'}
                    </button>
                    <button
                        onClick={resetColors}
                        className="px-3 py-2 text-sm bg-backgroundColor2 text-textColor border border-borderColor rounded hover:bg-borderColor transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        Reset
                    </button>
                </div>
                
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
                        className="p-1 my-[6px] bg-backgroundColor2 text-textColor border border-borderColor rounded hover:bg-borderColor transition-colors"
                    >
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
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
            <div className="flex flex-col p-8 overflow-auto">
                {renderContent()}
            </div>
        </div>
    );
};

export default Configuration;
