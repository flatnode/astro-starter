/**
 * Handle to block. This map is the renderer's one decision: a node's `_handle` picks the
 * Astro component that draws it. Never dispatch on a component's title or uuid.
 *
 * To add a block: create the component in the admin with a handle, describe its value in
 * `types.ts`, write `YourBlock.astro`, and add one line here.
 */
import Page from './Page.astro';
import Hero from './Hero.astro';
import Text from './Text.astro';
import Image from './Image.astro';
import Cards from './Cards.astro';
import Card from './Card.astro';
import Cta from './Cta.astro';
import Posts from './Posts.astro';

export const blocks = {
  page: Page,
  hero: Hero,
  text: Text,
  image: Image,
  cards: Cards,
  card: Card,
  cta: Cta,
  posts: Posts,
};

export type Handle = keyof typeof blocks;
