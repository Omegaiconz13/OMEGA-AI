import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        brand: { DEFAULT: "hsl(var(--brand))", foreground: "hsl(var(--brand-foreground))", hover: "hsl(var(--brand-hover))" },
        signal: { DEFAULT: "hsl(var(--signal))", foreground: "hsl(var(--signal-foreground))", hover: "hsl(var(--signal-hover))" },
        ring: "hsl(var(--ring))",
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
        popover: { DEFAULT: "hsl(var(--popover))", foreground: "hsl(var(--popover-foreground))" },
        success: "hsl(var(--success))",
        danger: "hsl(var(--danger))",
        warning: "hsl(var(--warning))",
        info: "hsl(var(--info))",
        // Marketing surface (/about). A self-contained dark palette so the
        // landing page keeps its own identity in both app themes instead of
        // inheriting the workspace's warm greys.
        landing: {
          bg: "#050906",
          night: "#07100a",
          panel: "#0c150f",
          "panel-2": "#111d15",
          line: "rgb(255 255 255 / 0.08)",
          "line-strong": "rgb(255 255 255 / 0.16)",
          fg: "#eef4ee",
          soft: "#cfdbd1",
          muted: "#9fb0a3",
          faint: "#7f9184",
          leaf: "#7ee068",
          "leaf-hover": "#93ec7e",
          "leaf-text": "#8deb77",
          "leaf-soft": "rgb(126 224 104 / 0.13)",
          // Netflix red: primary actions and active navigation across the app.
          // Green stays brand/market, black stays the canvas.
          signal: "hsl(var(--signal))",
          "signal-hover": "hsl(var(--signal-hover))",
          paper: "#f5f7f3",
          ink: "#08100a",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        // Display serif for the hero greeting only — system stack, no webfont.
        // Deliberately NOT used for answers/tables (numeric content stays sans/mono).
        serif: ["Georgia", "Songti SC", "Noto Serif SC", "serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      borderRadius: { lg: "var(--radius)", md: "calc(var(--radius) - 2px)", sm: "calc(var(--radius) - 4px)" },
      keyframes: {
        // Long, decelerating entrance so sections settle rather than pop.
        "landing-rise": {
          "0%": { opacity: "0", transform: "translateY(22px)" },
          "100%": { opacity: "1", transform: "none" },
        },
        // Slow Ken-Burns drift for the hero figure; disabled under
        // prefers-reduced-motion below.
        "landing-drift": {
          "0%": { transform: "scale(1) translateY(0)" },
          "100%": { transform: "scale(1.055) translateY(-1.6%)" },
        },
      },
      animation: {
        "landing-rise": "landing-rise 700ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "landing-drift": "landing-drift 18s ease-in-out infinite alternate",
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
} satisfies Config;
