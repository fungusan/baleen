import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { keyPlaceholder, keyPreview, normalizeApiKey } from '../src/shared/key';

describe('normalizeApiKey', () => {
  test('accepts a well-formed sk- key and trims stray whitespace', () => {
    assert.equal(normalizeApiKey('  sk-probe1234567890ab  '), 'sk-probe1234567890ab');
  });

  test('rejects keys that do not look like an sk- key', () => {
    assert.equal(normalizeApiKey('sk-short'), null);
    assert.equal(normalizeApiKey('probe1234567890abcd'), null);
    assert.equal(normalizeApiKey('sk-has space 1234567890'), null);
    assert.equal(normalizeApiKey(42), null);
  });

  test('previews keep only the hint and the last four characters', () => {
    assert.equal(keyPreview('sk-probe1234567890ab'), 'sk-…90ab');
    assert.equal(keyPlaceholder(), 'sk-…');
  });
});
