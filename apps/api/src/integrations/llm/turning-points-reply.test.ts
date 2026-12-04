import { describe, expect, it } from 'vitest';
import { ProviderError } from './provider';
import { parseTurningPointsReply } from './turning-points-reply';

const item = { year: 2011, title: 'Go public', description: 'Investors push for an IPO.', evidence: 'In 2011 the company listed.' };

describe('parseTurningPointsReply', () => {
  it('parses a plain JSON reply', () => {
    const reply = parseTurningPointsReply(JSON.stringify({ isBusinessLeader: true, turningPoints: [item] }), 'mock');
    expect(reply).toEqual({ isBusinessLeader: true, turningPoints: [item] });
  });

  it('tolerates code fences and prose around the object', () => {
    const text = `Sure! Here it is:\n\`\`\`json\n${JSON.stringify({ isBusinessLeader: true, turningPoints: [item] })}\n\`\`\`\nHope it helps.`;
    expect(parseTurningPointsReply(text, 'openrouter').turningPoints).toEqual([item]);
  });

  it('reads a year given as a string and trims text fields', () => {
    const text = JSON.stringify({
      isBusinessLeader: 'true',
      turningPoints: [{ ...item, year: 'c. 1998', title: '  Go public ' }],
    });
    expect(parseTurningPointsReply(text, 'mock').turningPoints).toEqual([{ ...item, year: 1998, title: 'Go public' }]);
  });

  it('drops malformed items and keeps the rest', () => {
    const text = JSON.stringify({
      isBusinessLeader: true,
      turningPoints: [item, { ...item, year: 'unknown' }, { ...item, evidence: '' }, 'junk'],
    });
    expect(parseTurningPointsReply(text, 'mock').turningPoints).toEqual([item]);
  });

  it('accepts a non-business verdict with no items', () => {
    expect(parseTurningPointsReply('{"isBusinessLeader": false}', 'mock')).toEqual({
      isBusinessLeader: false,
      turningPoints: [],
    });
  });

  it.each([['no json here'], ['{"turningPoints": []}'], ['{"isBusinessLeader": true, "turningPoints": [}']])(
    'throws invalid_output for %j',
    (text) => {
      const error = (() => {
        try {
          parseTurningPointsReply(text, 'gemini');
        } catch (e) {
          return e;
        }
      })();
      expect(error).toBeInstanceOf(ProviderError);
      expect(error).toMatchObject({ kind: 'invalid_output', provider: 'gemini' });
    },
  );
});
