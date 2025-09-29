import React, { useState, useRef } from 'react';

interface BackgroundImageUploaderProps {
    className?: string;
}

const BackgroundImageUploader: React.FC<BackgroundImageUploaderProps> = ({ className = '' }) => {
    const [isUploading, setIsUploading] = useState(false);
    const [error, setError] = useState<string>('');
    const [currentImage, setCurrentImage] = useState<string>(() => {
        // Get saved background from localStorage or use default
        return localStorage.getItem('luna-background-image') || require("../../public/forest.jpg");
    });
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        // Validate file type
        const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
        if (!validTypes.includes(file.type)) {
            setError('Please select a valid image file (JPEG, PNG, or WebP)');
            return;
        }

        // Validate file size (max 10MB)
        const maxSize = 10 * 1024 * 1024; // 10MB
        if (file.size > maxSize) {
            setError('File size must be less than 10MB');
            return;
        }

        setIsUploading(true);
        setError('');

        try {
            const reader = new FileReader();
            reader.onload = (e) => {
                if (e.target?.result) {
                    const dataUrl = e.target.result as string;
                    setCurrentImage(dataUrl);
                    localStorage.setItem('luna-background-image', dataUrl);
                    // Dispatch a custom event to notify other components
                    window.dispatchEvent(new CustomEvent('background-image-changed', { detail: dataUrl }));
                }
            };
            reader.readAsDataURL(file);
        } catch (err) {
            setError('Failed to upload background image');
            console.error('Background image upload error:', err);
        } finally {
            setIsUploading(false);
            // Clear the input so the same file can be selected again
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const handleUploadClick = () => {
        fileInputRef.current?.click();
    };

    const handleResetClick = () => {
        const defaultImage = require("../../public/forest.jpg");
        setCurrentImage(defaultImage);
        localStorage.removeItem('luna-background-image');
        // Dispatch a custom event to notify other components
        window.dispatchEvent(new CustomEvent('background-image-changed', { detail: defaultImage }));
        setError('');
    };

    return (
        <div className={`flex flex-col gap-3 ${className}`}>
            {/* Preview */}
            <div className="w-[216px] h-24 rounded-lg overflow-hidden border border-borderColor">
                <img 
                    src={currentImage} 
                    alt="Background preview" 
                    className="w-full h-full object-cover"
                />
            </div>

            {/* Error message */}
            {error && (
                <div className="text-red-500 text-xs">
                    {error}
                </div>
            )}

            {/* Buttons */}
            <div className="flex gap-2">
                <button
                    onClick={handleUploadClick}
                    disabled={isUploading}
                    className="flex-1 px-3 py-2 text-sm bg-[rgba(255,255,255,0.1)] border border-borderColor text-textColor rounded hover:bg-[rgba(255,255,255,0.2)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {isUploading ? 'Uploading...' : 'Upload Image'}
                </button>
                
                <button
                    onClick={handleResetClick}
                    disabled={isUploading}
                    className="px-3 py-2 text-sm bg-backgroundColor2 text-textColor border border-borderColor rounded hover:bg-borderColor transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    Reset
                </button>
            </div>

            {/* Hidden file input */}
            <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                onChange={handleFileSelect}
                className="hidden"
            />
        </div>
    );
};

export default BackgroundImageUploader;
