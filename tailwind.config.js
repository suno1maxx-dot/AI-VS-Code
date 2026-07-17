/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/webview/**/*.{ts,tsx,html}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        surface: {
          950: '#07090f',
          900: '#0b0e17',
          800: '#111527',
          700: '#1a2038',
        },
        neon: {
          cyan: '#22d3ee',
          violet: '#a78bfa',
          lime: '#a3e635',
          amber: '#fbbf24',
          rose: '#fb7185',
        },
      },
      fontFamily: {
        display: ['Inter', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      boxShadow: {
        glass: '0 8px 32px rgba(0, 0, 0, 0.45)',
        glow: '0 0 24px rgba(34, 211, 238, 0.25)',
      },
      backdropBlur: {
        glass: '14px',
      },
    },
  },
  plugins: [],
};
