import { describe, expect, it } from 'vitest';
import { sessionFromResponse } from './read-session';

const USER = { id: '0b8f0c5e-6a0a-4d57-9f0e-4a5f4b6c1d11', email: 'a@example.com' };

describe('sessionFromResponse', () => {
  it('reads the signed-in user', async () => {
    const session = await sessionFromResponse(Response.json({ user: USER }));
    expect(session).toEqual({ status: 'authenticated', user: USER });
  });

  it('reads a 401 as an anonymous visitor', async () => {
    const session = await sessionFromResponse(Response.json({ code: 'unauthorized', message: 'x' }, { status: 401 }));
    expect(session).toEqual({ status: 'anonymous' });
  });

  it('gives no answer for a failing API or a body it does not know, so the browser asks', async () => {
    expect(await sessionFromResponse(new Response('boom', { status: 500 }))).toBeNull();
    expect(await sessionFromResponse(Response.json({ nope: true }))).toBeNull();
    expect(await sessionFromResponse(new Response('not json'))).toBeNull();
  });
});
