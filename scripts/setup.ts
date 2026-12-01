/**
 * Provision the starter's components, its Posts library and some sample content into a
 * Flatnode project.
 *
 *   npm run flatnode:setup
 *
 * Needs FLATNODE_SETUP_TOKEN in .env, a token with create, update, read and content.publish.
 * Safe to run twice: a component whose handle exists and a library whose slug exists are left
 * alone, and sample content is written only into a project with no documents yet.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flatnode, must, type Flatnode } from '../src/flatnode/client.ts';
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

  // 2. Documents. A library needs the page tree to exist, so these come before it - and only
  //    into a project that has none yet.
  const pageIds = new Map<string, string>();
  const fresh = project.root === null;
  if (fresh) {
    log('Creating pages');
    const createDocuments = async (list: SamplePage[], parent: string | null) => {
      for (const page of list) {
        // `position` is only legal together with `parent`.
        const body = parent ? { title: page.title, parent, position: 'last' as const } : { title: page.title };
        const { document } = must(await api.POST('/document', { body }));
        pageIds.set(page.key, document._uuid);
        log(`  ${page.title}`);
        if (page.children) await createDocuments(page.children, document._uuid);
      }
    };
    await createDocuments(pages, null);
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

  if (!fresh) {
    log(`  sample content: skipped, the project already has pages ("${project.root!.title}")`);
    done();
    return;
  }

  // 4. Sample content.
  const pageComponent = uuidOf.get('page');
  if (!pageComponent) throw new Error('no component with the handle "page" - create one with a title and a body slot, then run again');

  log('Uploading images');
  const imageIds = new Map<string, string>();
  for (const [key, image] of Object.entries(images)) {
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
    log(`  ${image.file}`);
  }

  const refs: Refs = {
    image: (key) => ({ id: imageIds.get(key) ?? missing('image', key) }),
    page: (key) => pageIds.get(key) ?? missing('page', key),
  };

  const promote = async (uuid: string) => must(await api.POST('/content/{uuid}/promote', { params: { path: { uuid } } }));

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

  log('Writing blocks');
  const fillPages = async (list: SamplePage[]) => {
    for (const page of list) {
      const documentId = pageIds.get(page.key)!;
      const root = await createBlock(documentId, { handle: 'page', data: () => ({ title: page.title }) });
      for (const block of page.blocks) await createBlock(documentId, block, { HostContentId: root, Slot: 'body' });
      log(`  ${page.title}: ${page.blocks.length} block(s)`);
      if (page.children) await fillPages(page.children);
    }
  };
  await fillPages(pages);

  log('Writing posts');
  for (const post of posts) {
    const data = { title: post.title, slug: post.slug, date: post.date, excerpt: post.excerpt, cover: refs.image(post.cover), body: post.body(refs) };
    const created = must(await api.POST('/library/{uuid}/entries', { params: { path: { uuid: library._uuid } }, body: { data } as never })).data!;
    await promote(created._uuid);
    log(`  ${post.title}`);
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
  process.exit(1);
});
