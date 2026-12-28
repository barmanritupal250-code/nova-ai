/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        nova: {
          bg: '#090b16',
          sidebar: '#0d1020',
          card: '#13172b',
          input: '#171c34',
          purple: '#8b5cf6',
          blue: '#3b82f6',
          cyan: '#06b6d4',
        },
      },
    },
  },
  plugins: [],
};
