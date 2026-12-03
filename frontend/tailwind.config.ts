import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Hệ màu Pastel EdTech (WCAG AA Contrast >= 4.5:1)
        primary: {
          50: "#EEF2FF",
          100: "#E0E7FF",
          200: "#C7D2FE",
          300: "#A5B4FC",
          400: "#818CF8",
          500: "#6366F1",
          600: "#4F46E5",
          700: "#4338CA",
          800: "#3730A3",
          900: "#312E81",
        },
        pastel: {
          bg: "#F8FAFC",
          cream: "#FDFBF7",
          mint: "#D1FAE5",
          mintText: "#065F46",
          peach: "#FEF3C7",
          peachText: "#92400E",
          rose: "#FFE4E6",
          roseText: "#9F1239",
          sky: "#E0F2FE",
          skyText: "#075985",
          purple: "#F3E8FF",
          purpleText: "#6B21A8",
        },
      },
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.125rem",
      },
    },
  },
  plugins: [],
};

export default config;

