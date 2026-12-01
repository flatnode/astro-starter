/**
 * Locale-aware paths. The default locale lives at the root (`/about`), every other locale
 * under its prefix (`/de/about`). The project's locales come from `GET /project`.
 */
export interface Lang {
  /** The locale this page is rendered in. */
  locale: string;
  /** The project's default locale, which has no URL prefix. */
  defaultLocale: string;
}

/** `path` is a document path from the project root without a leading slash: '' for home. */
export function localePath({ locale, defaultLocale }: Lang, path: string): string {
  const clean = path.replace(/^\/+|\/+$/g, '');
  const prefix = locale === defaultLocale ? '' : `/${locale}`;
  return `${prefix}/${clean}`.replace(/\/$/, '') || '/';
}

/**
 * The locale a page as a whole resolved to. Fallback is per block, so a page has no single
 * answer in the API (see backlog/0062 in the Flatnode repo): call it translated when the root
 * or any direct child resolved to the asked locale.
 */
export function resolvedLocale(
  asked: string,
  root: { _locale?: string; _value: Record<string, unknown> },
  slotNames: string[] = ['body'],
): string {
  if (root._locale === undefined) return asked; // monolingual project: nothing to resolve
  if (root._locale === asked) return asked;
  for (const slot of slotNames) {
    const items = root._value[slot];
    if (Array.isArray(items) && items.some((item) => item && (item as { _locale?: string })._locale === asked)) {
      return asked;
    }
  }
  return root._locale;
}

/**
 * A project that never configured languages reports one locale called `default`. It is not
 * a BCP 47 tag, so the HTML `lang` attribute and date formatting need a real one.
 */
export function htmlLang(locale: string, fallback = 'en'): string {
  return locale === 'default' ? fallback : locale;
}
