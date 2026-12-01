/**
 * One place that turns a reference into an href, for `link` fields and for `link` marks in
 * rich text alike. A page with nothing live gets `null`: render the text, drop the anchor.
 */
import type { LinkRef } from './nodes.ts';
import { localePath, type Lang } from './locale.ts';

/** `attrs` of a rich text `link` mark, as the API resolves it on read. */
export interface RichtextLinkAttrs {
  href?: string | null;
  node?: string | null;
  file?: string | null;
  title?: string | null;
  published?: boolean | null;
}

export function href(link: LinkRef | null | undefined, lang: Lang): string | null {
  if (!link) return null;
  if (link.id === null) return link.url ?? null; // external
  if (!link.published) return null;
  // The root document's path from the root is empty, which the API spells `null`.
  return localePath(lang, link.url ?? '');
}

/**
 * A page link resolves to its locale-prefixed path; an external link passes through; a file
 * link's `href` is the API's own download and is replaced by `fileHref`, which the caller
 * supplies after pulling the file at build time.
 */
export function richtextHref(attrs: RichtextLinkAttrs, lang: Lang, fileHref?: string | null): string | null {
  if (attrs.node) {
    if (!attrs.published) return null;
    return localePath(lang, attrs.href ?? '');
  }
  if (attrs.file) return fileHref ?? null;
  return attrs.href ?? null;
}

export function isExternal(url: string): boolean {
  return /^(https?:)?\/\//.test(url) || url.startsWith('mailto:') || url.startsWith('tel:');
}
