const defaultTheme = require('tailwindcss/defaultTheme');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html",
  ],
  darkMode: 'class',
  theme: {
    screens: {
      'xs': '475px',
      ...defaultTheme.screens,
    },
    extend: {
      colors: {
        primary: {
          50: '#ecfdf5',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
          900: '#064e3b',
        },
        secondary: {
          50: '#f0fdfa',
          500: '#14b8a6',
          600: '#0d9488',
        }
      },
      fontFamily: {
        arabic: ['Amiri', 'serif'],
        scheherazade: ['Scheherazade New', 'serif'],
        'noto-naskh': ['Noto Naskh Arabic', 'serif'],
        cairo: ['Cairo', 'sans-serif'],
        lateef: ['Lateef', 'serif'],
        hindi: ['Noto Sans Devanagari', 'Noto Sans', 'sans-serif'],
        outfit: ['Outfit', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

