import { describe, expect, it } from 'vitest';
import { href, richtextHref, isExternal } from '../src/flatnode/links.ts';
import { localePath, resolvedLocale, htmlLang } from '../src/flatnode/locale.ts';

const en = { locale: 'en', defaultLocale: 'en' };
const de = { locale: 'de', defaultLocale: 'en' };

describe('localePath', () => {
  it('leaves the default locale unprefixed and prefixes every other one', () => {
    expect(localePath(en, '')).toBe('/');
    expect(localePath(en, 'about/team')).toBe('/about/team');
    expect(localePath(de, '')).toBe('/de');
    expect(localePath(de, '/about/')).toBe('/de/about');
  });

  it('treats the "default" locale of a monolingual project like any default', () => {
    expect(localePath({ locale: 'default', defaultLocale: 'default' }, 'about')).toBe('/about');
    expect(htmlLang('default')).toBe('en');
    expect(htmlLang('nb')).toBe('nb');
  });
});

describe('href', () => {
  it('resolves a link field', () => {
    expect(href({ id: 'x', url: 'about', published: true }, de)).toBe('/de/about');
    expect(href({ id: 'x', url: 'about', published: false }, de)).toBeNull();
    expect(href({ id: null, url: 'https://example.org', published: null }, de)).toBe('https://example.org');
    expect(href({ id: 'root', url: null, published: true }, en)).toBe('/');
    expect(href(null, en)).toBeNull();
  });

  it('resolves a rich text link mark', () => {
    expect(richtextHref({ node: 'x', href: 'about', published: true }, de)).toBe('/de/about');
    expect(richtextHref({ node: 'x', href: 'about', published: false }, de)).toBeNull();
    expect(richtextHref({ file: 'f', href: '/file/f/original', published: true }, en, '/_flatnode/f.pdf')).toBe('/_flatnode/f.pdf');
    expect(richtextHref({ file: 'f', href: '/file/f/original', published: true }, en)).toBeNull();
    expect(richtextHref({ href: 'mailto:a@b.c' }, en)).toBe('mailto:a@b.c');
  });

  it('knows an external address', () => {
    expect(isExternal('https://a.b')).toBe(true);
    expect(isExternal('//a.b')).toBe(true);
    expect(isExternal('mailto:x@y')).toBe(true);
    expect(isExternal('/about')).toBe(false);
  });
});

describe('resolvedLocale', () => {
  it('calls a page translated when the root or any block resolved to the asked locale', () => {
    const block = (locale: string) => ({ _uuid: 'b', _type: 'component' as const, _component: 'c', _locale: locale, _value: {} });
    expect(resolvedLocale('de', { _locale: 'de', _value: {} })).toBe('de');
    expect(resolvedLocale('de', { _locale: 'en', _value: { body: [block('en'), null, block('de')] } })).toBe('de');
    expect(resolvedLocale('de', { _locale: 'en', _value: { body: [block('en')] } })).toBe('en');
    expect(resolvedLocale('de', { _value: {} })).toBe('de');
  });
});
