// Tailwind Play CDN theme. Loaded immediately after cdn.tailwindcss.com.
// When you move to a build step, this becomes tailwind.config.cjs.

tailwind.config = {
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        navy: {
          DEFAULT: '#0F1F4D',
          dark: '#0A1638',
          light: '#1B3170',
        },
        brand: {
          DEFAULT: '#EA580C',
          hover: '#C2410C',
          soft: '#FFF7ED',
        },
        surface: '#F7F9FC',
        ink: '#0F172A',
        muted: '#64748B',
        subtle: '#94A3B8',
        whatsapp: {
          text: '#12A150',
          bg: '#E9F9F0',
        },
        messenger: {
          text: '#1877F2',
          bg: '#E9F2FF',
        }
      },
      boxShadow: {
        widget: '0 24px 60px rgba(15, 31, 77, 0.20)',
        card: '0 4px 24px rgba(15, 31, 77, 0.05)',
        launcher: '0 12px 32px rgba(15, 31, 77, 0.16)',
      },
      borderRadius: {
        card: '18px',
        bubble: '16px',
      }
    }
  }
};
