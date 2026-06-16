/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'media',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // ── Light ──────────────────────────────────
        // Semantic palette matching Das Auto Spa web (globals.css)
        canvas: '#ffffff',          // --background
        surface: '#f3f3f5',         // --input-background (card, inputs)
        muted: '#ececf0',           // --muted (chips, selected)
        ink: '#030213',             // --foreground / primary text & action
        dim: '#717182',             // --muted-foreground
        edge: '#e5e7eb',            // --border (light dividers)
        // ── Dark equivalents (used as dark:bg-* etc.) ──
        'canvas-dk': '#111111',     // dark bg-white override
        'surface-dk': '#2b2b2b',    // dark bg-gray-100 override
        'muted-dk': '#3a3a3a',      // dark bg-gray-200 override
        'ink-dk': '#e2e2e2',        // dark text-gray-900 override
        'dim-dk': '#b8b8b8',        // dark text-gray-500 override
        'edge-dk': '#3a3a3a',       // dark border override
        // ── Semantic status (same light/dark) ──
        danger: '#d4183d',          // --destructive
        'danger-bg': '#fde8ec',
      },
      fontFamily: {
        sans: ['System', 'ui-sans-serif'],
      },
    },
  },
  plugins: [],
};
