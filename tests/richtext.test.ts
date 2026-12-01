import { describe, expect, it } from 'vitest';
import { renderRichtext, plainText } from '../src/flatnode/richtext.ts';

const lang = { locale: 'de', defaultLocale: 'en' };

describe('renderRichtext', () => {
  it('renders every block and mark of the closed vocabulary', async () => {
    const html = await renderRichtext(
      {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Hours' }] },
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Open ' },
              { type: 'text', text: 'daily', marks: [{ type: 'bold' }, { type: 'italic' }] },
              { type: 'hardBreak' },
              { type: 'text', text: 'x < y', marks: [{ type: 'code' }] },
            ],
          },
          { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'one' }] }] }] },
          { type: 'orderedList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'two' }] }] }] },
          { type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'q' }] }] },
          { type: 'codeBlock', content: [{ type: 'text', text: 'a\nb' }] },
          { type: 'horizontalRule' },
          { type: 'paragraph', content: [{ type: 'text', text: 'u', marks: [{ type: 'underline' }] }, { type: 'text', text: 's', marks: [{ type: 'strike' }] }] },
        ],
      },
      { lang },
    );
    expect(html).toBe(
      '<h2>Hours</h2><p>Open <em><strong>daily</strong></em><br><code>x &lt; y</code></p><ul><li><p>one</p></li></ul><ol><li><p>two</p></li></ol><blockquote><p>q</p></blockquote><pre><code>a\nb</code></pre><hr><p><u>u</u><s>s</s></p>',
    );
  });

  it('links a published page with the locale prefix and keeps the text of an unpublished one', async () => {
    const html = await renderRichtext(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'live', marks: [{ type: 'link', attrs: { node: 'a', href: 'telescopes/aurora', title: 'Aurora', published: true } }] },
              { type: 'text', text: ' ' },
              { type: 'text', text: 'draft', marks: [{ type: 'bold' }, { type: 'link', attrs: { node: 'b', href: 'events', published: false } }] },
              { type: 'text', text: ' ' },
              { type: 'text', text: 'home', marks: [{ type: 'link', attrs: { node: 'c', href: null, title: 'Home', published: true } }] },
            ],
          },
        ],
      },
      { lang },
    );
    expect(html).toBe('<p><a href="/de/telescopes/aurora">live</a> <strong>draft</strong> <a href="/de">home</a></p>');
  });

  it('passes external links through with rel=noopener and resolves file links through the callback', async () => {
    const html = await renderRichtext(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'out', marks: [{ type: 'link', attrs: { href: 'https://example.org/?a=1&b=2' } }] },
              { type: 'text', text: 'pdf', marks: [{ type: 'link', attrs: { file: 'f1', href: '/file/f1/original', published: true } }] },
            ],
          },
        ],
      },
      { lang, fileHref: async (uuid) => `/_flatnode/${uuid}.pdf` },
    );
    expect(html).toBe('<p><a href="https://example.org/?a=1&amp;b=2" rel="noopener">out</a><a href="/_flatnode/f1.pdf">pdf</a></p>');
  });

  it('renders a legacy plain string as one escaped paragraph and nothing for empty values', async () => {
    expect(await renderRichtext('a <b> & c', { lang })).toBe('<p>a &lt;b&gt; &amp; c</p>');
    expect(await renderRichtext('  ', { lang })).toBe('');
    expect(await renderRichtext(null, { lang })).toBe('');
    expect(await renderRichtext({ type: 'doc', content: [] }, { lang })).toBe('');
  });

  it('shifts heading levels and clamps them', async () => {
    const doc = { type: 'doc', content: [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'h' }] }] };
    expect(await renderRichtext(doc, { lang, headingOffset: 1 })).toBe('<h3>h</h3>');
    expect(await renderRichtext(doc, { lang, headingOffset: 9 })).toBe('<h6>h</h6>');
  });
});

describe('plainText', () => {
  it('joins text with spaces between blocks', () => {
    expect(
      plainText({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Hours' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Open ' }, { type: 'text', text: 'daily', marks: [{ type: 'bold' }] }] },
        ],
      }),
    ).toBe('Hours Open daily');
    expect(plainText('plain')).toBe('plain');
    expect(plainText(undefined)).toBe('');
  });
});
