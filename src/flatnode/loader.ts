/**
 * Astro Content Layer loaders for a Flatnode project.
 *
 *   pages: flatnodePages()          one entry per published document per locale
 *   posts: flatnodeLibrary('posts') one entry per live library entry per locale
 *
 * Every load is a full fetch: the API has no project-wide "changed since" listing yet
 * (backlog/0052 in the Flatnode repo). Astro's data store still caches entries between dev
 * reloads, and entries whose digest did not change are not rewritten.
 */
import type { Loader, LoaderContext } from 'astro/loaders';
import { z } from 'astro/zod';
import { flatnode, mapLimit, must } from './client.ts';
import type { AnyNode, Document, DocumentRender, RenderedNode } from './nodes.ts';
import { resolvedLocale } from './locale.ts';

/** What the layout needs about the project: the single entry of the `site` collection. */
export type SiteInfo = {
  title: string;
  locales: string[];
  defaultLocale: string;
  /** Every published document, with its path from the root, in tree order. */
  tree: TreePage[];
};

export type TreePage = {
  uuid: string;
  title: string;
  slug: string;
  /** Path from the project root without a leading slash: '' for the root document. */
  path: string;
  parent: string | null;
  depth: number;
};

export const pageSchema = z.object({
  uuid: z.string(),
  locale: z.string(),
  /** The locale the page as a whole resolved to; differs from `locale` when it fell back. */
  resolvedLocale: z.string(),
  path: z.string(),
  title: z.string(),
  depth: z.number(),
  parent: z.string().nullable(),
  /** The rendered root node, in the shape of its component. */
  root: z.custom<AnyNode>((v) => typeof v === 'object' && v !== null),
});

export type PageData = z.infer<typeof pageSchema>;

export const entrySchema = z.object({
  entry: z.string(),
  locale: z.string(),
  node: z.custom<AnyNode>((v) => typeof v === 'object' && v !== null),
});

export type EntryData = z.infer<typeof entrySchema>;

const PARALLEL = 6;

/** Share one `GET /project` and one `GET /document` between the loaders of a single load pass. */
const memo = new Map<string, { at: number; value: Promise<unknown> }>();
function shared<T>(key: string, fn: () => Promise<T>, ttlMs = 10_000): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = fn();
  memo.set(key, { at: Date.now(), value });
  return value;
}

const project = () => shared('project', async () => must(await flatnode().api.GET('/project')).data!);
const documents = () => shared('documents', async () => (must(await flatnode().api.GET('/document')).data ?? []) as Document[]);

export const siteSchema = z.object({
  title: z.string(),
  locales: z.array(z.string()),
  defaultLocale: z.string(),
  tree: z.array(
    z.object({
      uuid: z.string(),
      title: z.string(),
      slug: z.string(),
      path: z.string(),
      parent: z.string().nullable(),
      depth: z.number(),
    }),
  ),
});

/** One entry, id `site`: the project's title, locales and published page tree. */
export function flatnodeSite(): Loader {
  return {
    name: 'flatnode-site',
    schema: siteSchema,
    async load({ store, generateDigest, parseData }: LoaderContext) {
      const [p, rows] = await Promise.all([project(), documents()]);
      const site: SiteInfo = {
        title: p.title,
        locales: p.locales,
        defaultLocale: p.defaultLocale,
        tree: buildTree(rows.filter((row) => row.published)),
      };
      const data = await parseData({ id: 'site', data: site });
      store.set({ id: 'site', data, digest: generateDigest(data) });
    },
  };
}

export function pageId(locale: string, path: string): string {
  return `${locale}/${path}`;
}

