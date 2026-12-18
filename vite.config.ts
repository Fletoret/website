import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import type { Plugin, HmrContext } from 'vite';
import { writeFileSync } from 'node:fs';
import { getRedirects, renderRedirects } from './src/lib/redirects.ts';
import { buildAllEpubs } from './scripts/epub.mjs';
import { buildLojraData } from './scripts/lojra-data.mjs';
// import { imagetools } from 'vite-imagetools';

function ReloadOnContentChangePlugin(): Plugin {
  return {
    name: 'reload-content-change',
    enforce: 'post',
    // HMR
    handleHotUpdate({ file, server }: HmrContext) {
      if (file.endsWith('.md')) {
        console.log(`${file} update ...`);
        server.ws.send({
          type: 'full-reload',
          path: '*',
        });
      }
    },
  };
}

/**
 * Turn the `redirectPaths` fields in autore/index.json into a `_redirects`
 * file, so folders a page has been renamed away from keep answering with a
 * permanent (301) redirect to the canonical one.
 *
 * The file goes in the project root rather than static/: adapter-cloudflare
 * copies a root `_redirects` into the deployed output (and rejects one under
 * static/), appending its own prerendered redirects to it. Written at
 * buildStart so it is in place long before the adapter runs.
 */
function CanonicalRedirectsPlugin(): Plugin {
  return {
    name: 'canonical-redirects',
    apply: 'build',
    buildStart() {
      // Deliberately unguarded: getRedirects() throws on a mapping that would
      // be wrong in production, and failing the build beats shipping it.
      const redirects = getRedirects();
      writeFileSync('_redirects', renderRedirects(redirects));
      console.log(
        `canonical-redirects: ${redirects.length} mapping(s) written to _redirects`,
      );
    },
  };
}

/**
 * Build the EPUBs of books flagged `"epub": true` in autore/index.json into
 * static/epub/, so a book profile's download is always the current text.
 * Dev builds on startup (restart dev to pick up text edits). SvelteKit's build
 * reloads this config for its second bundle, so the EPUBs are written twice;
 * the output is byte-identical and takes well under a second.
 * A failure fails the build rather than shipping a stale or missing file.
 */
let epubBuild: Promise<string[]> | undefined;

function EpubPlugin(): Plugin {
  return {
    name: 'epub',
    async buildStart() {
      epubBuild ??= buildAllEpubs().then((written) => {
        console.log(`epub: ${written.length} book(s) written to static/epub`);
        return written;
      });
      await epubBuild;
    },
  };
}

/**
 * Extract the word list the /lojra game endpoints check answers against into
 * src/lib/server/lojra/generated/, where it is bundled into the server code
 * only. Runs at dev and build start when the full list in data/ is present
 * (it is kept out of git); otherwise the committed copy is used as is.
 */
function LojraDataPlugin(): Plugin {
  return {
    name: 'lojra-data',
    buildStart() {
      const count = buildLojraData();
      if (count !== null) console.log(`lojra-data: ${count} words written for the word games`);
    },
  };
}

/** @type {import('vite').UserConfig} */
const config = {
  plugins: [
    // NOTE: Look into this
    // imagetools({
    //   removeMetadata: true,
    //   defaultDirectives: () => {
    //     return new URLSearchParams({
    //       format: 'avif;webp;',
    //     });
    //   }
    // }),

    ReloadOnContentChangePlugin(),
    CanonicalRedirectsPlugin(),
    EpubPlugin(),
    LojraDataPlugin(),
    sveltekit({
      preprocess: vitePreprocess(),
      adapter: adapter({
        routes: {
          // Site is fully prerendered; the only Cloudflare Functions are the
          // word-game endpoints, which keep answers on the server. Listing them
          // explicitly (rather than exclude: ['<all>'], which expands to 480+
          // rules and exceeds the _routes.json limits) keeps every other
          // request on static assets.
          include: ['/lojra/api/*'],
          exclude: [],
        },
      }),
      inlineStyleThreshold: 3000,
      version: {
        // Open tabs poll /_app/version.json so they notice a deploy *before*
        // navigating into chunks the new deployment retired. Without this
        // (pollInterval defaults to 0) recovery only happens after a failed
        // import, which surfaces as MIME-type errors in the console first.
        // Paired with the beforeNavigate reload in src/routes/+layout.svelte.
        pollInterval: 300_000,
      },
    }),
  ],
  cssTarget: 'inline',
};

export default config;
