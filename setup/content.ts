/**
 * The sample content `npm run flatnode:setup` writes into an empty project: four pages and
 * three posts, enough to see every starter block rendered once. Replace it from the admin;
 * nothing in the site depends on it.
 */
import { doc, p, h, ul, bold, italic, link, quote, codeBlock } from './richtext.ts';

export interface SampleImage {
  file: string;
  title: string;
  caption: string;
}

export const images: Record<string, SampleImage> = {
  'aurora-hero': { file: 'aurora-hero.jpg', title: 'Aurora over the fjord', caption: 'Aurora borealis above Lyngenfjorden, March 2012. Ximonic, CC BY-SA 3.0' },
  'dome-night': { file: 'dome-night.jpg', title: 'Telescope dome at night', caption: 'The Test-Bed Telescope 2 dome at night. ESO/F. Ocaña/J. Isabel/Quasar SR, CC BY 4.0' },
  milkyway: { file: 'milkyway.jpg', title: 'The Milky Way', caption: 'Davis Mountains view of the Milky Way. Carl Young, CC BY-SA 4.0' },
  'telescope-open': { file: 'telescope-open.jpg', title: 'Telescope at twilight', caption: 'Twilight at the Unit Telescope. Jean-Marc Lecleire/PNA/ESO, CC BY 4.0' },
};

/** Resolves sample keys to what the API wants in a value. */
export interface Refs {
  image: (key: string) => { id: string };
  page: (key: string) => string;
}

export interface SampleBlock {
  handle: string;
  data: (r: Refs) => Record<string, unknown>;
  /** Blocks composed into one of this block's slots. */
  slots?: Record<string, SampleBlock[]>;
}

export interface SamplePage {
  key: string;
  title: string;
  blocks: SampleBlock[];
  children?: SamplePage[];
}

