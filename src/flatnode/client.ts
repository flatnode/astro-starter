/**
 * One typed client for the Flatnode API, shared by the content loaders, the image pull and
 * the setup script.
 *
 * - Types come from `openapi.d.ts`, generated from https://docs.flatnode.net/openapi.yaml.
 * - Every request sends `Accept: application/json`, so an error is a JSON body, never a
 *   redirect to the login page.
 * - A `429` is retried after `Retry-After`; a network failure is retried with backoff. Rate
 *   limits are per project owner and per minute, so a build with many pages needs this.
 * - `limit()` bounds concurrency, so a build does not open hundreds of connections at once.
 */
import createClient from 'openapi-fetch';
import type { paths } from './openapi.ts';
import { flatnodeEnv, type FlatnodeEnv } from './env.ts';

export type Api = ReturnType<typeof createClient<paths>>;

export interface Flatnode {
  api: Api;
  env: FlatnodeEnv;
  /** Fetch a raw response (image bytes) with the same auth, retry and concurrency rules. */
  fetchRaw: (path: string, query?: Record<string, string | number | undefined>) => Promise<Response>;
}

const MAX_ATTEMPTS = 4;
const CONCURRENCY = Number(process.env.FLATNODE_CONCURRENCY ?? 6);

/** The envelope the API wraps an error in. */
interface ApiError {
  message?: string;
  errors?: Record<string, string[]>;
}

export class FlatnodeApiError extends Error {
  readonly status: number;
  readonly url: string;
  readonly body: ApiError | string | null;

  constructor(status: number, url: string, body: ApiError | string | null) {
    super(FlatnodeApiError.describe(status, url, body));
    this.name = 'FlatnodeApiError';
    this.status = status;
    this.url = url;
    this.body = body;
  }

  private static describe(status: number, url: string, body: ApiError | string | null): string {
    const path = url.replace(/^https?:\/\/[^/]+\/api\/v1/, '');
    if (body && typeof body === 'object') {
      const fields = body.errors
        ? ' ' + Object.entries(body.errors).map(([k, v]) => `${k}: ${v.join('; ')}`).join(' | ')
        : '';
      return `${status} ${path}: ${body.message ?? ''}${fields}`.trim();
    }
    return `${status} ${path}${body ? `: ${String(body).slice(0, 200)}` : ''}`;
  }
}

/** A tiny semaphore: at most `n` promises from `run()` in flight at once. */
export function limiter(n: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  const next = () => {
    active--;
    queue.shift()?.();
  };
  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (active >= n) await new Promise<void>((resolve) => queue.push(resolve));
    active++;
    try {
      return await task();
    } finally {
      next();
    }
  };
}

/** Run `fn` over `items` with bounded concurrency, preserving order. */
export async function mapLimit<T, R>(items: readonly T[], n: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const run = limiter(n);
  return Promise.all(items.map((item, i) => run(() => fn(item, i))));
}

function retryAfterMs(res: Response, attempt: number): number {
  const header = res.headers.get('Retry-After');
  if (header) {
    const seconds = Number(header);
    if (!Number.isNaN(seconds)) return seconds * 1000 + 250;
    const at = Date.parse(header);
    if (!Number.isNaN(at)) return Math.max(0, at - Date.now()) + 250;
  }
  return 500 * 2 ** attempt;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `fetch` with retry on 429/503 and on network errors. The request is cloned per attempt. */
export function retryingFetch(run: ReturnType<typeof limiter>) {
  return async (input: Request): Promise<Response> => {
    let lastError: unknown;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const request = attempt < MAX_ATTEMPTS - 1 ? input.clone() : input;
      try {
        const res = await run(() => fetch(request));
        if ((res.status === 429 || res.status === 503) && attempt < MAX_ATTEMPTS - 1) {
          const wait = retryAfterMs(res, attempt);
          console.warn(`[flatnode] ${res.status} on ${new URL(input.url).pathname}, retrying in ${Math.round(wait / 1000)}s`);
          await res.body?.cancel();
          await sleep(wait);
          continue;
        }
        return res;
      } catch (error) {
        lastError = error;
        if (attempt < MAX_ATTEMPTS - 1) await sleep(500 * 2 ** attempt);
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  };
}

/**
 * Query strings the way Laravel reads them: a nested object becomes bracketed keys
 * (`filter[date][gte]=2026-01-01`), an array a comma list (`sort=-date,title`). openapi-fetch's
 * own deepObject style stops at one level, and `filter[field][op]` needs two.
 */
export function laravelQuery(params: Record<string, unknown>): string {
  const pairs: string[] = [];
  const walk = (key: string, value: unknown) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) {
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(value.join(','))}`);
    } else if (typeof value === 'object') {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) walk(`${key}[${k}]`, v);
    } else {
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  };
  for (const [key, value] of Object.entries(params)) walk(key, value);
  return pairs.join('&');
}

const clients = new Map<string, Flatnode>();

/**
 * The client for a token. Memoised per token variable, so every loader and component in one
 * build shares a connection pool and a rate-limit budget.
 */
export function flatnode(tokenVar: 'FLATNODE_TOKEN' | 'FLATNODE_SETUP_TOKEN' = 'FLATNODE_TOKEN'): Flatnode {
  const existing = clients.get(tokenVar);
  if (existing) return existing;

  const env = flatnodeEnv(tokenVar);
  const run = limiter(CONCURRENCY);
  const doFetch = retryingFetch(run);
  const headers = {
    Authorization: `Bearer ${env.token}`,
    Accept: 'application/json',
    'User-Agent': 'flatnode-astro-starter',
  };

  const api = createClient<paths>({
    baseUrl: env.apiBase,
    headers,
    fetch: doFetch,
    querySerializer: laravelQuery,
  });

  const client: Flatnode = {
    api,
    env,
    fetchRaw: async (path, query = {}) => {
      const url = new URL(env.apiBase + path);
      for (const [k, v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, String(v));
      const res = await doFetch(new Request(url, { headers: { Authorization: headers.Authorization, Accept: '*/*' } }));
      if (!res.ok) {
        const text = await res.text();
        let body: ApiError | string | null = text;
        try {
          body = JSON.parse(text) as ApiError;
        } catch {
          /* not JSON */
        }
        throw new FlatnodeApiError(res.status, url.toString(), body);
      }
      return res;
    },
  };
  clients.set(tokenVar, client);
  return client;
}

/**
 * Unwrap an openapi-fetch result or throw a readable error. Use it on every call whose
 * failure should stop the build: a bad token, a missing project, a 422.
 */
export function must<R extends { data?: unknown; error?: unknown; response: Response }>(result: R): NonNullable<R['data']> {
  if (result.error !== undefined || result.data === undefined) {
    throw new FlatnodeApiError(result.response.status, result.response.url, (result.error as ApiError | undefined) ?? null);
  }
  return result.data as NonNullable<R['data']>;
}
