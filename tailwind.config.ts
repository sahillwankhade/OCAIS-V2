import type { Config } from 'tailwindcss';
import designTokens from './packages/shared/src/constants/design-tokens';

const config: Config = {
  content: { relative: true, files: [
    './apps/*/src/**/*.{ts,tsx}',
    './packages/ui/src/**/*.{ts,tsx}',
    './packages/shared/src/**/*.{ts,tsx}'
  ] },
  theme: {
    extend: {
      colors: {
        teal: designTokens.teal,
        slate: designTokens.slate,
        emerald: designTokens.emerald,
        amber: designTokens.amber,
        rose: designTokens.rose,
        blue: designTokens.blue,
        purple: designTokens.purple
      },
      fontFamily: {
        sans: ['var(--font-geist)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'serif']
      },
      spacing: designTokens.spacing,
      borderRadius: designTokens.radius,
      boxShadow: designTokens.shadow,
      transitionDuration: {
        fast: '100ms',
        normal: '150ms',
        slow: '200ms'
      }
    }
  },
  plugins: []
};

export default config;