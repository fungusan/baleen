import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { keyPlaceholder, keyPreview, normalizeApiKey } from '../src/shared/key';

describe('normalizeApiKey', () => {
  test('sk- providers accept a well-formed key and trim stray whitespace', () => {
    assert.equal(normalizeApiKey('  sk-probe1234567890ab  ', 'deepseek'), 'sk-probe1234567890ab');
    assert.ok(normalizeApiKey('sk-abcdefghijkl', 'moonshot'));
    assert.ok(normalizeApiKey('sk-abcdefghijkl', 'qwen'));
  });

  test('sk- providers reject keys that do not look like theirs', () => {
    assert.equal(normalizeApiKey('sk-short', 'deepseek'), null);
    assert.equal(normalizeApiKey('probe1234567890abcd', 'deepseek'), null);
    assert.equal(normalizeApiKey('sk-has space 1234567890', 'deepseek'), null);
    assert.equal(normalizeApiKey(42, 'deepseek'), null);
  });

  test('token providers accept opaque keys of 16+ characters', () => {
    assert.ok(normalizeApiKey('opaque-token-1234567890', 'glm'));
    assert.ok(normalizeApiKey('opaque-token-1234567890', 'minimax'));
    assert.equal(normalizeApiKey('short-token', 'glm'), null);
  });

  test('previews keep only the hint and the last four characters', () => {
    assert.equal(keyPreview('deepseek', 'sk-probe1234567890ab'), 'sk-…90ab');
    assert.equal(keyPreview('glm', 'opaque-token-1234567890'), '…7890');
    assert.equal(keyPlaceholder('qwen'), 'sk-…');
    assert.equal(keyPlaceholder('minimax'), 'Paste your key');
  });
});
