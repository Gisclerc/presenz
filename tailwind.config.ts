import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Presenz Brand Tokens
        obsidian: "#0A0A0A",
        signal: "#1A6EFF",
        clean: "#F5F5F0",
        edge: "#C8C8C8",
        depth: "#0D3B99",
        chamber: "#121827",
        cleared: "#22C55E",
        alert: "#F59E0B",
        flag: "#EF4444",
        // Aliases
        "brand-black": "#0A0A0A",
        "brand-blue": "#1A6EFF",
        "brand-white": "#F5F5F0",
        "brand-platinum": "#C8C8C8",
      },
      fontFamily: {
        sans: ["Inter", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
      backgroundImage: {
        glow: "linear-gradient(135deg, #1A6EFF 0%, #0A0A0A 100%)",
        arc: "linear-gradient(135deg, #1A6EFF 0%, #0D3B99 100%)",
        "glow-radial":
          "radial-gradient(ellipse at 50% 0%, rgba(26,110,255,0.35) 0%, transparent 70%)",
      },
      animation: {
        "pulse-glow": "pulse-glow 4s ease-in-out infinite",
        "fade-up": "fade-up 0.6s ease-out forwards",
        "count-up": "count-up 1.2s ease-out forwards",
      },
      keyframes: {
        "pulse-glow": {
          "0%, 100%": {
            boxShadow: "0 0 20px rgba(26,110,255,0.3)",
          },
          "50%": {
            boxShadow: "0 0 40px rgba(26,110,255,0.6)",
          },
        },
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(24px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "count-up": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
