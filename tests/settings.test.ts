import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { sanitizeSettings } from '../src/shared/settings';
import type { Settings } from '../src/shared/types';

const valid = (): Settings => ({
  version: 9,
  theme: 'dark',
  scale: 1.2,
  hidden: true,
  animate: false,
  position: { x: 0.25, y: 0.5 },
  model: 'glm-5.4',
  outfits: { 'glm-5.4': 'baleen-glm-ghost', 'qwen4-max': 'baleen-qwen' },
});

describe('sanitizeSettings', () => {
  test('an empty record gives the documented defaults', () => {
    const value = sanitizeSettings(undefined);
    assert.deepEqual(value, {
      version: 9,
      theme: 'system',
      scale: 1,
      hidden: false,
      animate: true,
      position: null,
      model: 'deepseek-flash',
      outfits: {},
    });
  });

  test('a valid v9 record survives unchanged', () => {
    assert.deepEqual(sanitizeSettings(valid()), valid());
  });

  test('scale clamps to 60-160% and position clamps into the viewport', () => {
    assert.equal(sanitizeSettings({ scale: 0.2 }).scale, 0.6);
    assert.equal(sanitizeSettings({ scale: 3 }).scale, 1.6);
    assert.equal(sanitizeSettings({ scale: Number.NaN }).scale, 1);
    assert.deepEqual(sanitizeSettings({ position: { x: -1, y: 4 } }).position, { x: 0, y: 1 });
    assert.equal(sanitizeSettings({ position: { x: 1 } }).position, null);
  });

  test('booleans must be real booleans; strings fall back', () => {
    const value = sanitizeSettings({ hidden: 'yes', animate: 0 });
    assert.equal(value.hidden, false);
    assert.equal(value.animate, true);
  });

  test('retired model ids map to their successor and keep their outfit', () => {
    for (const [retired, live] of [
      ['kimi-k3', 'kimi-k3.1-pro'],
      ['kimi-k3.1-pro-highspeed', 'kimi-k3.1-pro'],
      ['deepseek-v4-flash', 'deepseek-flash'],
      ['qwen3.8-max', 'qwen4-max'],
      ['glm-5.3', 'glm-5.4'],
      ['minimax-m3', 'minimax-m4'],
    ]) {
      assert.equal(sanitizeSettings({ model: retired }).model, live);
    }
    // A drawing stored under the retired id travels with it.
    const moved = sanitizeSettings({ model: 'qwen3.8-max', outfits: { 'qwen3.8-max': 'baleen-qwen' } });
    assert.equal(moved.model, 'qwen4-max');
    assert.equal(moved.outfits['qwen4-max'], 'baleen-qwen');
  });

  test('K3 keeps its moonlit costume through the id swap', () => {
    const kept = sanitizeSettings({ model: 'kimi-k3', outfits: { 'kimi-k3': 'baleen-kimi' } });
    assert.equal(kept.model, 'kimi-k3.1-pro');
    assert.equal(kept.outfits['kimi-k3.1-pro'], 'baleen-kimi');
    const bad = sanitizeSettings({ model: 'kimi-k3', outfits: { 'kimi-k3': 'baleen-qwen' } });
    assert.equal(bad.outfits['kimi-k3.1-pro'], 'baleen-kimi');
  });

  test('an unknown model falls back to the default', () => {
    assert.equal(sanitizeSettings({ model: 'gpt-9' }).model, 'deepseek-flash');
    assert.equal(sanitizeSettings({ model: 7 }).model, 'deepseek-flash');
  });

  test('outfits the model does not offer are dropped, valid ones kept', () => {
    const value = sanitizeSettings({
      outfits: {
        'deepseek-v4-pro': 'baleen-pro-witch',
        'deepseek-flash': 'baleen-glm',
        'qwen4-max': 'baleen-qwen',
        'minimax-m4': 'nonsense',
      },
    });
    assert.deepEqual(value.outfits, {
      'deepseek-v4-pro': 'baleen-pro-witch',
      'qwen4-max': 'baleen-qwen',
    });
  });

  test('a retired model with its own outfit name does not leak into the successor', () => {
    // deepseek-v4-flash is not a stored model id, so its entry is dropped, not mapped.
    const value = sanitizeSettings({
      model: 'deepseek-flash',
      outfits: { 'deepseek-v4-flash': 'baleen-flash-witch', 'deepseek-flash': 'baleen-flash' },
    });
    assert.deepEqual(value.outfits, { 'deepseek-flash': 'baleen-flash' });
  });
});
