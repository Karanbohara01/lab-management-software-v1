/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Semantic tokens are driven by CSS variables (see src/styles/index.css)
        border: 'hsl(var(--border) / <alpha-value>)',
        input: 'hsl(var(--input) / <alpha-value>)',
        ring: 'hsl(var(--ring) / <alpha-value>)',
        background: 'hsl(var(--background) / <alpha-value>)',
        foreground: 'hsl(var(--foreground) / <alpha-value>)',
        surface: {
          DEFAULT: 'hsl(var(--surface) / <alpha-value>)',
          muted: 'hsl(var(--surface-muted) / <alpha-value>)',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary) / <alpha-value>)',
          foreground: 'hsl(var(--primary-foreground) / <alpha-value>)',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted) / <alpha-value>)',
          foreground: 'hsl(var(--muted-foreground) / <alpha-value>)',
          solid: 'hsl(var(--neutral-muted) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'hsl(var(--success) / <alpha-value>)',
          foreground: 'hsl(var(--success-foreground) / <alpha-value>)',
          muted: 'hsl(var(--success-muted) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'hsl(var(--warning) / <alpha-value>)',
          foreground: 'hsl(var(--warning-foreground) / <alpha-value>)',
          muted: 'hsl(var(--warning-muted) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'hsl(var(--danger) / <alpha-value>)',
          foreground: 'hsl(var(--danger-foreground) / <alpha-value>)',
          muted: 'hsl(var(--danger-muted) / <alpha-value>)',
        },
        critical: {
          DEFAULT: 'hsl(var(--critical) / <alpha-value>)',
          foreground: 'hsl(var(--critical-foreground) / <alpha-value>)',
          muted: 'hsl(var(--critical-muted) / <alpha-value>)',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      maxWidth: {
        // Content column of the public marketing pages (navbar, sections, footer all share it, so
        // their left/right edges line up). Wider = smaller side margins on large screens.
        page: '100rem',
      },
      fontFamily: {
        sans: ['Inter', '"Noto Sans Devanagari"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        // The app's dense scale (dashboard, forms) — also what the landing page's product
        // mock-ups use, since they imitate the app.
        xs: ['0.75rem', { lineHeight: '1.125rem' }],
        sm: ['0.8125rem', { lineHeight: '1.3125rem' }],
        base: ['0.875rem', { lineHeight: '1.5rem' }],
        lg: ['1rem', { lineHeight: '1.625rem', letterSpacing: '-0.008em' }],
        xl: ['1.125rem', { lineHeight: '1.625rem', letterSpacing: '-0.012em' }],
        '2xl': ['clamp(1.25rem, 1.12rem + 0.5vw, 1.4375rem)', { lineHeight: '1.3', letterSpacing: '-0.018em' }],
        '3xl': ['clamp(1.5rem, 1.25rem + 0.9vw, 1.875rem)', { lineHeight: '1.2', letterSpacing: '-0.022em' }],

        // Semantic type shared across the app and public pages. Each token carries its own
        // fluid clamp(), line-height, tracking and weight so hierarchy stays crisp from 320px
        // phones through 1920px monitors. Never use `text-token/leading` on these.
        'display-1': ['clamp(2.25rem, 1.45rem + 3.2vw, 4rem)', { lineHeight: '1.05', letterSpacing: '-0.028em', fontWeight: '600' }],
        'display-2': ['clamp(1.75rem, 1.25rem + 1.9vw, 2.75rem)', { lineHeight: '1.1', letterSpacing: '-0.022em', fontWeight: '600' }],
        'display-3': ['clamp(1.5rem, 1.15rem + 1.4vw, 2.25rem)', { lineHeight: '1.15', letterSpacing: '-0.018em', fontWeight: '600' }],
        'heading-2': ['clamp(1.25rem, 1.08rem + 0.65vw, 1.5625rem)', { lineHeight: '1.26', letterSpacing: '-0.018em', fontWeight: '600' }],
        'heading-3': ['clamp(1.0625rem, 0.96rem + 0.4vw, 1.25rem)', { lineHeight: '1.32', letterSpacing: '-0.012em', fontWeight: '600' }],
        'heading-4': ['clamp(0.9375rem, 0.89rem + 0.18vw, 1.0625rem)', { lineHeight: '1.4', letterSpacing: '-0.008em', fontWeight: '600' }],
        lead: ['clamp(1.025rem, 0.96rem + 0.35vw, 1.25rem)', { lineHeight: '1.52' }],
        'body-lg': ['clamp(0.975rem, 0.93rem + 0.2vw, 1.0625rem)', { lineHeight: '1.58' }],
        body: ['clamp(0.9375rem, 0.91rem + 0.12vw, 1rem)', { lineHeight: '1.55' }],
        'body-sm': ['0.875rem', { lineHeight: '1.5' }],
        caption: ['0.8125rem', { lineHeight: '1.45' }],
        label: ['0.71875rem', { lineHeight: '1.25', letterSpacing: '0.055em', fontWeight: '600' }],
        price: ['clamp(1.25rem, 1.02rem + 0.85vw, 1.75rem)', { lineHeight: '1.12', letterSpacing: '-0.022em', fontWeight: '700' }],
        button: ['0.9375rem', { lineHeight: '1.25', letterSpacing: '-0.005em', fontWeight: '500' }],
        'button-lg': ['1rem', { lineHeight: '1.25', letterSpacing: '-0.005em', fontWeight: '500' }],
      },
      boxShadow: {
        card: '0 1px 2px 0 hsl(220 43% 11% / 0.04), 0 1px 4px 0 hsl(220 43% 11% / 0.05)',
        'card-hover': '0 4px 12px -2px hsl(220 43% 11% / 0.07), 0 2px 6px -1px hsl(220 43% 11% / 0.04)',
        popover: '0 10px 28px -4px hsl(220 43% 11% / 0.14), 0 4px 10px -2px hsl(220 43% 11% / 0.08)',
      },
      transitionTimingFunction: {
        // "Expo-out" — a tasteful, slightly-decelerating curve shared by every hand-built motion
        // touch on the marketing page, instead of Tailwind's flatter default `ease-out`.
        premium: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-in-left': { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(0)' } },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        'slide-in-left': 'slide-in-left 200ms ease-out',
      },
    },
  },
  plugins: [],
};
