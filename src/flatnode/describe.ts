/**
 * A page's description and social image, derived from its blocks. The starter's `page`
 * component has no SEO fields of its own (it is the one every project is born with, and
 * owners change it), so the first text on the page stands in. Add fields to `page` in the
 * admin and read them here instead.
 */
import type { RenderedNode, ImageRef } from './nodes.ts';
import { children } from './nodes.ts';
import { plainText, type RichtextValue } from './richtext.ts';
import { pullRender } from './media.ts';

const SLOTS = ['body'];

function firstBlocks(root: RenderedNode): RenderedNode[] {
  return SLOTS.flatMap((slot) => children(root._value[slot] as RenderedNode[] | undefined));
}

export function describe(root: RenderedNode | null | undefined, max = 160): string | undefined {
  if (!root) return undefined;
  for (const block of firstBlocks(root)) {
    const v = block._value;
    const text = (typeof v.text === 'string' && v.text) || (v.body !== undefined ? plainText(v.body as RichtextValue) : '');
    if (text) return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
  }
  return undefined;
}

export async function socialImage(root: RenderedNode | null | undefined): Promise<string | undefined> {
  if (!root) return undefined;
  for (const block of firstBlocks(root)) {
    const image = block._value.image as ImageRef | null | undefined;
    if (image?.id) return (await pullRender(image, { w: 1200, h: 630, fit: 'cover', format: 'jpg' })).src;
  }
  return undefined;
}
