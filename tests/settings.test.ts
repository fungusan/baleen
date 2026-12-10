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
  model: 'deepseek-v4-pro',
  outfits: { 'deepseek-v4-pro': 'baleen-pro-witch', 'kimi-k3.1-pro': 'baleen-kimi' },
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
      model: 'deepseek-v4-pro',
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

  test('every retired model id maps to a surviving model', () => {
    for (const [retired, live] of [
      ['kimi-k3', 'kimi-k3.1-pro'],
      ['kimi-k3.1-pro-highspeed', 'kimi-k3.1-pro'],
      ['deepseek-v4-flash', 'deepseek-v4-pro'],
      ['deepseek-flash', 'deepseek-v4-pro'],
      ['qwen3.8-max', 'qwen4-max'],
      ['glm-5.3', 'deepseek-v4-pro'],
      ['glm-5.4', 'deepseek-v4-pro'],
      ['minimax-m3', 'deepseek-v4-pro'],
      ['minimax-m4', 'deepseek-v4-pro'],
    ]) {
      assert.equal(sanitizeSettings({ model: retired }).model, live);
    }
  });

  test('K3 keeps its moonlit costume through the id swap', () => {
    const kept = sanitizeSettings({ model: 'kimi-k3', outfits: { 'kimi-k3': 'baleen-kimi' } });
    assert.equal(kept.model, 'kimi-k3.1-pro');
    assert.equal(kept.outfits['kimi-k3.1-pro'], 'baleen-kimi');
    const bad = sanitizeSettings({ model: 'kimi-k3', outfits: { 'kimi-k3': 'baleen-qwen' } });
    assert.equal(bad.outfits['kimi-k3.1-pro'], 'baleen-kimi');
  });

  test('an unknown model falls back to the default', () => {
    assert.equal(sanitizeSettings({ model: 'gpt-9' }).model, 'deepseek-v4-pro');
    assert.equal(sanitizeSettings({ model: 7 }).model, 'deepseek-v4-pro');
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

  test('a retired outfit the successor does not offer falls back, not leaks', () => {
    // Flash's maid is not one of V4 Pro's drawings, so the entry is dropped.
    const value = sanitizeSettings({
      model: 'deepseek-flash',
      outfits: { 'deepseek-flash': 'baleen-flash', 'kimi-k3.1-pro': 'baleen-kimi-halloween' },
    });
    assert.equal(value.model, 'deepseek-v4-pro');
    assert.deepEqual(value.outfits, { 'kimi-k3.1-pro': 'baleen-kimi-halloween' });
  });
});
