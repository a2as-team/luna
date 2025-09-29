/**
 * Utility function to get the color from the bottom right corner of the current wallpaper
 */

/**
 * Gets the color from the bottom right corner of the current wallpaper
 * @returns Promise<string> - RGBA color string from the bottom right corner
 */
export const getWallpaperBottomRightColor = async (): Promise<string> => {
    try {
        // Get the current background image URL from localStorage or default
        const backgroundImageUrl = localStorage.getItem("luna-background-image") || 
            require("../public/forest.jpg");

        // Create a promise-based image loader
        const loadImage = (src: string): Promise<HTMLImageElement> => {
            return new Promise((resolve, reject) => {
                const img = new Image();
                img.crossOrigin = "anonymous"; // Enable CORS for canvas operations
                img.onload = () => resolve(img);
                img.onerror = reject;
                img.src = src;
            });
        };

        // Load the background image
        const img = await loadImage(backgroundImageUrl);

        // Create a canvas to sample the pixel
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
            throw new Error('Could not get canvas context');
        }

        // Set canvas size to match image
        canvas.width = img.width;
        canvas.height = img.height;

        // Draw the image to canvas
        ctx.drawImage(img, 0, 0);

        // Sample the bottom right corner (with small offset to avoid edge artifacts)
        const x = Math.max(0, img.width - 5);
        const y = Math.max(0, img.height - 5);
        
        // Get pixel data from bottom right corner
        const pixelData = ctx.getImageData(x, y, 1, 1).data;
        
        // Extract RGBA values
        const [r, g, b, a] = pixelData;
        
        // Return as RGBA string with some transparency for UI blending
        return `rgba(${r}, ${g}, ${b}, 0.8)`;

    } catch (error) {
        console.warn('Failed to get wallpaper bottom right color:', error);
        // Return a default dark color if sampling fails
        return 'rgba(0, 0, 0, 0.8)';
    }
};

/**
 * Gets multiple color samples from the bottom edge of the wallpaper for averaging
 * @param sampleCount - Number of samples to take (default: 5)
 * @returns Promise<string> - Averaged RGBA color string
 */
export const getWallpaperBottomEdgeAverageColor = async (sampleCount: number = 5): Promise<string> => {
    try {
        const backgroundImageUrl = localStorage.getItem("luna-background-image") || 
            require("../public/forest.jpg");

        const loadImage = (src: string): Promise<HTMLImageElement> => {
            return new Promise((resolve, reject) => {
                const img = new Image();
                img.crossOrigin = "anonymous";
                img.onload = () => resolve(img);
                img.onerror = reject;
                img.src = src;
            });
        };

        const img = await loadImage(backgroundImageUrl);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
            throw new Error('Could not get canvas context');
        }

        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        // Sample multiple points along the bottom edge
        let totalR = 0, totalG = 0, totalB = 0;
        const y = Math.max(0, img.height - 5);
        
        for (let i = 0; i < sampleCount; i++) {
            const x = Math.floor((img.width / (sampleCount + 1)) * (i + 1));
            const pixelData = ctx.getImageData(x, y, 1, 1).data;
            totalR += pixelData[0];
            totalG += pixelData[1];
            totalB += pixelData[2];
        }

        // Calculate average
        const avgR = Math.round(totalR / sampleCount);
        const avgG = Math.round(totalG / sampleCount);
        const avgB = Math.round(totalB / sampleCount);

        return `rgba(${avgR}, ${avgG}, ${avgB}, 0.8)`;

    } catch (error) {
        console.warn('Failed to get wallpaper bottom edge average color:', error);
        return 'rgba(0, 0, 0, 0.8)';
    }
};