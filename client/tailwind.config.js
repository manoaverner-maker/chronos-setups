// CSS-Variablen als Farben, die auch Deckkraft-Zusaetze wie text-muted/60 oder border-line/60 verstehen.
const farbe = (v) => ({ opacityValue }) => (opacityValue == null ? `var(${v})`
  : `color-mix(in srgb, var(${v}) calc(${opacityValue} * 100%), transparent)`);

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: farbe('--bg'),
        bg2: farbe('--bg-2'),
        surface: farbe('--surface'),
        line: farbe('--line'),
        ink: farbe('--ink'),
        muted: farbe('--muted'),
        accent: farbe('--accent'),
        'accent-2': farbe('--accent-2'),
        car: farbe('--car-accent'),
        good: farbe('--good'),
        warn: farbe('--warn'),
        bad: farbe('--bad'),
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Rajdhani', 'Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        glass: '0 8px 40px rgba(0,0,0,0.45)',
        glow: '0 0 30px -8px var(--car-accent)',
      },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
      },
      animation: { shimmer: 'shimmer 1.6s linear infinite' },
    },
  },
  plugins: [],
};
