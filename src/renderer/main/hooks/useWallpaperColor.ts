import { useState, useEffect } from 'react';
import { getWallpaperBottomRightColor } from '../utils/wallpaperColor';
import { useTheme } from '../contexts/ThemeContext';

/**
 * Hook that manages wallpaper color sampling with efficient caching
 * Only samples once and updates when background changes
 */
export const useWallpaperColor = () => {
    const [wallpaperColor, setWallpaperColor] = useState<string>('rgba(0, 0, 0, 0.8)');
    const [isLoading, setIsLoading] = useState(false);

    const sampleWallpaperColor = async () => {
        if (isLoading) return; // Prevent multiple simultaneous calls
        
        setIsLoading(true);
        try {
            const color = await getWallpaperBottomRightColor();
            setWallpaperColor(color);
        } catch (error) {
            console.warn('Failed to sample wallpaper color:', error);
            setWallpaperColor('rgba(0, 0, 0, 0.8)');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        // Sample color on mount
        sampleWallpaperColor();

        // Listen for background image changes
        const handleBackgroundChange = () => {
            // Add small delay to ensure image is loaded
            setTimeout(sampleWallpaperColor, 100);
        };

        window.addEventListener('background-image-changed', handleBackgroundChange);

        return () => {
            window.removeEventListener('background-image-changed', handleBackgroundChange);
        };
    }, []);

    return wallpaperColor;
};

/**
 * Hook that provides the appropriate dropdown background color based on theme
 */
export const useDropdownBackground = () => {
    const { theme } = useTheme();
    const wallpaperColor = useWallpaperColor();

    const getDropdownBackgroundColor = (isOpen: boolean): string => {
        if (!isOpen) return 'transparent';

        switch (theme) {
            case 'glass':
                return wallpaperColor;
            case 'light':
            case 'dark':
            default:
                return ''; // Will use backgroundColor2 class
        }
    };

    const getDropdownBackgroundClass = (isOpen: boolean): string => {
        if (!isOpen) return '';

        switch (theme) {
            case 'glass':
                return ''; // Will use inline style
            case 'light':
            case 'dark':
            default:
                return 'bg-backgroundColor2';
        }
    };

    return {
        getDropdownBackgroundColor,
        getDropdownBackgroundClass,
        wallpaperColor,
        theme
    };
};