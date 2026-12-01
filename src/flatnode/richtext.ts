/**
 * Render a Rich text document to HTML.
 *
 * A Rich text value is `{type: "doc", content: [...]}` over a closed vocabulary of blocks
 * (paragraph, heading, bulletList, orderedList, listItem, blockquote, codeBlock,
 * horizontalRule, hardBreak) and marks (bold, italic, underline, strike, code, link). A value
 * written before documents existed is a plain string; it renders as one paragraph.
 *
 * Links go through the same `href()` rules as link fields: a page link becomes a
 * locale-prefixed path, an unpublished page keeps its text and loses its anchor, and a file
 * link is resolved by the caller (which pulls the file at build time).
 */
import { richtextHref, isExternal, type RichtextLinkAttrs } from './links.ts';
import type { Lang } from './locale.ts';

export interface RichtextNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichtextNode[];
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
}

export type RichtextValue = RichtextNode | string | null | undefined;

export interface RenderOptions {
  lang: Lang;
  /** Resolve a `file` link to a URL. Return null to drop the anchor. */
  fileHref?: (fileUuid: string) => Promise<string | null>;
  /** Shift heading levels, e.g. 1 turns an editor's h2 into an h3 inside a block that has its own h2. */
  headingOffset?: number;
}

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const MARK_TAGS: Record<string, string> = { bold: 'strong', italic: 'em', underline: 'u', strike: 's', code: 'code' };

async function renderText(node: RichtextNode, opts: RenderOptions): Promise<string> {
  let html = escape(node.text ?? '');
  // Marks nest inside out; a link mark wraps the rest so the anchor is outermost.
  const marks = [...(node.marks ?? [])].sort((a, b) => (a.type === 'link' ? 1 : 0) - (b.type === 'link' ? 1 : 0));
  for (const mark of marks) {
    if (mark.type === 'link') {
      const attrs = (mark.attrs ?? {}) as RichtextLinkAttrs;
      const file = attrs.file && opts.fileHref ? await opts.fileHref(attrs.file) : null;
      const url = richtextHref(attrs, opts.lang, file);
      if (url === null) continue; // nothing live to link to: keep the text
      const rel = isExternal(url) ? ' rel="noopener"' : '';
      html = `<a href="${escape(url)}"${rel}>${html}</a>`;
    } else {
      const tag = MARK_TAGS[mark.type];
      if (tag) html = `<${tag}>${html}</${tag}>`;
    }
  }
  return html;
}

async function renderChildren(node: RichtextNode, opts: RenderOptions): Promise<string> {
  const parts = await Promise.all((node.content ?? []).map((child) => renderNode(child, opts)));
  return parts.join('');
}

async function renderNode(node: RichtextNode, opts: RenderOptions): Promise<string> {
  switch (node.type) {
    case 'text':
      return renderText(node, opts);
    case 'paragraph':
      return `<p>${await renderChildren(node, opts)}</p>`;
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 2) + (opts.headingOffset ?? 0)));
      return `<h${level}>${await renderChildren(node, opts)}</h${level}>`;
    }
    case 'bulletList':
      return `<ul>${await renderChildren(node, opts)}</ul>`;
    case 'orderedList':
      return `<ol>${await renderChildren(node, opts)}</ol>`;
    case 'listItem':
      return `<li>${await renderChildren(node, opts)}</li>`;
    case 'blockquote':
      return `<blockquote>${await renderChildren(node, opts)}</blockquote>`;
    case 'codeBlock':
      return `<pre><code>${await renderChildren(node, opts)}</code></pre>`;
    case 'horizontalRule':
      return '<hr>';
    case 'hardBreak':
      return '<br>';
    default:
      // The vocabulary is closed, so this is a newer API than this renderer. Keep the text.
      return renderChildren(node, opts);
  }
}

export async function renderRichtext(value: RichtextValue, opts: RenderOptions): Promise<string> {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim() ? `<p>${escape(value)}</p>` : '';
  return renderChildren(value, opts);
}

/** The text of a document, for descriptions and search. */
export function plainText(value: RichtextValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  const walk = (node: RichtextNode): string[] =>
    node.type === 'text' ? [node.text ?? ''] : (node.content ?? []).flatMap(walk).concat(node.type === 'paragraph' || node.type === 'heading' ? [' '] : []);
  return walk(value).join('').replace(/\s+/g, ' ').trim();
}
