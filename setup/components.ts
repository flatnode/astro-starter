/**
 * The components `npm run flatnode:setup` creates. Each is plain JSON Schema over Flatnode's
 * closed vocabulary (docs: Components, Slots & References). The handle is what the renderer
 * switches on - `src/blocks/index.ts` maps each one to an Astro component.
 *
 * `page` is not here. Every project is born with it (`title` + a `body` slot), and the owner
 * may already have changed it, so the setup leaves it alone.
 */

const REF = 'http://access.flatnode.net/';

const text = { type: 'string' } as const;
const longText = { type: 'string', format: 'text' } as const;
const richText = { type: 'string', format: 'richtext' } as const;
const image = (aspectRatio?: string) =>
  aspectRatio
    ? ({ type: 'object', format: 'image', backend: { aspectRatio } } as const)
    : ({ type: 'object', format: 'image' } as const);
const link = { type: 'object', format: 'link' } as const;
const slot = (name: string) => ({ $ref: `${REF}slot/${name}#` }) as const;
const libraryQuery = (slug: string) => ({ $ref: `${REF}library/${slug}#` }) as const;

export interface StarterComponent {
  handle: string;
  title: string;
  description: string;
  schema: Record<string, unknown>;
}

export const POSTS_LIBRARY = { title: 'Posts', slug: 'posts', component: 'post', filterable: ['title', 'slug', 'date'], label: 'title' };

export const components: StarterComponent[] = [
  {
    handle: 'hero',
    title: 'Hero',
    description: 'A full-width opener: heading, one line of text, a wide image and a call to action.',
    schema: {
      type: 'object',
      properties: {
        heading: { ...text, title: 'Heading' },
        text: { ...text, title: 'Text' },
        image: { ...image('16:9'), title: 'Image' },
        ctaLabel: { ...text, title: 'Button label' },
        ctaTarget: { ...link, title: 'Button target' },
      },
      required: ['heading'],
    },
  },
  {
    handle: 'text',
    title: 'Text',
    description: 'A heading and a body of rich text.',
    schema: {
      type: 'object',
      properties: {
        heading: { ...text, title: 'Heading' },
        body: { ...richText, title: 'Body' },
      },
      required: ['body'],
    },
  },
  {
    handle: 'image',
    title: 'Image',
    description: 'A figure with a caption and a credit line.',
    schema: {
      type: 'object',
      properties: {
        image: { ...image(), title: 'Image' },
        caption: { ...text, title: 'Caption' },
        credit: { ...text, title: 'Credit' },
      },
      required: ['image'],
    },
  },
  {
    handle: 'cards',
    title: 'Cards',
    description: 'A heading over a grid of cards. Each card is its own block in the `items` slot.',
    schema: {
      type: 'object',
      properties: {
        heading: { ...text, title: 'Heading' },
        items: slot('items'),
      },
    },
  },
  {
    handle: 'card',
    title: 'Card',
    description: 'One card: title, a line of text, an image and where it links to.',
    schema: {
      type: 'object',
      properties: {
        title: { ...text, title: 'Title' },
        text: { ...text, title: 'Text' },
        image: { ...image('4:3'), title: 'Image' },
        target: { ...link, title: 'Link' },
      },
      required: ['title'],
    },
  },
  {
    handle: 'cta',
    title: 'Call to action',
    description: 'A heading, a line of text and one button.',
    schema: {
      type: 'object',
      properties: {
        heading: { ...text, title: 'Heading' },
        text: { ...text, title: 'Text' },
        label: { ...text, title: 'Button label' },
        target: { ...link, title: 'Button target' },
      },
      required: ['heading', 'label', 'target'],
    },
  },
  {
    handle: 'posts',
    title: 'Posts',
    description: 'The latest posts from the Posts library. The editor sets the filter, sort and count on each placement.',
    schema: {
      type: 'object',
      properties: {
        heading: { ...text, title: 'Heading' },
        posts: libraryQuery(POSTS_LIBRARY.slug),
      },
    },
  },
  {
    handle: 'post',
    title: 'Post',
    description: 'An entry of the Posts library: a dated article with a cover image.',
    schema: {
      type: 'object',
      properties: {
        title: { ...text, title: 'Title' },
        slug: { ...text, title: 'Slug', description: 'The path segment under /posts/. Lowercase, hyphens.', pattern: '^[a-z0-9]+(-[a-z0-9]+)*$' },
        date: { ...text, title: 'Date', description: 'YYYY-MM-DD', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
        excerpt: { ...longText, title: 'Excerpt' },
        cover: { ...image('16:9'), title: 'Cover image' },
        body: { ...richText, title: 'Body' },
      },
      required: ['title', 'slug', 'date'],
    },
  },
];

/** `post` must exist before the library that uses it; `posts` refers to the library by slug. */
export const creationOrder = ['hero', 'text', 'image', 'cards', 'card', 'cta', 'post', 'posts'];
