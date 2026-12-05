/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Light theme: the slate scale is inverted so the existing dark-surface classes
        // (bg-slate-900 cards, text-slate-200 body text …) render as a light UI.
        slate: {
          50: '#0f172a',
          100: '#1e293b',
          200: '#273449',
          300: '#3f4b5e',
          400: '#5d6b80',
          500: '#8a94a6',
          600: '#c5ccd8',
          700: '#e3e7ee',
          750: '#eceff4',
          800: '#f2f4f7',
          850: '#f8f9fb',
          900: '#ffffff',
          950: '#f4f6f9',
        },
        // Primary brand: deep blue (replaces the old emerald accent everywhere)
        emerald: {
          50: '#eef4ff',
          100: '#dbe7fe',
          200: '#bfd3fe',
          300: '#93b4fd',
          400: '#5b8def',
          500: '#2f6fe4',
          600: '#1f5fd6',
          700: '#1a4fb3',
          800: '#1b438f',
          900: '#1c3a73',
          950: '#142447',
        },
        navy: {
          700: '#24324a',
          800: '#1a2539',
          900: '#121b2b',
          950: '#0c1320',
        },
        brand: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
          950: '#052e16',
        },
        sidebar: {
          DEFAULT: '#0f172a',
          hover: '#1e293b',
          active: '#334155',
          text: '#94a3b8',
          textActive: '#f8fafc',
          border: '#1e293b'
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      animation: {
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.2s ease-in-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'slide-down': 'slideDown 0.3s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideDown: {
          '0%': { transform: 'translateY(-10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        }
      }
    },
  },
  plugins: [],
}