export const pages: SamplePage[] = [
  {
    key: 'home',
    title: 'Home',
    blocks: [
      {
        handle: 'hero',
        data: (r) => ({
          heading: 'Content that composes',
          text: 'This page is a tree of blocks an editor arranged in Flatnode. The site just renders them.',
          image: r.image('aurora-hero'),
          ctaLabel: 'How it works',
          ctaTarget: { id: r.page('about'), text: 'How it works' },
        }),
      },
      {
        handle: 'text',
        data: (r) => ({
          heading: 'One renderer, any page',
          body: doc(
            p(
              'Every block on this page is an instance of a component the editor picked. The site switches on each block’s ',
              bold('handle'),
              ' and hands its value to one Astro component. Nothing here knows which page it is on.',
            ),
            p('Edit any block in the admin, promote it, rebuild - and it changes here. ', link('Read about the team', { node: r.page('team') }), ' that made it.'),
          ),
        }),
      },
      {
        handle: 'cards',
        data: () => ({ heading: 'What is in the box' }),
        slots: {
          items: [
            {
              handle: 'card',
              data: (r) => ({
                title: 'Blocks',
                text: 'Hero, text, image, cards, call to action, posts. Add your own in an afternoon.',
                image: r.image('dome-night'),
                target: { id: r.page('about'), text: 'About' },
              }),
            },
            {
              handle: 'card',
              data: (r) => ({
                title: 'Posts',
                text: 'A library of dated entries, listed where the editor puts the Posts block.',
                image: r.image('milkyway'),
                target: { url: 'https://docs.flatnode.net/api/libraries', text: 'Libraries' },
              }),
            },
            {
              handle: 'card',
              data: (r) => ({
                title: 'Images',
                text: 'Pulled at build time, with the editor’s crop, in every size the layout needs.',
                image: r.image('telescope-open'),
                target: { url: 'https://docs.flatnode.net/api/files', text: 'Files' },
              }),
            },
          ],
        },
      },
      {
        handle: 'posts',
        data: () => ({ heading: 'Latest posts', posts: { sort: '-date', limit: 3 } }),
      },
      {
        handle: 'cta',
        data: (r) => ({
          heading: 'Make it yours',
          text: 'Rename the blocks, add fields, delete what you do not need. The site follows the schema.',
          label: 'Get in touch',
          target: { id: r.page('contact'), text: 'Get in touch' },
        }),
      },
    ],
    children: [
      {
        key: 'about',
        title: 'About',
        blocks: [
          {
            handle: 'text',
            data: (r) => ({
              heading: 'How this site is put together',
              body: doc(
                p('Three things happen at build time:'),
                ul(
                  [bold('Pages'), ' come from the project’s document tree. Every published document becomes a route, in every language the project publishes.'],
                  [bold('Blocks'), ' are rendered by handle. A block with no renderer shows a notice in development and nothing in production.'],
                  [bold('Images'), ' are fetched from the API once per size and shipped with the site, so no token ever reaches a browser.'],
                ),
                h(2, 'What the editor controls'),
                p('Which blocks a page has, their order, their words and pictures, and which posts a listing shows. The ', link('Posts', { node: r.page('home') }), ' block on the home page is a query the editor wrote, not a hard-coded list.'),
                quote('A renderer that fetches a library by a hard-coded uuid has taken that choice away.'),
                h(2, 'Where to look'),
                codeBlock('src/blocks/      one Astro component per handle\nsrc/flatnode/    the typed client and the content loaders\nsetup/           what npm run flatnode:setup provisions'),
              ),
            }),
          },
          {
            handle: 'image',
            data: (r) => ({ image: r.image('dome-night'), caption: 'An image block: a figure with a caption and a credit.', credit: 'ESO/F. Ocaña/J. Isabel/Quasar SR, CC BY 4.0' }),
          },
        ],
        children: [
          {
            key: 'team',
            title: 'Team',
            blocks: [
              {
                handle: 'text',
                data: () => ({
                  heading: 'A nested page',
                  body: doc(
                    p('This page sits under ', italic('About'), ' in the document tree, so its path is ', bold('/about/team'), '. Move it in the admin and the path follows.'),
                  ),
                }),
              },
            ],
          },
        ],
      },
      {
        key: 'contact',
        title: 'Contact',
        blocks: [
          {
            handle: 'cta',
            data: () => ({
              heading: 'Say hello',
              text: 'This call to action links to an external address.',
              label: 'Flatnode docs',
              target: { url: 'https://docs.flatnode.net', text: 'Flatnode docs' },
            }),
          },
        ],
      },
    ],
  },
];

export interface SamplePost {
  title: string;
  slug: string;
  date: string;
  excerpt: string;
  cover: string;
  body: (r: Refs) => unknown;
}

export const posts: SamplePost[] = [
  {
    title: 'Hello from the Posts library',
    slug: 'hello',
    date: '2026-11-30',
    excerpt: 'Entries live in a library, not in the page tree. A block queries them; a route lists them.',
    cover: 'milkyway',
    body: (r) => doc(
      p('A library holds many entries of one component. The ', bold('Posts'), ' block on the ', link('home page', { node: r.page('home') }), ' asks for the three newest; this detail page is built from the same entry.'),
      p('Filter and sort on the fields the library declares filterable - here title, slug and date.'),
    ),
  },
  {
    title: 'Why every block has its own publish',
    slug: 'every-block-publishes',
    date: '2026-11-24',
    excerpt: 'A page and each block on it are versioned separately. Promote the block, not the page.',
    cover: 'telescope-open',
    body: () => doc(
      p('In Flatnode a page root and every block under it have their own draft-to-promoted lifecycle. Promoting a page does not promote a new block inside it.'),
      p('A block that is not promoted arrives as ', bold('null'), ' in its slot, and this site skips it. That is the whole publication model on the rendering side.'),
    ),
  },
  {
    title: 'Images keep the editor’s crop',
    slug: 'images-keep-the-crop',
    date: '2026-11-18',
    excerpt: 'The render endpoint resizes on the server. Pass the variant and the crop survives every size.',
    cover: 'aurora-hero',
    body: () => doc(
      p('An image field can carry a variant, which is a crop the editor made. The site passes it to the render endpoint for every width in the srcset, so the composition the editor chose is what every screen sees.'),
    ),
  },
];
