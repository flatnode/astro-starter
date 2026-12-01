import { defineCollection } from 'astro:content';
import { flatnodeSite, flatnodePages, flatnodeLibrary, siteSchema, pageSchema, entrySchema } from './flatnode/loader.ts';

export const collections = {
  /** One entry, `site`: project title, locales and the published page tree. */
  site: defineCollection({ loader: flatnodeSite(), schema: siteSchema }),
  /** One entry per published document per locale. */
  pages: defineCollection({ loader: flatnodePages(), schema: pageSchema }),
  /** One entry per live post per locale. Add a collection per library you want routes for. */
  posts: defineCollection({ loader: flatnodeLibrary('posts', { sort: '-date' }), schema: entrySchema }),
};
