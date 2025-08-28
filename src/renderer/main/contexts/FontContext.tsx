import React, { createContext, useContext, useEffect, useState } from 'react';

type FontType = 'plus-jakarta' | 'dm-sans' | 'tektur' | 'raleway' | 'roboto-mono';

interface FontContextType {
  font: FontType;
  setFont: (font: FontType) => void;
}

const FontContext = createContext<FontContextType | undefined>(undefined);

export const FontProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [font, setFont] = useState<FontType>('plus-jakarta');

  useEffect(() => {
    // Load saved font from localStorage
    const savedFont = localStorage.getItem('luna-font') as FontType;
    if (savedFont && ['plus-jakarta', 'dm-sans', 'tektur', 'raleway', 'roboto-mono'].includes(savedFont)) {
      setFont(savedFont);
    }
  }, []);

  useEffect(() => {
    // Apply font to document body
    document.body.className = document.body.className.replace(/font-[\w-]+/g, '');
    document.body.classList.add(`font-${font}`);
    
    // Save to localStorage
    localStorage.setItem('luna-font', font);
  }, [font]);

  return (
    <FontContext.Provider value={{ font, setFont }}>
      {children}
    </FontContext.Provider>
  );
};

export const useFont = () => {
  const context = useContext(FontContext);
  if (context === undefined) {
    throw new Error('useFont must be used within a FontProvider');
  }
  return context;
};
