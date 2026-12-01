import { defineCollection } from 'astro:content';
import { flatnodePages, flatnodeLibrary } from './flatnode/loader.ts';

export const collections = {
  pages: defineCollection({ loader: flatnodePages() }),
  posts: defineCollection({ loader: flatnodeLibrary('posts', { sort: '-date' }) }),
};
