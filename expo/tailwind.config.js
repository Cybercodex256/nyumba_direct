/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./App.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        emerald: {
          forest: "#0F5132",
          soft: "#E6F4EC",
        },
        amber: {
          warm: "#D97706",
          soft: "#FEF3C7",
        },
        canvas: "#F8FAFC",
        slate: {
          deep: "#0F172A",
          muted: "#475569",
          border: "#E2E8F0",
          outline: "#94A3B8",
        },
        success: {
          DEFAULT: "#15803D",
          soft: "#DCFCE7",
          text: "#14532D",
        },
        danger: {
          DEFAULT: "#B91C1C",
          soft: "#FEF2F2",
          text: "#7F1D1D",
        },
      },
      fontFamily: {
        display: ["PlusJakartaSans_700Bold", "System"],
        "display-semibold": ["PlusJakartaSans_600SemiBold", "System"],
        sans: ["InstrumentSans_400Regular", "System"],
        "sans-medium": ["InstrumentSans_500Medium", "System"],
        mono: ["RedHatMono_600SemiBold", "monospace"],
      },
    },
  },
  plugins: [],
};
