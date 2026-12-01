# Adding a block

A block is a component in Flatnode plus an Astro component here, joined by the handle.

## 1. The component, in the admin

*Components* → *New*. Give it fields, and under its metadata a **handle**: lowercase, hyphens,
unique in the project (`feature-list`). Publish it. Put one on a page and promote it.

Until the site knows the handle, the page shows, in development:

> No block renders `feature-list`. Add it to `src/blocks/index.ts`.

In production the block renders nothing, so a half-finished block never breaks a deploy.

## 2. The value shape, in `src/blocks/types.ts`

```ts
export interface FeatureListValue {
  heading?: string;
  features?: Array<{ title: string; text?: string }>;
}
```

Field names are the schema's property names. An `image` field is an `ImageRef`, a `link` field
a `LinkRef`, a rich text field a `RichtextValue`, a slot a `SlotChild<...>[]`, a library query
an array of `RenderedNode<...> | null`.

## 3. The block, `src/blocks/FeatureList.astro`

```astro
---
import type { BlockProps, FeatureListValue } from './types.ts';

type Props = BlockProps<FeatureListValue>;
const { block, lang } = Astro.props;
const { heading, features = [] } = block._value;
---

<section class="block feature-list">
  {heading && <h2>{heading}</h2>}
  <ul>
    {features.map((f) => <li><strong>{f.title}</strong> {f.text}</li>)}
  </ul>
</section>
```

`lang` is there for anything that links or formats a date: `href(link, lang)`,
`localePath(lang, path)`, `<RichText value={...} lang={lang} />`, `<Picture image={...} />`.
A block with a slot of its own renders it with `<Blocks items={block._value.items} lang={lang} />`.

## 4. One line in `src/blocks/index.ts`

```ts
import FeatureList from './FeatureList.astro';

export const blocks = {
  // ...
  'feature-list': FeatureList,
};
```

Reload. The notice is gone and the block is on the page.

## Changing a block's fields

Edit the schema in the admin and publish the new version, then update the interface and the
block. Existing content keeps validating against the version it was written with, so nothing
breaks while you do it in two steps.
