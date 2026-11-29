/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        vyapar: {
          ink: '#0f172a',
          saffron: '#f97316',
          leaf: '#15803d',
          amber: '#b45309',
        },
      },
      boxShadow: {
        mic: '0 18px 40px -12px rgba(249, 115, 22, 0.65)',
      },
    },
  },
  plugins: [],
};
