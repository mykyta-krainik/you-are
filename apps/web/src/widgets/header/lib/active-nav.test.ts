import { describe, expect, it } from 'vitest';
import { navState } from './active-nav';

describe('navState', () => {
  it('marks the link to the page itself', () => {
    expect(navState('/stories', '/stories')).toBe('page');
    expect(navState('/stories/new', '/stories/new')).toBe('page');
  });

  it('keeps My stories lit on a story, and New story is not part of the list', () => {
    expect(navState('/stories', '/stories/0b8f0c5e-6a0a-4d57-9f0e-4a5f4b6c1d11')).toBe('section');
    expect(navState('/stories', '/stories/new')).toBeNull();
    expect(navState('/stories/new', '/stories/0b8f0c5e-6a0a-4d57-9f0e-4a5f4b6c1d11')).toBeNull();
  });

  it('marks nothing on other pages or before the path is known', () => {
    expect(navState('/stories', '/login')).toBeNull();
    expect(navState('/stories', '/storiesx')).toBeNull();
    expect(navState('/stories', null)).toBeNull();
  });
});
