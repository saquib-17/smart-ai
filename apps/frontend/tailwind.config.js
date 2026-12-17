/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Core application surfaces and backgrounds (Warm Ivory / Off-White theme)
        background: '#F8F7F4',
        surface: {
          DEFAULT: '#FFFFFF',
          subtle: '#F4F2EE',
          muted: '#ECEAE4',
          highlight: '#FAF9F6',
        },
        // Primary brand & accent hierarchy
        primary: {
          DEFAULT: '#5145D9',
          hover: '#4336CA',
          active: '#3729B5',
          subtle: '#EEEBFF',
          muted: '#DED8FD',
        },
        // High contrast typography
        text: {
          primary: '#191B2A',
          secondary: '#777B8C',
          muted: '#9DA0B0',
          inverted: '#FFFFFF',
        },
        // Borders & dividers
        border: {
          DEFAULT: '#E9E7E2',
          subtle: '#F0EEEA',
          strong: '#D5D1C7',
          focus: '#5145D9',
        },
        // Semantic feedback colors
        semantic: {
          success: {
            DEFAULT: '#159B72',
            subtle: '#E7F7F1',
            border: '#BFE7D9',
            text: '#0D684D',
          },
          warning: {
            DEFAULT: '#E9A23B',
            subtle: '#FDF6EB',
            border: '#F7DFB8',
            text: '#A06612',
          },
          danger: {
            DEFAULT: '#DC5265',
            subtle: '#FDEFF1',
            border: '#F8C7CE',
            text: '#9E2435',
          },
          info: {
            DEFAULT: '#3985CF',
            subtle: '#EBF4FC',
            border: '#BEDBF6',
            text: '#1C5B99',
          },
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      boxShadow: {
        'subtle': '0 1px 2px 0 rgba(25, 27, 42, 0.04)',
        'card': '0 1px 3px 0 rgba(25, 27, 42, 0.05), 0 1px 2px -1px rgba(25, 27, 42, 0.04)',
        'elevated': '0 4px 12px 0 rgba(25, 27, 42, 0.06), 0 2px 4px -2px rgba(25, 27, 42, 0.04)',
        'dropdown': '0 10px 25px -4px rgba(25, 27, 42, 0.1), 0 4px 6px -2px rgba(25, 27, 42, 0.04)',
        'modal': '0 20px 40px -8px rgba(25, 27, 42, 0.16), 0 8px 16px -4px rgba(25, 27, 42, 0.08)',
      },
      borderRadius: {
        'sm': '4px',
        DEFAULT: '6px',
        'md': '8px',
        'lg': '10px',
        'xl': '12px',
        '2xl': '16px',
      },
      screens: {
        'xs': '480px',
        'sm': '640px',
        'md': '768px',
        'lg': '1024px',
        'xl': '1280px',
        '2xl': '1440px',
      },
    },
  },
  plugins: [],
}
