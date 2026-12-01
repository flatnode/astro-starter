/**
 * A Cloudflare Worker that turns a Flatnode webhook into a deploy.
 *
 * It verifies `X-Flatnode-Signature` against the subscription's secret, answers 2xx so the
 * delivery counts as received, and calls the host's deploy hook. Set two secrets on the
 * Worker: FLATNODE_WEBHOOK_SECRET and DEPLOY_HOOK_URL.
 *
 *   npx wrangler secret put FLATNODE_WEBHOOK_SECRET
 *   npx wrangler secret put DEPLOY_HOOK_URL
 *   npx wrangler deploy
 *
 * Then use the Worker's URL as the webhook endpoint in the Flatnode admin.
 */

const MAX_AGE_SECONDS = 300;

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return new Response('POST only', { status: 405 });

    const header = request.headers.get('X-Flatnode-Signature') ?? '';
    const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('=')));
    const t = Number(parts.t);
    if (!parts.v1 || !t || Math.abs(Date.now() / 1000 - t) > MAX_AGE_SECONDS) {
      return new Response('bad or stale signature', { status: 401 });
    }

    const body = await request.text();
    const expected = await hmacHex(env.FLATNODE_WEBHOOK_SECRET, `${t}.${body}`);
    if (!timingSafeEqual(expected, parts.v1)) return new Response('bad signature', { status: 401 });

    const event = request.headers.get('X-Flatnode-Event') ?? 'unknown';
    const delivery = request.headers.get('X-Flatnode-Delivery') ?? '';
    const deploy = await fetch(env.DEPLOY_HOOK_URL, { method: 'POST' });

    return Response.json({ event, delivery, deploy: deploy.status }, { status: deploy.ok ? 200 : 502 });
  },
};
