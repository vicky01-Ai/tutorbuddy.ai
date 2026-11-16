import type { Config } from 'tailwindcss'

const config: Config = {
  darkMode: ['class', '[data-theme="dark"]'],
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'sans-serif'],
      },
      borderRadius: {
        sm: '8px',
        DEFAULT: '12px',
        md: '12px',
        lg: '16px',
        xl: '20px',
      },
      colors: {
        primary: {
          DEFAULT: '#2366F2',
          dark: '#6B9BFF',
          hover: '#1D55D8',
          deep: '#2564CE',
          soft: '#D8E3F9',
          'soft-dark': '#1C2745',
          50: '#E2EFFF',
        },
        gradient: {
          from: '#E7F1FD',
          to: '#D6E8FF',
        },
        'bg-page': {
          DEFAULT: '#EDECF1',
          dark: '#0F1320',
        },
        'bg-sidebar': {
          DEFAULT: '#F5F6F1',
          dark: '#131828',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          dark: '#181D2E',
        },
        'streak-bg': '#FFECC4',
        'xp-bg': '#E8EEFA',
        success: {
          DEFAULT: '#2E9E57',
          bg: '#E7F5E8',
        },
        danger: {
          DEFAULT: '#D64545',
          bg: '#FDE8E5',
        },
        text: {
          DEFAULT: '#08101B',
          dark: '#EEF1F8',
          muted: '#515A6B',
          'muted-dark': '#97A0B5',
        },
        border: {
          DEFAULT: '#DEE1E8',
          dark: '#2A3148',
        },
      },
    },
  },
  plugins: [],
}

export default config
