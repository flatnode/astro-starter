/**
 * Provision the starter's components, its Posts library and some sample content into a
 * Flatnode project.
 *
 *   npm run flatnode:setup
 *
 * Needs FLATNODE_SETUP_TOKEN in .env, a token with create, update, read and content.publish.
 * Safe to run twice, and the way to finish a run that stopped: every step finds what an earlier
 * run made (a component by handle, a library by slug, a page by slug, an image by title) before
 * creating it. Sample content goes only into a project that has no live root page of its own.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flatnode, must, FlatnodeApiError, type Flatnode } from '../src/flatnode/client.ts';
import { components, creationOrder, POSTS_LIBRARY } from '../setup/components.ts';
import { images, pages, posts, type Refs, type SampleBlock, type SamplePage } from '../setup/content.ts';

if (existsSync('.env')) process.loadEnvFile('.env');

const log = (line: string) => console.log(line);
const ASSETS = join(process.cwd(), 'setup', 'assets');

async function main() {
  let client: Flatnode;
  try {
    client = flatnode('FLATNODE_SETUP_TOKEN');
  } catch (error) {
    console.error(String(error instanceof Error ? error.message : error));
    process.exit(1);
  }
  const { api, env } = client;
  log(`Project at ${env.apiBase}`);

  const project = must(await api.GET('/project')).data!;
  log(`  "${project.title}", locales ${project.locales.join(', ')}`);

  // 1. Components, by handle. `posts` waits for the library it refers to by slug.
  const listing = must(await api.GET('/component')).data ?? [];
  const uuidOf = new Map<string, string>();
  for (const c of listing) if (c.handle) uuidOf.set(c.handle, c._uuid);
  const byHandle = new Map(components.map((c) => [c.handle, c]));

  const createComponent = async (handle: string) => {
    const spec = byHandle.get(handle)!;
    if (uuidOf.has(handle)) {
      log(`  component ${handle}: exists`);
      return;
    }
    const result = must(await api.POST('/component', { body: { title: spec.title, ...spec.schema } as never })) as { data?: { _uuid: string } };
    const uuid = result.data!._uuid;
    must(
      await api.PATCH('/component/{uuid}/metadata', {
        params: { path: { uuid } },
        body: { title: spec.title, handle, description: spec.description },
      }),
    );
    uuidOf.set(handle, uuid);
    log(`  component ${handle}: created`);
  };

  for (const handle of creationOrder.filter((h) => h !== 'posts')) await createComponent(handle);

  // 2. Documents. A library needs the page tree to exist, so these come before it.
  //
  // Everything from here on is resumable: a page is found by its slug before it is created,
  // a page whose root is already live is left alone, an image is found by its title. So a run
  // that stops - the token could not publish, the project requires approval, the network went
  // away - is repaired by running again once the cause is fixed, not by cleaning up first.
  const pageComponent = uuidOf.get('page');
  if (!pageComponent) throw new Error('no component with the handle "page" - create one with a title and a body slot, then run again');

  if (project.root && project.root.published && project.root.slug !== 'home') {
    log(`  sample content: skipped, the project already has pages ("${project.root.title}")`);
  }
  // A published root that is not ours means a project in use: components and library only.
  const seedContent = !project.root || !project.root.published || project.root.slug === 'home';

  const promote = async (uuid: string) => {
    const result = await api.POST('/content/{uuid}/promote', { params: { path: { uuid } } });
    if (result.response.status === 422 && JSON.stringify(result.error ?? '').includes('requires approval')) {
      throw new Error(
        'This project requires approval before publishing, so one token cannot make anything live.\n' +
          'In the admin, open Project settings and turn off "Require approval before publishing" ' +
          '(turn it back on afterwards if you want it), then run this again; it continues where it stopped.',
      );
    }
    if (result.response.status === 403) {
      throw new Error(
        'The setup token may not publish: it needs the content.publish ability ("Publish and withdraw" in the token form) as well as create, update and read.\n' +
          'Mint one with the prefilled link in .env.example, put it in FLATNODE_SETUP_TOKEN, then run this again; it continues where it stopped.',
      );
    }
    return must(result);
  };

  /** The document for a sample page, found by slug or created. */
  const existingDocuments = new Map((must(await api.GET('/document')).data ?? []).map((d) => [d.slug, d]));
  const pageIds = new Map<string, string>();
  /** Pages whose root is live already; their blocks are assumed to be there too. */
  const livePages = new Set<string>();
  /** The root block of each page, found or created. */
  const rootBlocks = new Map<string, string>();

  const ensureDocuments = async (list: SamplePage[], parent: string | null) => {
    for (const page of list) {
      const slug = page.title.toLowerCase();
      let document = existingDocuments.get(slug);
      if (document) {
        log(`  page ${page.title}: exists`);
      } else {
        // `position` is only legal together with `parent`.
        const body = parent ? { title: page.title, parent, position: 'last' as const } : { title: page.title };
        document = must(await api.POST('/document', { body })).document;
        existingDocuments.set(slug, document);
        log(`  page ${page.title}: created`);
      }
      pageIds.set(page.key, document._uuid);

      // The root block: live already, a draft from a stopped run, or missing.
      const versions = must(await api.GET('/document/{uuid}/versions', { params: { path: { uuid: document._uuid } } })).data ?? [];
      const live = versions.find((v) => v.status === 'promoted');
      const draft = versions.find((v) => v.status === 'draft');
      if (live) {
        livePages.add(page.key);
      } else {
        const root = draft?._uuid ?? must(await api.POST('/content', { body: { DocumentId: document._uuid, ComponentId: pageComponent, position: 'last', data: { title: page.title } } as never })).data!._uuid;
        await promote(root); // the first one is the probe: a token that cannot publish stops here, with one page to show for it
        rootBlocks.set(page.key, root);
      }
      if (page.children) await ensureDocuments(page.children, document._uuid);
    }
  };

  if (seedContent) {
    log('Pages');
    await ensureDocuments(pages, null);
  }

  // 3. The Posts library, then the `posts` component that refers to it by slug.
  const libraries = must(await api.GET('/library')).data ?? [];
  let library = libraries.find((l) => l.slug === POSTS_LIBRARY.slug);
  if (library) {
    log(`  library ${POSTS_LIBRARY.slug}: exists`);
  } else {
    library = must(
      await api.POST('/library', {
        body: {
          title: POSTS_LIBRARY.title,
          componentId: uuidOf.get(POSTS_LIBRARY.component)!,
          filterableFields: POSTS_LIBRARY.filterable,
          labelField: POSTS_LIBRARY.label,
        },
      }),
    ).data!;
    if (library.slug !== POSTS_LIBRARY.slug) throw new Error(`library slug came out as "${library.slug}", expected "${POSTS_LIBRARY.slug}"`);
    log(`  library ${POSTS_LIBRARY.slug}: created`);
  }
  await createComponent('posts');

  if (!seedContent) {
    done();
    return;
  }

  // 4. Sample content, for every page whose root was not live already.
  log('Images');
  const files = must(await api.GET('/file', { params: { query: { only: 'images' } } })).data ?? [];
  const imageIds = new Map<string, string>();
  for (const [key, image] of Object.entries(images)) {
    const found = files.find((f) => f.title === image.title);
    if (found) {
      imageIds.set(key, found.id);
      log(`  ${image.file}: exists`);
      continue;
    }
    const form = new FormData();
    form.set('title', image.title);
    form.set('filename', image.file);
    form.set('data', new Blob([readFileSync(join(ASSETS, image.file))], { type: 'image/jpeg' }), image.file);
    const res = await fetch(`${env.apiBase}/file`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.token}`, Accept: 'application/json' },
      body: form,
    });
    if (!res.ok) throw new Error(`upload ${image.file}: ${res.status} ${await res.text()}`);
    const { data } = (await res.json()) as { data: { _uuid: string } };
    // The upload takes title and bytes; the caption is a second call.
    must(await api.PATCH('/file/{uuid}', { params: { path: { uuid: data._uuid } }, body: { title: image.title, caption: image.caption } }));
    imageIds.set(key, data._uuid);
    log(`  ${image.file}: uploaded`);
  }

  const refs: Refs = {
    image: (key) => ({ id: imageIds.get(key) ?? missing('image', key) }),
    page: (key) => pageIds.get(key) ?? missing('page', key),
  };

  const createBlock = async (documentId: string, block: SampleBlock, parent?: { HostContentId: string; Slot: string }) => {
    const componentId = uuidOf.get(block.handle) ?? missing('component', block.handle);
    const body: Record<string, unknown> = { DocumentId: documentId, ComponentId: componentId, position: 'last', data: block.data(refs) };
    if (parent) body.parent = parent;
    const created = must(await api.POST('/content', { body: body as never })).data!;
    await promote(created._uuid);
    for (const [slot, children] of Object.entries(block.slots ?? {})) {
      for (const child of children) await createBlock(documentId, child, { HostContentId: created._uuid, Slot: slot });
    }
    return created._uuid;
  };

  log('Blocks');
  const fillPages = async (list: SamplePage[]) => {
    for (const page of list) {
      if (livePages.has(page.key)) {
        log(`  ${page.title}: exists`);
      } else {
        const root = rootBlocks.get(page.key)!;
        for (const block of page.blocks) await createBlock(pageIds.get(page.key)!, block, { HostContentId: root, Slot: 'body' });
        log(`  ${page.title}: ${page.blocks.length} block(s)`);
      }
      if (page.children) await fillPages(page.children);
    }
  };
  await fillPages(pages);

  log('Posts');
  for (const post of posts) {
    const existing = must(
      await api.GET('/library/{uuid}/entries', { params: { path: { uuid: library._uuid }, query: { filter: { slug: { eq: post.slug } } } as never } }),
    ).data as unknown[];
    if (existing.length > 0) {
      log(`  ${post.title}: exists`);
      continue;
    }
    const data = { title: post.title, slug: post.slug, date: post.date, excerpt: post.excerpt, cover: refs.image(post.cover), body: post.body(refs) };
    const created = must(await api.POST('/library/{uuid}/entries', { params: { path: { uuid: library._uuid } }, body: { data } as never })).data!;
    await promote(created._uuid);
    log(`  ${post.title}: created`);
  }

  done();
}

function missing(kind: string, key: string): never {
  throw new Error(`no ${kind} named "${key}" in the sample content`);
}

function done() {
  log('Done. Put a read token in FLATNODE_TOKEN and run: npm run dev');
  log('The setup token is no longer needed - delete it in the admin.');
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  if (error instanceof FlatnodeApiError && error.status === 403) {
    console.error('The setup token needs the abilities create, update, read and content.publish ("Publish and withdraw" in the token form). See .env.example for a link that prefills the form.');
  }
  console.error('Run it again once that is fixed: the setup continues where it stopped.');
  process.exit(1);
});
