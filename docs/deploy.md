# Deploying, and rebuilding when content changes

The build output is static: deploy `dist/` anywhere. What needs wiring is the rebuild, so a
promote in the admin reaches the site without anyone pressing a button.

## Environment

Set these in your host's build environment, never in the repository:

| Variable | |
| --- | --- |
| `FLATNODE_TOKEN` | a project token with the `read` ability |
| `FLATNODE_API_BASE` | only for a self-hosted Flatnode; defaults to `https://admin.flatnode.net/api/v1` |
| `SITE_URL` | the public URL, for canonical links, the sitemap and hreflang |

A build makes one request per page per language plus one per image rendition the first time,
all against your plan's per-minute limit. The client backs off on `429`, so a large site builds
slower rather than failing.

## The webhook

In the admin, *Project* → *Webhooks* → *New*. Subscribe:

| Event | Why |
| --- | --- |
| `content.promoted`, `content.withdrawn` | something became visible, or stopped being |
| `document.created`, `document.updated`, `document.deleted`, `document.duplicated` | the page tree changed: a new route, a rename, a move |
| `file.updated` | an image was replaced |
| `component.version_published` | a schema changed, so renderings may |

Do not subscribe `content.created` or `content.updated` for a rebuild: they fire for drafts a
public token cannot read, so the build would change nothing.

Flatnode delivers with `X-Flatnode-Event`, `X-Flatnode-Delivery` (stable across retries: use
it to deduplicate) and `X-Flatnode-Signature: t=<unix seconds>,v1=<hex>`, where the hex is
HMAC-SHA256 over `<t>.<raw body>` with the subscription's secret. Reject a signature older
than five minutes. Any `2xx` is success; otherwise Flatnode retries five times over about
twenty minutes, and **disables the endpoint after ten consecutive failed deliveries**. There
is no batching: ten promotes are ten deliveries, so debounce on your side if builds are slow.

Payloads carry identifiers only, never content. The site re-fetches everything on build, so
the payload is not even read; only the event matters.

### Pointing it straight at a deploy hook

The simplest wiring, with no signature check: the host's deploy hook URL as the webhook
endpoint. Anyone who learns the URL can trigger builds, which costs you build minutes and
nothing else. Fine for a small site.

### Verifying first

`examples/rebuild-worker/` is a Cloudflare Worker (any serverless runtime works the same)
that checks the signature and then calls the deploy hook. Set `FLATNODE_WEBHOOK_SECRET` and
`DEPLOY_HOOK_URL` on it, and use its URL as the webhook endpoint.

## Hosts

### Cloudflare Pages

Build command `npm run build`, output `dist`. *Settings* → *Builds* → *Deploy hooks* gives a
URL that starts a production build on `POST`. Add the three variables under *Environment
variables* for production.

### Netlify

Build command `npm run build`, publish `dist`. *Site configuration* → *Build & deploy* →
*Build hooks* gives the URL. Variables under *Environment variables*.

### Vercel

Framework preset Astro. *Settings* → *Git* → *Deploy Hooks* gives the URL; variables under
*Environment Variables*. The build must have network access to the API, which it does.

### Anywhere else

Anything that runs `npm run build` on a `POST` and serves `dist/` works: a GitHub Actions
`repository_dispatch`, a small server with a cron, a CI pipeline with a trigger token.

## Scheduled content

A reveal or conceal window is applied when the API is read, not when the window opens, and
Flatnode fires no event at that moment yet. If you schedule content, also rebuild on a timer
(a cron that calls the deploy hook) at the granularity you need.
