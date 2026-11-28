import type { Config } from "tailwindcss";

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { fg: token("fg"), base: token("bg"), raised: token("raised") },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-unbounded)", "var(--font-inter)", "sans-serif"]
      },
      borderRadius: { xl: "1rem", "2xl": "1.5rem", "3xl": "2rem" },
      keyframes: {
        float1: { "0%,100%": { transform: "translate(0,0) scale(1)" }, "50%": { transform: "translate(8%,10%) scale(1.15)" } },
        float2: { "0%,100%": { transform: "translate(0,0) scale(1.1)" }, "50%": { transform: "translate(-10%,6%) scale(.9)" } },
        float3: { "0%,100%": { transform: "translate(0,0)" }, "50%": { transform: "translate(6%,-12%) scale(1.2)" } },
        caret: { "0%,49%": { opacity: "1" }, "50%,100%": { opacity: "0" } },
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
        shimmer: { from: { backgroundPosition: "200% 0" }, to: { backgroundPosition: "-200% 0" } },
        shake: { "0%,100%": { transform: "translateX(0)" }, "20%,60%": { transform: "translateX(-6px)" }, "40%,80%": { transform: "translateX(6px)" } },
        gradient: { "0%,100%": { backgroundPosition: "0% 50%" }, "50%": { backgroundPosition: "100% 50%" } }
      },
      animation: {
        float1: "float1 18s ease-in-out infinite",
        float2: "float2 22s ease-in-out infinite",
        float3: "float3 26s ease-in-out infinite",
        caret: "caret 1s steps(1) infinite",
        marquee: "marquee 40s linear infinite",
        shimmer: "shimmer 2.2s linear infinite",
        shake: "shake .4s ease-in-out",
        gradient: "gradient 6s ease infinite"
      }
    }
  },
  plugins: []
};

export default config;
