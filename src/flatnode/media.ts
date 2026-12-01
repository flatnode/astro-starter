/**
 * Pull an image rendition from Flatnode at build time.
 *
 * `GET /file/{uuid}/render` resizes on the server; `variant` carries the editor's crop, which
 * is lost without it. Renditions land in a cache keyed on every parameter, so a change to any
 * of them is a new file and a replaced source file (a new render URL on the API side) never
 * serves stale bytes after the cache is pruned by the next build.
 */
import { createHash } from 'node:crypto';
import { mkdir, utimes, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { flatnode } from './client.ts';
import type { ImageRef } from './nodes.ts';
import { MEDIA_CACHE_DIR, MEDIA_URL_PREFIX } from '../integrations/flatnode-media.ts';

export interface RenderOptions {
  w?: number;
  h?: number;
  fit?: 'contain' | 'cover';
  format?: 'jpg' | 'png' | 'webp';
  q?: number;
}

export interface Rendition {
  /** The URL to put in `src`/`srcset`. */
  src: string;
  width: number;
  height: number;
}

const dimensions = new Map<string, Promise<{ width: number; height: number }>>();

async function exists(file: string): Promise<boolean> {
  return access(file).then(() => true, () => false);
}

async function ensure(name: string, pull: () => Promise<ArrayBuffer>): Promise<string> {
  const file = join(MEDIA_CACHE_DIR, name);
  if (await exists(file)) {
    const now = new Date();
    await utimes(file, now, now); // mark as referenced by this build
    return file;
  }
  await mkdir(MEDIA_CACHE_DIR, { recursive: true });
  await writeFile(file, Buffer.from(await pull()));
  return file;
}

function key(parts: Record<string, string | number | boolean | undefined | null>): string {
  return createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 16);
}

/** One rendition. Reads the real pixel size back from the file, since the API does not report it. */
export async function pullRender(image: ImageRef, opts: RenderOptions): Promise<Rendition> {
  const format = opts.format ?? 'webp';
  const query = { w: opts.w, h: opts.h, fit: opts.fit, format, q: opts.q, variant: image.variant_id ?? undefined };
  const name = `${key({ id: image.id, ...query })}.${format}`;
  const file = await ensure(name, async () => {
    const res = await flatnode().fetchRaw(`/file/${image.id}/render`, query);
    const type = res.headers.get('content-type') ?? '';
    if (!type.startsWith('image/')) throw new Error(`render of ${image.id} answered ${type}, not an image`);
    return res.arrayBuffer();
  });

  let dims = dimensions.get(name);
  if (!dims) {
    dims = sharp(file)
      .metadata()
      .then((m) => ({ width: m.width ?? opts.w ?? 0, height: m.height ?? opts.h ?? 0 }));
    dimensions.set(name, dims);
  }
  const { width, height } = await dims;
  return { src: `${MEDIA_URL_PREFIX}/${name}`, width, height };
}

/** The original bytes of any file, for downloads and rich text file links. */
export async function pullOriginal(fileUuid: string, extension = ''): Promise<string> {
  const name = `${key({ id: fileUuid, original: true })}${extension ? `.${extension}` : ''}`;
  await ensure(name, async () => (await flatnode().fetchRaw(`/file/${fileUuid}/original`)).arrayBuffer());
  return `${MEDIA_URL_PREFIX}/${name}`;
}
