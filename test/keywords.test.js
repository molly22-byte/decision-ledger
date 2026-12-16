// Tag extraction tests: run with `npm test` (no Forge environment needed).
import { describe, it, expect } from 'vitest';
import { extractKeywords, generateTags, normalizeTags, stem, MAX_AUTO_TAGS } from '../src/model/keywords.js';

describe('extractKeywords', () => {
  it('lowercases, splits on punctuation and removes stop words', () => {
    expect(extractKeywords('We use Postgres, not MongoDB!')).toEqual(['postgres', 'mongodb']);
  });

  it('drops numbers, single characters and duplicates', () => {
    // "every", "on" and "a" are stop words; "2" is a number; "release" repeats.
    expect(extractKeywords('Release every 2 weeks; release on a Tuesday')).toEqual(['release', 'weeks', 'tuesday']);
  });

  it('keeps short meaningful tokens like v1 and sql', () => {
    expect(extractKeywords('APIs need versioning (v1, v2) and SQL')).toEqual(['apis', 'versioning', 'v1', 'v2', 'sql']);
  });

  it('returns [] for empty or non-string input', () => {
    expect(extractKeywords('')).toEqual([]);
    expect(extractKeywords('   ')).toEqual([]);
    expect(extractKeywords(undefined)).toEqual([]);
    expect(extractKeywords('the and of')).toEqual([]);
  });
});

describe('stem', () => {
  it('strips simple plural endings', () => {
    expect(stem('databases')).toBe('database');
    expect(stem('policies')).toBe('policy');
  });
  it('leaves other words alone', () => {
    expect(stem('access')).toBe('access');
    expect(stem('sql')).toBe('sql');
  });
});

describe('generateTags', () => {
  it('builds tags from title then rationale, without duplicates', () => {
    expect(generateTags('Use Postgres, not MongoDB', 'Reporting needs SQL joins with Postgres')).toEqual([
      'postgres',
      'mongodb',
      'reporting',
      'sql',
      'joins',
    ]);
  });

  it(`caps the number of tags at ${MAX_AUTO_TAGS}`, () => {
    const tags = generateTags('alpha bravo charlie delta', 'echo foxtrot golf hotel india juliet');
    expect(tags).toHaveLength(MAX_AUTO_TAGS);
  });
});

describe('normalizeTags', () => {
  it('splits comma-separated strings, trims and lowercases', () => {
    expect(normalizeTags(' Database, SQL ,reporting,, ')).toEqual(['database', 'sql', 'reporting']);
  });
  it('accepts arrays and removes duplicates', () => {
    expect(normalizeTags(['Slack', 'slack', 'Client Data'])).toEqual(['slack', 'client-data']);
  });
  it('returns [] for missing input', () => {
    expect(normalizeTags(undefined)).toEqual([]);
  });
});
