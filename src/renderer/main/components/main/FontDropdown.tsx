import React, { useState, useRef, useEffect } from 'react';
import { useDropdownBackground } from '../../hooks/useWallpaperColor';

type FontDropdownOption = {
    label: string;
    value: string;
};

type FontDropdownProps = {
    options: FontDropdownOption[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
};

const FontDropdown: React.FC<FontDropdownProps> = ({
    options,
    value,
    onChange,
    placeholder = 'Select...',
}) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const { getDropdownBackgroundColor, getDropdownBackgroundClass } = useDropdownBackground();

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (ref.current && !ref.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const selected = options.find(opt => opt.value === value);

    // Map font values to CSS classes
    const getFontClass = (fontValue: string) => {
        switch (fontValue) {
            case 'plus-jakarta': return 'font-plus-jakarta';
            case 'dm-sans': return 'font-dm-sans';
            case 'tektur': return 'font-tektur';
            case 'raleway': return 'font-raleway';
            case 'roboto-mono': return 'font-roboto-mono';
            default: return '';
        }
    };

    return (
        <div ref={ref} className="relative w-[216px]">
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                className={`w-full p-2 text-left text-sm border border-borderColor rounded text-textColor hover:bg-backgroundColor2 transition-colors ${
                    selected ? getFontClass(selected.value) : ''
                }`}
            >
                {selected ? selected.label : placeholder}
                <span className="pt-1 float-right text-xs">▼</span>
            </button>
            {open && (
                <ul 
                    className={`absolute top-full text-sm left-0 right-0 backdrop-blur-md border border-borderColor rounded mt-1 z-50 max-h-60 overflow-y-auto ${getDropdownBackgroundClass(open)}`}
                    style={{
                        backgroundColor: getDropdownBackgroundColor(open) || undefined
                    }}
                >
                    {options.map(opt => (
                        <li
                            key={opt.value}
                            onClick={() => {
                                onChange(opt.value);
                                setOpen(false);
                            }}
                            className={`p-2 cursor-pointer text-textColor hover:bg-backgroundColor2 transition-colors ${
                                opt.value === value ? 'bg-backgroundColor2' : ''
                            } ${getFontClass(opt.value)}`}
                        >
                            {opt.label}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export default FontDropdown;
