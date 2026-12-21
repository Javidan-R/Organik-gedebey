import type { Config } from 'tailwindcss';

const config = {
  theme: {
    extend: {
      transitionDuration: {
        ui: 'var(--ui-duration)',
      },
    },
  },
} satisfies Partial<Config>;

module.exports = config;
