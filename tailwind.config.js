/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // Identidade visual: fundo preto azulado, grafite e azul elétrico.
        night: { DEFAULT: '#05070D', 900: '#05070D', 800: '#0A0F1A', 700: '#111827' },
        graphite: { DEFAULT: '#1A1F2B', 600: '#232A38', 500: '#2E3646', 400: '#3D4657' },
        electric: { DEFAULT: '#2F7BFF', 400: '#5A97FF', 300: '#8AB6FF', glow: '#2F7BFF33' },
        ink: { DEFAULT: '#E6EAF2', muted: '#8A93A6', faint: '#596277' },
        success: '#2ED47A',
        warning: '#FFB547',
        danger: '#FF5A6A',
      },
      borderRadius: {
        xl2: '20px',
        xl3: '28px',
      },
    },
  },
  plugins: [],
};
