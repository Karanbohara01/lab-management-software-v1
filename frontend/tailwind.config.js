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
        display: ['"Plus Jakarta Sans"', 'Inter', '"Noto Sans Devanagari"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Inter', '"Noto Sans Devanagari"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        // Refined enterprise SaaS scale (Linear / Stripe-inspired optical density)
        xs: ['0.75rem', { lineHeight: '1.125rem', letterSpacing: '0em' }],
        sm: ['0.84375rem', { lineHeight: '1.35rem', letterSpacing: '-0.006em' }],
        base: ['0.90625rem', { lineHeight: '1.5rem', letterSpacing: '-0.009em' }],
        lg: ['1.03125rem', { lineHeight: '1.55rem', letterSpacing: '-0.014em' }],
        xl: ['1.1875rem', { lineHeight: '1.6rem', letterSpacing: '-0.018em' }],
        '2xl': ['clamp(1.3125rem, 1.15rem + 0.55vw, 1.5rem)', { lineHeight: '1.25', letterSpacing: '-0.022em' }],
        '3xl': ['clamp(1.5625rem, 1.28rem + 0.95vw, 1.9375rem)', { lineHeight: '1.18', letterSpacing: '-0.026em' }],

        // Semantic type shared across the app and public pages. Each token carries its own
        // fluid clamp(), line-height, tracking and weight so mobile screens (360-430px) stay
        // crisp and well-proportioned while desktop scales up to full editorial hierarchy.
        // Never use `text-token/leading` on these.
        'display-1': ['clamp(1.625rem, 0.9rem + 3vw, 3.625rem)', { lineHeight: '1.08', letterSpacing: '-0.032em', fontWeight: '700' }],
        'display-2': ['clamp(1.3125rem, 0.85rem + 1.85vw, 2.5rem)', { lineHeight: '1.14', letterSpacing: '-0.026em', fontWeight: '700' }],
        'display-3': ['clamp(1.1875rem, 0.85rem + 1.35vw, 2.125rem)', { lineHeight: '1.18', letterSpacing: '-0.022em', fontWeight: '700' }],
        'heading-2': ['clamp(1.15rem, 0.98rem + 0.55vw, 1.5rem)', { lineHeight: '1.24', letterSpacing: '-0.022em', fontWeight: '600' }],
        'heading-3': ['clamp(1.03rem, 0.92rem + 0.36vw, 1.25rem)', { lineHeight: '1.3', letterSpacing: '-0.018em', fontWeight: '600' }],
        'heading-4': ['clamp(0.92rem, 0.86rem + 0.2vw, 1.0625rem)', { lineHeight: '1.38', letterSpacing: '-0.012em', fontWeight: '600' }],
        lead: ['clamp(0.90625rem, 0.8rem + 0.35vw, 1.1875rem)', { lineHeight: '1.58', letterSpacing: '-0.01em' }],
        'body-lg': ['clamp(0.875rem, 0.82rem + 0.18vw, 1.03125rem)', { lineHeight: '1.62', letterSpacing: '-0.008em' }],
        body: ['clamp(0.875rem, 0.82rem + 0.14vw, 0.96875rem)', { lineHeight: '1.56', letterSpacing: '-0.008em' }],
        'body-sm': ['clamp(0.8125rem, 0.79rem + 0.08vw, 0.875rem)', { lineHeight: '1.48', letterSpacing: '-0.005em' }],
        caption: ['clamp(0.75rem, 0.73rem + 0.06vw, 0.8125rem)', { lineHeight: '1.42', letterSpacing: '0em' }],
        label: ['clamp(0.6875rem, 0.66rem + 0.06vw, 0.75rem)', { lineHeight: '1.25', letterSpacing: '0.06em', fontWeight: '600' }],
        price: ['clamp(1.25rem, 0.95rem + 0.85vw, 1.8125rem)', { lineHeight: '1.12', letterSpacing: '-0.028em', fontWeight: '700' }],
        button: ['clamp(0.84375rem, 0.81rem + 0.1vw, 0.90625rem)', { lineHeight: '1.25', letterSpacing: '-0.006em', fontWeight: '500' }],
        'button-lg': ['clamp(0.875rem, 0.83rem + 0.14vw, 0.96875rem)', { lineHeight: '1.25', letterSpacing: '-0.006em', fontWeight: '500' }],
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
