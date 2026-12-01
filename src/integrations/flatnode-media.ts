/**
 * Serves and ships the images the build pulls from Flatnode.
 *
 * Every `/api/v1` route needs the bearer token, so a browser can never load an image from the
 * API directly. `src/flatnode/media.ts` pulls each rendition during the build into a cache
 * directory outside the source tree. This integration serves that cache at `/_flatnode/` in
 * dev, copies what the build referenced into `dist/_flatnode/`, and prunes what it did not.
 *
 * A file's mtime is the reference mark: `media.ts` touches a cached file whenever a page uses
 * it, so after a build everything older than the build start is unreferenced.
 */
import type { AstroIntegration } from 'astro';
import { copyFile, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MEDIA_URL_PREFIX = '/_flatnode';
export const MEDIA_CACHE_DIR = join(process.cwd(), 'node_modules', '.flatnode', 'media');

const TYPES: Record<string, string> = {
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
};

export default function flatnodeMedia(): AstroIntegration {
  let buildStarted = 0;

  return {
    name: 'flatnode-media',
    hooks: {
      'astro:config:setup': ({ updateConfig }) => {
        updateConfig({
          vite: {
            plugins: [
              {
                name: 'flatnode-media-dev',
                configureServer(server) {
                  server.middlewares.use(MEDIA_URL_PREFIX, (req, res, next) => {
                    const name = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '');
                    if (!name || name.includes('/') || name.includes('..')) return next();
                    const file = join(MEDIA_CACHE_DIR, name);
                    if (!existsSync(file)) return next();
                    res.setHeader('Content-Type', TYPES[extname(name)] ?? 'application/octet-stream');
                    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
                    createReadStream(file).pipe(res);
                  });
                },
              },
            ],
          },
        });
      },

      'astro:build:start': () => {
        buildStarted = Date.now() - 1000;
      },

      'astro:build:done': async ({ dir, logger }) => {
        if (!existsSync(MEDIA_CACHE_DIR)) return;
        const out = join(fileURLToPath(dir), MEDIA_URL_PREFIX.slice(1));
        await mkdir(out, { recursive: true });
        let shipped = 0;
        let pruned = 0;
        for (const name of await readdir(MEDIA_CACHE_DIR)) {
          const file = join(MEDIA_CACHE_DIR, name);
          const { mtimeMs } = await stat(file);
          if (mtimeMs >= buildStarted) {
            await copyFile(file, join(out, name)); // throws on failure: a missing image fails the build
            shipped++;
          } else {
            await rm(file, { force: true });
            pruned++;
          }
        }
        logger.info(`${shipped} image file(s) in ${MEDIA_URL_PREFIX}/, ${pruned} stale cache file(s) removed`);
      },
    },
  };
}
