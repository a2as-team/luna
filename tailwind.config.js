module.exports = {
    content: [
        "./src/renderer/**/*.{js,jsx,ts,tsx}",
        "./src/**/*.{js,jsx,ts,tsx}",
    ],
    darkMode: 'class', // Enable class-based dark mode
    theme: {
        extend: {
            fontFamily: {
                sans: ['"Plus Jakarta Sans"', "sans-serif"],
            },
            colors: {
                backgroundColor:
                    "rgb(var(--color-backgroundColor) / <alpha-value>)",
                backgroundColor2:
                    "rgb(var(--color-backgroundColor2) / <alpha-value>)",
                borderColor: "rgb(var(--color-borderColor) / 0.2)",
                accent: "rgb(var(--color-accent) / <alpha-value>)",
                textColor: "rgb(var(--color-textColor) / <alpha-value>)",
                glassy: "rgb(var(--color-glassy) / 0.04)",
                textGlassy1: "rgb(var(--color-textGlassy) / 0.7)",
                textGlassy2: "rgb(var(--color-textGlassy) / 0.5)",
            },
        },
    },
    plugins: [require("tailwindcss-animate")],
};