/** Documents in tree order with their paths, from one `GET /document`. */
export function buildTree(rows: Document[]): TreePage[] {
  const byUuid = new Map(rows.map((row) => [row._uuid, row]));
  const pathOf = new Map<string, string>();
  const resolve = (row: Document): string => {
    const known = pathOf.get(row._uuid);
    if (known !== undefined) return known;
    const parent = row.parent ? byUuid.get(row.parent) : undefined;
    const path = !parent ? '' : [resolve(parent), row.slug].filter(Boolean).join('/');
    pathOf.set(row._uuid, path);
    return path;
  };
  return rows
    .filter((row) => row.type !== 'library')
    .sort((a, b) => (a.treeLeft ?? 0) - (b.treeLeft ?? 0))
    .map((row) => ({
      uuid: row._uuid,
      title: row.title,
      slug: row.slug,
      path: resolve(row),
      parent: row.parent,
      depth: row.treeLevel ?? 0,
    }));
}

export function flatnodePages(): Loader {
  return {
    name: 'flatnode-pages',
    schema: pageSchema,
    async load({ store, logger, generateDigest, parseData }: LoaderContext) {
      const { api } = flatnode();
      const [{ locales }, listing] = await Promise.all([project(), documents()]);
      const tree = buildTree(listing.filter((row) => row.published));

      const jobs = tree.flatMap((page) => locales.map((locale) => ({ page, locale })));
      logger.info(`${tree.length} published page(s) × ${locales.length} locale(s)`);

      const seen = new Set<string>();
      await mapLimit(jobs, PARALLEL, async ({ page, locale }) => {
        const query = locales.length > 1 ? { locale } : {};
        const render = must(await api.GET('/document/{uuid}', { params: { path: { uuid: page.uuid }, query } })) as DocumentRender;
        if (typeof render._uuid !== 'string' || !('_value' in render)) return; // nothing live in any language
        if (render._truncated) logger.warn(`${page.path || '/'} (${locale}): render truncated by the library budget`);

        const root = render as unknown as RenderedNode;
        const id = pageId(locale, page.path);
        const data = await parseData({
          id,
          data: {
            uuid: page.uuid,
            locale,
            resolvedLocale: resolvedLocale(locale, root),
            path: page.path,
            title: render._document.title,
            depth: page.depth,
            parent: page.parent,
            root,
          } satisfies PageData,
        });
        seen.add(id);
        store.set({ id, data, digest: generateDigest(data) });
      });

      for (const id of store.keys()) if (!seen.has(id)) store.delete(id);
    },
  };
}

export interface LibraryOptions {
  /** `sort` as the entries listing takes it: `-date,title`. */
  sort?: string;
  /** `filter[field][op]=value`, applied on every load. */
  filter?: Record<string, Record<string, string>>;
}

export function flatnodeLibrary(slug: string, options: LibraryOptions = {}): Loader {
  return {
    name: `flatnode-library-${slug}`,
    schema: entrySchema,
    async load({ store, logger, generateDigest, parseData }: LoaderContext) {
      const { api } = flatnode();
      const { locales } = await project();
      const libraries = must(await api.GET('/library')).data as Array<{ _uuid: string; slug: string; title: string }>;
      const library = libraries.find((l) => l.slug === slug);
      if (!library) {
        logger.warn(`no library with slug "${slug}" in this project (have: ${libraries.map((l) => l.slug).join(', ') || 'none'})`);
        store.clear();
        return;
      }

      const seen = new Set<string>();
      let total = 0;
      for (const locale of locales) {
        for (let offset = 1; ; offset++) {
          const query: Record<string, unknown> = { offset, limit: 100, sort: options.sort, filter: options.filter };
          if (locales.length > 1) query.locale = locale;
          const page = must(
            await api.GET('/library/{uuid}/entries', { params: { path: { uuid: library._uuid }, query: query as never } }),
          );
          const rows = page.data as RenderedNode[];
          for (const node of rows) {
            if (!node._entry) continue;
            const id = `${locale}/${node._entry}`;
            const data = await parseData({ id, data: { entry: node._entry, locale, node } satisfies EntryData });
            seen.add(id);
            store.set({ id, data, digest: generateDigest(data) });
            total++;
          }
          if (!page.pager.paginate || page.pager.last >= page.pager.results) break;
        }
      }
      for (const id of store.keys()) if (!seen.has(id)) store.delete(id);
      logger.info(`${total} entr${total === 1 ? 'y' : 'ies'} from "${library.title}"`);
    },
  };
}
