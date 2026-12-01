# Working on this site

An Astro site rendering a Flatnode project. Read this before changing how content is read or
rendered; the rules below are what make the site work against *any* project, not just the one
it was built with.

## The rules

- **Dispatch on `_handle`, never on a component's title or uuid.** `src/blocks/index.ts` maps
  handle to block. A node whose handle has no block renders `Unknown`.
- **A `null` slot child is unpublished.** Skip it with `children()` from `src/flatnode/nodes.ts`.
  Every block has its own publish lifecycle; promoting a page does not promote its blocks.
- **`_entry` is a node's identity, `_uuid` is one version of it.** Compare and store `_entry`.
- **Links go through `href()` in `src/flatnode/links.ts`**, for link fields and rich text alike.
  It prefixes the locale and returns `null` for a page with nothing live: render the text,
  drop the anchor. Do not build paths by hand.
- **Images go through `<Picture>`**, which pulls renditions at build time with the editor's crop
  (`variant_id`). No `<img>` may point at the API: every API route needs the bearer token.
- **Rich text is a document, not HTML.** `src/flatnode/richtext.ts` renders the closed
  vocabulary. Do not request `?richtext=html`; that path cannot prefix locales or pull files.
- **The API is uuid-only and always answers JSON** when asked with `Accept: application/json`.
  The client sets it. A `string` field holds at most 255 characters.
- **Types come from the OpenAPI document.** Regenerate `src/flatnode/openapi.ts` with
  `npm run flatnode:types`; never edit it. Per-handle value shapes are hand-written in
  `src/blocks/types.ts` and mirror `setup/components.ts`.

## Adding a block

Three files, in this order: describe the value in `src/blocks/types.ts`, write
`src/blocks/YourBlock.astro` taking `BlockProps<YourValue>`, add one line to
`src/blocks/index.ts`. The component's handle in the admin is the key. See `docs/adding-a-block.md`.

## Commands

- `npm run dev` - needs `FLATNODE_TOKEN` in `.env`
- `npm run build && npm run preview` - what the deployed site is
- `npm run check` - `astro check` and the Node scripts
- `npm test` - vitest over `tests/`
- `npm run flatnode:setup` - provision the starter's components and sample content (needs `FLATNODE_SETUP_TOKEN`)
- `npm run flatnode:types` - regenerate the API types; `-- --check` fails when they are stale

## Where things are

| Path | What |
| --- | --- |
| `src/flatnode/` | client, loaders, link and locale rules, rich text renderer, image pull |
| `src/blocks/` | one Astro component per handle, plus the dispatcher |
| `src/components/` | Picture, Link, RichText, Nav, Seo, PostCard |
| `src/pages/[...path].astro` | every document in every locale |
| `src/pages/[...locale]/posts/` | the Posts library's routes |
| `src/integrations/flatnode-media.ts` | serves and ships the pulled images |
| `setup/` | the schema and sample content the setup script provisions |

## What the API cannot do yet

No draft preview for an external token, no webhook when a scheduled reveal opens, no
"changed since" listing (every build is full). See the README's "Limits" section.
