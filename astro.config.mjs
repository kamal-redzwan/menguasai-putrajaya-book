import { defineConfig, envField } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import emdash from 'emdash/astro';
import { d1, r2 } from '@emdash-cms/cloudflare';
import { emdashSmtp } from 'emdash-smtp';

export default defineConfig({
  // The public address, used for canonical links, share images and the sitemap. Change it when the domain changes.
  site: 'https://brainwavecommunications.com.my',
  output: 'static',
  // EmDash keeps signed-in admin users in the Astro session. Sessions live in the R2 bucket (own folder) so the
  // Worker needs no KV namespace.
  session: {
    driver: {
      entrypoint: new URL('./src/lib/session-r2-driver.ts', import.meta.url),
      config: { binding: 'MEDIA', base: 'sessions' },
    },
  },
  adapter: cloudflare({
    // Pictures that ship with the code are resized while building. Covers and sample pages from EmDash are resized on
    // request by the IMAGES binding; without the binding EmDash serves the original file.
    imageService: { build: 'compile', runtime: 'cloudflare-binding' },
    platformProxy: {
      enabled: true,
    },
  }),
  integrations: [
    react(),
    emdash({
      // reads made together travel to the database together
      database: d1({ binding: 'DB', session: 'auto', coalesce: true }),
      storage: r2({ binding: 'MEDIA' }),
      // Email provider (invites, password resets). Resend is chosen and its API key is entered in the admin:
      // Extensions → SMTP → Providers. Resend sends over its HTTP API, so it runs on the free Workers plan.
      plugins: [emdashSmtp()],
    }),
  ],
  env: {
    schema: {
      PUBLIC_CHIP_BRAND_ID: envField.string({ context: 'client', access: 'public', optional: true }),
      PUBLIC_GA_MEASUREMENT_ID: envField.string({ context: 'client', access: 'public', default: 'G-9QVDLRWY9C', startsWith: 'G-' }),
    },
  },
  vite: {
    define: {
      // Cloudflare Workers Builds sets WORKERS_CI_BRANCH; placeholder Books stay off the production branch.
      __BUILD_BRANCH__: JSON.stringify(process.env.WORKERS_CI_BRANCH ?? 'local'),
      __BUILD_CHIP_SECRET_KEY__: JSON.stringify(process.env.CHIP_SECRET_KEY ?? ''),
      __BUILD_CHIP_BRAND_ID__: JSON.stringify(
        process.env.CHIP_BRAND_ID ??
          process.env.PUBLIC_CHIP_BRAND_ID ??
          'db3280df-c2eb-48e5-bdcb-b757e269de69'
      ),
      __BUILD_CHIP_PUBLIC_KEY__: JSON.stringify(process.env.CHIP_PUBLIC_KEY ?? ''),
    },
  },
});
