import React, { useState, useRef, useEffect } from 'react';
import { useDropdownBackground } from '../../hooks/useWallpaperColor';

type ColorPickerProps = {
    value: string;
    onChange: (color: string) => void;
    placeholder?: string;
    label?: string;
    presetColors?: string[];
    showCustomInput?: boolean;
};

const defaultPresetColors = [
    '#8862E3', // Default purple accent
    '#FF6B6B', // Red
    '#4ECDC4', // Teal
    '#45B7D1', // Blue
    '#96CEB4', // Green
    '#FFEAA7', // Yellow
    '#DDA0DD', // Plum
    '#F39C12', // Orange
    '#E74C3C', // Dark Red
    '#9B59B6', // Purple
    '#3498DB', // Light Blue
    '#2ECC71', // Emerald
    '#F1C40F', // Gold
    '#E67E22', // Carrot
    '#1ABC9C', // Turquoise
    '#34495E', // Dark Blue Gray
];

const ColorPicker: React.FC<ColorPickerProps> = ({
    value,
    onChange,
    placeholder = 'Select a color',
    label,
    presetColors = defaultPresetColors,
    showCustomInput = true,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [customColor, setCustomColor] = useState(value || '#8862E3');
    const [customColor2, setCustomColor2] = useState(value || '#ddaaff'); //to implement a second color picker later
    const ref = useRef<HTMLDivElement>(null);
    const { getDropdownBackgroundColor, getDropdownBackgroundClass } = useDropdownBackground();

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (ref.current && !ref.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (value) {
            setCustomColor(value);
        }
    }, [value]);

    const handleColorSelect = (color: string) => {
        onChange(color);
        setCustomColor(color);
        setIsOpen(false);
    };

    const handleCustomColorChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const newColor = event.target.value;
        setCustomColor(newColor);
        onChange(newColor);
    };

    const isValidHex = (color: string) => {
        return /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(color);
    };

    return (
        <div ref={ref} className="relative">
            {label && (
                <label className="block text-sm font-medium text-textColor mb-2">
                    {label}
                </label>
            )}
            
            {/* Color Preview Button */}
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center gap-3 w-[216px] p-2 text-left text-sm bg-backgroundColor border border-borderColor rounded text-textColor hover:bg-backgroundColor2 transition-colors"
            >
                <div 
                    className="w-6 h-6 rounded border border-borderColor"
                    style={{ backgroundColor: value || '#8862E3' }}
                />
                <span className="flex-1">
                    {value || placeholder}
                </span>
                <span className="text-xs">▼</span>
            </button>

            {/* Color Picker Dropdown */}
            {isOpen && (
                <div 
                    className={`absolute top-full left-0 right-0 border border-borderColor rounded mt-1 z-50 p-4 shadow-lg backdrop-blur-md ${getDropdownBackgroundClass(isOpen)}`}
                    style={{
                        backgroundColor: getDropdownBackgroundColor(isOpen) || undefined
                    }}
                >
                    {/* Preset Colors Grid */}
                    <div className="mb-4">
                        <h4 className="text-sm font-medium text-textColor mb-2">Preset Colors</h4>
                        <div className="grid grid-cols-8 gap-1">
                            {presetColors.map((color, index) => (
                                <button
                                    key={index}
                                    onClick={() => handleColorSelect(color)}
                                    className={`aspect-square rounded border-2 transition-all hover:scale-110 ${
                                        value === color 
                                            ? 'border-accent shadow-md' 
                                            : 'border-borderColor hover:border-textColor'
                                    }`}
                                    style={{ backgroundColor: color }}
                                    title={color}
                                />
                            ))}
                        </div>
                    </div>

                    {/* Custom Color Input */}
                    {showCustomInput && (
                        <div className="">
                            <h4 className="text-sm font-medium text-textColor mb-2">Custom Color</h4>
                            <div className="flex items-center gap-1 w-full">
                                <input
                                    type="color"
                                    value={customColor}
                                    onChange={handleCustomColorChange}
                                    className="w-8 h-8 rounded border border-borderColor cursor-pointer"
                                />
                                <input
                                    type="text"
                                    value={customColor}
                                    onChange={(e) => {
                                        const newColor = e.target.value;
                                        setCustomColor(newColor);
                                        if (isValidHex(newColor)) {
                                            onChange(newColor);
                                        }
                                    }}
                                    placeholder="#8862E3"
                                    className="flex-1 px-3 py-1 text-sm w-16 bg-backgroundColor2 border border-borderColor rounded text-textColor focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
                                />
                                <button
                                    onClick={() => handleColorSelect(customColor)}
                                    disabled={!isValidHex(customColor)}
                                    className="p-1 w-12 h-[30px] text-xs text-center bg-accent text-white rounded hover:bg-accent/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                >
                                    Apply
                                </button>
                            </div>
                            {!isValidHex(customColor) && customColor && (
                                <p className="text-xs text-red-500 mt-1">Please enter a valid hex color (e.g., #8862E3)</p>
                            )}
                        </div>
                    )}

                    {/* Quick Actions */}
                    <div className="mt-4 pt-3 border-t border-borderColor">
                        <div className="flex justify-between items-center">
                            <button
                                onClick={() => handleColorSelect('#8862E3')}
                                className="text-xs text-textColor hover:text-accent transition-colors"
                            >
                                Reset to Default
                            </button>
                            <button
                                onClick={() => setIsOpen(false)}
                                className="text-xs text-textColor hover:text-accent transition-colors"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ColorPicker;
