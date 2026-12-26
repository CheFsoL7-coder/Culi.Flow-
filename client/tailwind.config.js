/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: '#13191b', panel: '#1d2528', raise: '#2b3539', line: '#3b474c',
        ink: '#f3f5f4', soft: '#cdd5d5', mute: '#a0adaf',
        tape: '#f2d64b', tapeDark: '#e2c436', good: '#6fd08c', warn: '#f5a94d', bad: '#c9353b', alert: '#ff9a97',
      },
    },
  },
  plugins: [],
};
