/**
 * The three settings this site reads, resolved once.
 *
 * Astro exposes `.env` through `import.meta.env` inside the app and its content loaders; the
 * setup script runs under plain Node and reads `process.env` after `process.loadEnvFile()`.
 * One accessor keeps both paths honest about the same names.
 */
export interface FlatnodeEnv {
  apiBase: string;
  token: string;
  siteUrl: string;
}

function read(name: string): string | undefined {
  const meta = (import.meta as { env?: Record<string, string | undefined> }).env;
  return meta?.[name] ?? process.env[name];
}

export function flatnodeEnv(tokenVar: 'FLATNODE_TOKEN' | 'FLATNODE_SETUP_TOKEN' = 'FLATNODE_TOKEN'): FlatnodeEnv {
  const token = read(tokenVar);
  if (!token) {
    throw new Error(
      `${tokenVar} is not set. Copy .env.example to .env and paste a project token - ` +
        `see README.md, "Connect a project".`,
    );
  }
  return {
    apiBase: (read('FLATNODE_API_BASE') ?? 'https://admin.flatnode.net/api/v1').replace(/\/+$/, ''),
    token,
    siteUrl: read('SITE_URL') ?? 'http://localhost:4321',
  };
}
