/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './App.js',
    './App.jsx',
    './index.js',
    './src/**/*.{js,jsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        nova: {
          green: '#22C55E',
          'green-dark': '#16A34A',
          'green-pressed': '#15803D',
          red: '#EF4444',
          orange: '#F97316',
          blue: '#3B82F6',
        },
        light: {
          bg: '#FFFFFF',
          surface: '#F5F6F8',
          surface2: '#ECEEF2',
          text: '#0B0D10',
          'text-2': '#6B7280',
          'text-3': '#9CA3AF',
          bubble: '#F0F2F5',
        },
        dark: {
          bg: '#0B0D10',
          surface: '#16191E',
          surface2: '#1C2029',
          text: '#F9FAFB',
          'text-2': '#9CA3AF',
          'text-3': '#6B7280',
          bubble: '#1E2330',
        },
      },
      fontFamily: {
        sans: ['Inter', 'System'],
      },
      borderRadius: {
        bubble: '18px',
        cta: '16px',
      },
    },
  },
  plugins: [],
};
