/**
 * The shapes a render hands back, narrowed from the generated OpenAPI types, and the few
 * helpers every block needs to read them.
 *
 * Vocabulary (GLOSSARY.md in the Flatnode repo): a *component* is a schema, a *node* is a
 * value against one. `_uuid` names one version of a node and changes on every promote;
 * `_entry` is the stable identity of the node across versions. Store `_entry`.
 */
import type { components } from './openapi.ts';

export type Schemas = components['schemas'];
export type Document = Schemas['Document'];
export type Project = Schemas['Project'];

/** A rendered content node. `V` is the component's value shape. */
export type RenderedNode<V = Record<string, unknown>> = Omit<Schemas['RenderedNode'], '_value'> & {
  _value: V;
};

/** `GET /document/{uuid}`: the root node plus `_document`, or `_document` alone when nothing is live. */
export type DocumentRender<V = Record<string, unknown>> = Schemas['DocumentRender'] & {
  _value?: V;
  _truncated?: true;
};

/**
 * A slot child. An unpublished child, or one whose reveal/conceal window is closed, arrives
 * as `null` in the array rather than being omitted. Filter with `children()`.
 */
export type SlotChild<V = Record<string, unknown>> = RenderedNode<V> | null;

/** The value of an `image` or `file` field. `variant_id` is the editor's crop, when there is one. */
export interface ImageRef {
  id: string;
  variant_id?: string | null;
  title?: string | null;
  caption?: string | null;
}

/**
 * The value of a `link` field. `id` is the target document's uuid, or `null` for an external
 * address. `url` is the path from the project root for a page, the address for an external
 * link. `published` is `false` for a page with nothing live: drop the anchor, keep the text.
 */
export interface LinkRef {
  id: string | null;
  url: string | null;
  title?: string | null;
  text?: string | null;
  published: boolean | null;
}

/** The live children of a slot, in order. */
export function children<V = Record<string, unknown>>(
  slot: ReadonlyArray<SlotChild<V>> | null | undefined,
): RenderedNode<V>[] {
  return (slot ?? []).filter((child): child is RenderedNode<V> => child !== null);
}

/** Narrow a node to a known value shape by its handle. */
export function isHandle<V>(node: RenderedNode<unknown>, handle: string): node is RenderedNode<V> {
  return node._handle === handle;
}

/** `true` when a render carries a live root; `false` for a draft-only or withdrawn document. */
export function hasValue<V>(render: DocumentRender<V>): render is DocumentRender<V> & RenderedNode<V> {
  return typeof render._uuid === 'string' && '_value' in render;
}
