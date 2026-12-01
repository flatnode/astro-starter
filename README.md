# Flatnode Astro starter

A static [Astro](https://astro.build) site that renders a [Flatnode](https://flatnode.net)
project: every published page in every language, a library of posts, images pulled at build
time with the editor's crop, rich text rendered from its structured form. Clone it, point it at
your project, delete what you do not need.

```sh
npm create astro@latest -- --template flatnode/astro-starter
```

## Five minutes to a site

1. **Create a project** in the Flatnode admin, or use one you have.
2. **Mint a read token**: *API tokens* in the project sidebar, ability `read`. Or open the
   prefilled form, replacing `<project>` with your project's id from the URL:
   `https://admin.flatnode.net/projects/<project>/api-tokens?name=astro-site&abilities=read&expires=365`
3. **Configure**: `cp .env.example .env` and paste the token into `FLATNODE_TOKEN`.
4. **Provision the starter's content model** (optional, for an empty project): mint a second
   token with `create,update,read,content.publish` - in the token form those are the
   *Create everything*, *Update everything*, *Read everything* and **Publish and withdraw**
   boxes, and the last one is the one that is easy to miss - put it in `FLATNODE_SETUP_TOKEN`,
   and run
   `npm run flatnode:setup`. It creates eight components with handles, a *Posts* library and a
   few sample pages and posts, then tells you to delete that token. Run it again and it
   changes nothing. On a project that already has pages it adds the components and the
   library only.

   Two things stop it, and it says which: a token without *Publish and withdraw*, and a project
   with *Require approval before publishing* switched on in Project settings, since one token
   cannot submit and approve its own work. Fix the cause and run it again; it continues where
   it stopped rather than needing a clean project.
5. `npm install && npm run dev`, then open <http://localhost:4321>.

`npm run build && npm run preview` is what you deploy: a `dist/` directory with the pages,
the sitemap, `robots.txt` and every image rendition under `dist/_flatnode/`. No token reaches
a browser.

## How it is put together

| Path | What it does |
| --- | --- |
| `src/flatnode/client.ts` | One typed client (types generated from the published OpenAPI document), with `Accept: application/json`, retry on `429`, bounded concurrency |
| `src/flatnode/loader.ts` | Astro Content Layer loaders: `site` (project title, locales, page tree), `pages` (one entry per published document per locale), one collection per library |
| `src/flatnode/links.ts`, `locale.ts` | The one place a reference becomes an href: locale prefix, `null` for an unpublished target |
| `src/flatnode/richtext.ts` | Rich text document to HTML over the closed vocabulary, links through the same rules |
| `src/flatnode/media.ts` + `src/integrations/flatnode-media.ts` | Build-time image pull into a cache outside the source tree, served in dev, shipped in `dist/_flatnode/` |
| `src/blocks/` | One Astro component per handle and the dispatcher that picks it by `_handle` |
| `src/components/` | `Picture` (srcset, width/height, crop), `Link`, `RichText`, `Nav`, `Seo`, `PostCard` |
| `src/pages/[...path].astro` | Every page: the root node goes through the same dispatch as its blocks |
| `src/pages/[...locale]/posts/` | The Posts library: an archive and one page per post |
| `setup/` | The schema and sample content `npm run flatnode:setup` writes |

The renderer's one decision is in `src/blocks/index.ts`: a node's `_handle` picks the block.
A handle without a block renders a notice in development and nothing in production, so a new
component in the admin shows up as a to-do, not a crash.

### The content model

`npm run flatnode:setup` creates these; the shapes live in `setup/components.ts` and, for the
renderer, in `src/blocks/types.ts`. Every project is born with `page` already.

| Handle | Fields |
| --- | --- |
| `page` | `title`, `body` (slot) - the root of every page |
| `hero` | `heading`, `text`, `image` (16:9), `ctaLabel`, `ctaTarget` (link) |
| `text` | `heading`, `body` (rich text) |
| `image` | `image`, `caption`, `credit` |
| `cards` | `heading`, `items` (slot of `card`) |
| `card` | `title`, `text`, `image` (4:3), `target` (link) |
| `cta` | `heading`, `text`, `label`, `target` (link) |
| `posts` | `heading`, `posts` (a query over the Posts library, authored per placement) |
| `post` | `title`, `slug`, `date`, `excerpt`, `cover` (16:9), `body` (rich text) - the Posts library's entry |

Rename them, add fields, delete them: the site follows the schema as far as
`src/blocks/types.ts` and the block that renders it. See [docs/adding-a-block.md](docs/adding-a-block.md).

### Languages

Add a language under *Project settings* in the admin and the next build grows a `/<locale>/`
tree. Translation falls back per block, so a page whose blocks are half translated renders
half translated; the page notes when nothing on it resolved to the asked language. Document
titles (and so the navigation) are not translatable in the API yet.

### Rebuilding when content changes

Subscribe a webhook in the admin to `content.promoted`, `content.withdrawn`, `document.*`,
`file.updated` and `component.version_published`, pointed at your host's deploy hook. See
[docs/deploy.md](docs/deploy.md) for Cloudflare Pages, Netlify and Vercel, and
`examples/rebuild-worker/` for a forwarder that verifies the signature first.

## Limits

Three things the API does not offer yet, so the starter does not either:

- **No draft preview.** A public token reads published versions only; an editor cannot see a
  draft on the site before promoting it. (Flatnode backlog 0055 and 0074.)
- **Scheduled reveals need a rebuild.** `content.scheduled` fires when the window is set, not
  when it opens. Rebuild on a timer if you schedule content. (0075.)
- **Every build is a full fetch.** There is no "changed since" listing, so a site with
  hundreds of pages in several languages makes hundreds of requests per build, within your
  plan's rate limit; the client backs off on `429`. (0052.)

## Commands

| Command | |
| --- | --- |
| `npm run dev` | develop against the project in `.env` |
| `npm run build`, `npm run preview` | the deployable site |
| `npm run check` | `astro check` plus the Node scripts |
| `npm test` | unit tests for the renderer, links and tree |
| `npm run flatnode:setup` | provision the content model and sample content |
| `npm run flatnode:types` | regenerate `src/flatnode/openapi.ts` from `docs.flatnode.net/openapi.yaml` (`-- --check` in CI) |

## Credits

The sample images are from Wikimedia Commons under Creative Commons licences; the authors are
named in `setup/assets/ATTRIBUTION.json` and on each image's caption. MIT licensed.
