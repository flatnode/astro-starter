/**
 * The value shapes of the starter's components, one interface per handle. They mirror
 * `setup/components.ts`. When you change a schema in the admin, change the interface here and
 * the block that renders it; nothing else knows the shape.
 */
import type { ImageRef, LinkRef, RenderedNode, SlotChild } from '../flatnode/nodes.ts';
import type { RichtextValue } from '../flatnode/richtext.ts';
import type { Lang } from '../flatnode/locale.ts';

/** Every block receives the node it renders and the language of the page. */
export interface BlockProps<V> {
  block: RenderedNode<V>;
  lang: Lang;
}

export interface PageValue {
  title?: string;
  body?: SlotChild[];
}

export interface HeroValue {
  heading: string;
  text?: string;
  image?: ImageRef | null;
  ctaLabel?: string;
  ctaTarget?: LinkRef | null;
}

export interface TextValue {
  heading?: string;
  body: RichtextValue;
}

export interface ImageValue {
  image: ImageRef | null;
  caption?: string;
  credit?: string;
}

export interface CardsValue {
  heading?: string;
  items?: SlotChild<CardValue>[];
}

export interface CardValue {
  title: string;
  text?: string;
  image?: ImageRef | null;
  target?: LinkRef | null;
}

export interface CtaValue {
  heading: string;
  text?: string;
  label: string;
  target: LinkRef | null;
}

export interface PostsValue {
  heading?: string;
  /** The library query, resolved to live entries on every read. */
  posts?: Array<RenderedNode<PostValue> | null>;
}

export interface PostValue {
  title: string;
  slug: string;
  date: string;
  excerpt?: string;
  cover?: ImageRef | null;
  body?: RichtextValue;
}
