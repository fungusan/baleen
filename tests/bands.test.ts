import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mergeBands } from '../src/content/render/bands';
import type { Band } from '../src/content/render/bands';

const band = (left: number, top: number, right: number, bottom: number, media = false): Band => ({
  left,
  top,
  right,
  bottom,
  media,
});

describe('mergeBands', () => {
  test('joins fragments that share a line and sit within 8px', () => {
    const merged = mergeBands([band(0, 10, 30, 24), band(36, 11, 60, 24)]);
    assert.deepEqual(merged, [band(0, 10, 60, 24)]);
  });

  test('keeps lines apart', () => {
    const merged = mergeBands([band(0, 10, 60, 24), band(0, 40, 60, 54)]);
    assert.equal(merged.length, 2);
  });

  test('keeps a wide horizontal gap apart even on one line', () => {
    const merged = mergeBands([band(0, 10, 30, 24), band(45, 10, 75, 24)]);
    assert.equal(merged.length, 2);
  });

  test('never joins an image band to a text band', () => {
    const merged = mergeBands([band(0, 10, 30, 24, true), band(32, 10, 60, 24, false)]);
    assert.equal(merged.length, 2);
  });

  test('a staircase chain collapses in successive passes', () => {
    const merged = mergeBands([
      band(0, 10, 20, 22),
      band(22, 11, 42, 23),
      band(44, 10, 64, 22),
      band(0, 40, 20, 52),
    ]);
    assert.equal(merged.length, 2);
    assert.deepEqual(merged[0], band(0, 10, 64, 23));
  });

  test('bands already merged are not double-counted', () => {
    const merged = mergeBands([band(0, 0, 10, 10)]);
    assert.equal(merged.length, 1);
  });
});
