/**
 * Build Rich text documents for the sample content. A Rich text value is a tree of blocks
 * and marks in the ProseMirror shape, never a string of HTML (Flatnode ADR 0026).
 */
type Mark = { type: string; attrs?: Record<string, unknown> };
type Inline = string | { type: 'text'; text: string; marks?: Mark[] };
export type Block = { type: string; attrs?: Record<string, unknown>; content?: unknown[] };

const inline = (parts: Inline[]) => parts.map((p) => (typeof p === 'string' ? { type: 'text', text: p } : p));

export const bold = (text: string): Inline => ({ type: 'text', text, marks: [{ type: 'bold' }] });
export const italic = (text: string): Inline => ({ type: 'text', text, marks: [{ type: 'italic' }] });
export const code = (text: string): Inline => ({ type: 'text', text, marks: [{ type: 'code' }] });
/** A link to a page of the project (`node`), a file (`file`) or an address (`href`). */
export const link = (text: string, target: { node?: string; file?: string; href?: string }): Inline => ({
  type: 'text',
  text,
  marks: [{ type: 'link', attrs: target }],
});

export const p = (...parts: Inline[]): Block => ({ type: 'paragraph', content: inline(parts) });
export const h = (level: 2 | 3, ...parts: Inline[]): Block => ({ type: 'heading', attrs: { level }, content: inline(parts) });
export const ul = (...items: Inline[][]): Block => ({
  type: 'bulletList',
  content: items.map((parts) => ({ type: 'listItem', content: [p(...parts)] })),
});
export const ol = (...items: Inline[][]): Block => ({
  type: 'orderedList',
  content: items.map((parts) => ({ type: 'listItem', content: [p(...parts)] })),
});
export const quote = (...parts: Inline[]): Block => ({ type: 'blockquote', content: [p(...parts)] });
export const codeBlock = (text: string): Block => ({ type: 'codeBlock', content: [{ type: 'text', text }] });
export const hr = (): Block => ({ type: 'horizontalRule' });

export const doc = (...blocks: Block[]) => ({ type: 'doc', content: blocks });
