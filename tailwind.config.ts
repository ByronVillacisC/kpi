import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        'brand-navy':  '#002B49',
        'brand-cyan':  { DEFAULT: '#00AEEF', hover: '#008EC4' },
        'brand-green': '#00B67A',
        'brand-amber': '#F59E0B',
        'brand-red':   '#E53E3E',
        'surface-bg':  '#F4F6F9',
        'surface-card':'#FFFFFF',
        'surface-border': '#E2E8F0',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

export default config
