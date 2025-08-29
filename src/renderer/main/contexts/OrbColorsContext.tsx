import React, { createContext, useContext, useEffect, useState } from 'react';

interface OrbColorsContextType {
  // Current editing colors (not yet saved)
  orbPrimaryColor: string;
  orbSecondaryColor: string;
  orbTertiaryColor: string;
  setOrbPrimaryColor: (color: string) => void;
  setOrbSecondaryColor: (color: string) => void;
  setOrbTertiaryColor: (color: string) => void;
  
  // Save functionality
  saveColors: () => void;
  hasUnsavedChanges: boolean;
  
  // Reset functionality
  resetColors: () => void;
  
  // Saved colors (what's actually persisted)
  savedPrimaryColor: string;
  savedSecondaryColor: string;
  savedTertiaryColor: string;
}

const OrbColorsContext = createContext<OrbColorsContextType | undefined>(undefined);

export const OrbColorsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Saved colors (persisted in localStorage)
  const [savedPrimaryColor, setSavedPrimaryColor] = useState(() => 
    localStorage.getItem('luna-orb-primary-color') || "#8862E3"
  );
  const [savedSecondaryColor, setSavedSecondaryColor] = useState(() => 
    localStorage.getItem('luna-orb-secondary-color') || "#ff00ff"
  );
  const [savedTertiaryColor, setSavedTertiaryColor] = useState(() => 
    localStorage.getItem('luna-orb-tertiary-color') || "#00ffff"
  );

  // Current editing colors (not yet saved)
  const [orbPrimaryColor, setOrbPrimaryColor] = useState(savedPrimaryColor);
  const [orbSecondaryColor, setOrbSecondaryColor] = useState(savedSecondaryColor);
  const [orbTertiaryColor, setOrbTertiaryColor] = useState(savedTertiaryColor);

  // Check if there are unsaved changes
  const hasUnsavedChanges = 
    orbPrimaryColor !== savedPrimaryColor ||
    orbSecondaryColor !== savedSecondaryColor ||
    orbTertiaryColor !== savedTertiaryColor;

  // Save function to persist colors to localStorage and update orb
  const saveColors = () => {
    // Update localStorage
    localStorage.setItem('luna-orb-primary-color', orbPrimaryColor);
    localStorage.setItem('luna-orb-secondary-color', orbSecondaryColor);
    localStorage.setItem('luna-orb-tertiary-color', orbTertiaryColor);

    // Update saved colors state
    setSavedPrimaryColor(orbPrimaryColor);
    setSavedSecondaryColor(orbSecondaryColor);
    setSavedTertiaryColor(orbTertiaryColor);

    // Dispatch custom events for the orb window to pick up changes
    window.dispatchEvent(new CustomEvent('luna-orb-colors-changed', { 
      detail: { type: 'primary', color: orbPrimaryColor } 
    }));
    window.dispatchEvent(new CustomEvent('luna-orb-colors-changed', { 
      detail: { type: 'secondary', color: orbSecondaryColor } 
    }));
    window.dispatchEvent(new CustomEvent('luna-orb-colors-changed', { 
      detail: { type: 'tertiary', color: orbTertiaryColor } 
    }));

    console.log('🎨 Colors saved to localStorage:', {
      primary: orbPrimaryColor,
      secondary: orbSecondaryColor,
      tertiary: orbTertiaryColor
    });
  };

  // Reset function to restore default colors
  const resetColors = () => {
    const defaultPrimary = "#8862E3";
    const defaultSecondary = "#ff00ff";
    const defaultTertiary = "#00ffff";

    // Update editing colors
    setOrbPrimaryColor(defaultPrimary);
    setOrbSecondaryColor(defaultSecondary);
    setOrbTertiaryColor(defaultTertiary);

    console.log('🔄 Colors reset to defaults:', {
      primary: defaultPrimary,
      secondary: defaultSecondary,
      tertiary: defaultTertiary
    });
  };

  return (
    <OrbColorsContext.Provider value={{ 
      orbPrimaryColor, 
      orbSecondaryColor, 
      orbTertiaryColor,
      setOrbPrimaryColor,
      setOrbSecondaryColor,
      setOrbTertiaryColor,
      saveColors,
      hasUnsavedChanges,
      resetColors,
      savedPrimaryColor,
      savedSecondaryColor,
      savedTertiaryColor
    }}>
      {children}
    </OrbColorsContext.Provider>
  );
};

export const useOrbColors = () => {
  const context = useContext(OrbColorsContext);
  if (context === undefined) {
    throw new Error('useOrbColors must be used within an OrbColorsProvider');
  }
  return context;
};
