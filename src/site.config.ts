/**
 * The few choices the site makes on its own, outside the CMS.
 */
export const siteConfig = {
  /** The URL segment post detail pages live under: /posts/<slug>. A page with this slug would collide. */
  postsPrefix: 'posts',

  /** Rendition widths pulled for each kind of image, smallest to largest. */
  widths: {
    hero: [640, 960, 1440, 1920],
    figure: [480, 800, 1200],
    card: [320, 480, 720],
    cover: [640, 960, 1440],
  },
} as const;
