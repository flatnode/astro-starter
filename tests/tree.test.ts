import { describe, expect, it } from 'vitest';
import { buildTree, pageId } from '../src/flatnode/loader.ts';
import type { Document } from '../src/flatnode/nodes.ts';

const row = (over: Partial<Document>): Document => ({
  _uuid: 'u',
  title: 'T',
  slug: 't',
  published: true,
  type: 'document',
  parent: null,
  permissions: '664',
  group: 'project',
  revealAt: null,
  concealAt: null,
  createdAt: '2026-01-01T00:00:00+00:00',
  updatedAt: '2026-01-01T00:00:00+00:00',
  treeLeft: 1,
  treeRight: 2,
  treeLevel: 0,
  ...over,
});

describe('buildTree', () => {
  it('derives each page path from its parents, in tree order, without library containers', () => {
    const rows = [
      row({ _uuid: 'team', title: 'Team', slug: 'team', parent: 'about', treeLeft: 3, treeRight: 4, treeLevel: 2 }),
      row({ _uuid: 'home', title: 'Home', slug: 'home', parent: null, treeLeft: 1, treeRight: 10, treeLevel: 0 }),
      row({ _uuid: 'lib', title: 'Posts', slug: 'posts', parent: 'home', type: 'library', treeLeft: 8, treeRight: 9, treeLevel: 1 }),
      row({ _uuid: 'about', title: 'About', slug: 'about', parent: 'home', treeLeft: 2, treeRight: 5, treeLevel: 1 }),
      row({ _uuid: 'contact', title: 'Contact', slug: 'contact', parent: 'home', treeLeft: 6, treeRight: 7, treeLevel: 1 }),
    ];
    expect(buildTree(rows).map((p) => [p.path, p.depth])).toEqual([
      ['', 0],
      ['about', 1],
      ['about/team', 2],
      ['contact', 1],
    ]);
  });

  it('ids an entry by locale and path', () => {
    expect(pageId('en', '')).toBe('en/');
    expect(pageId('de', 'about/team')).toBe('de/about/team');
  });
});
