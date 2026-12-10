import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  CHARACTERS,
  artURL,
  characterById,
  costumeFor,
  costumesFor,
  loopURL,
} from '../src/shared/characters';
import { MODELS } from '../src/shared/types';

describe('characters', () => {
  test('every model offers at least one drawing, and every drawing is registered', () => {
    const ids = new Set(CHARACTERS.map((character) => character.id));
    for (const model of MODELS) {
      const offered = costumesFor(model);
      assert.ok(offered.length >= 1, `${model} has no outfit`);
      for (const id of offered) assert.ok(ids.has(id), `${model} offers unknown ${id}`);
    }
  });

  test('only the three wired models remain', () => {
    assert.deepEqual([...MODELS], ['deepseek-v4-pro', 'kimi-k3.1-pro', 'qwen4-max']);
    assert.deepEqual(CHARACTERS.map((character) => character.id), [
      'baleen',
      'baleen-pro-witch',
      'baleen-kimi',
      'baleen-kimi-halloween',
      'baleen-qwen',
    ]);
  });

  test('ids are unique and aspects describe a standing figure', () => {
    const seen = new Set<string>();
    for (const character of CHARACTERS) {
      assert.ok(!seen.has(character.id), `duplicate ${character.id}`);
      seen.add(character.id);
      assert.ok(character.aspect > 0.4 && character.aspect < 0.7, character.id);
      assert.match(character.accent, /^#[0-9a-f]{6}$/i);
      assert.ok(character.label.length > 0 && character.name.length > 0);
    }
  });

  test('a stored outfit wins when offered, otherwise the first drawing is used', () => {
    assert.equal(costumeFor('deepseek-v4-pro', { 'deepseek-v4-pro': 'baleen-pro-witch' }), 'baleen-pro-witch');
    assert.equal(costumeFor('deepseek-v4-pro', {}), costumesFor('deepseek-v4-pro')[0]);
    assert.equal(
      costumeFor('deepseek-v4-pro', { 'deepseek-v4-pro': 'baleen-kimi' }),
      costumesFor('deepseek-v4-pro')[0],
    );
  });

  test('characterById falls back to the first drawing for unknown ids', () => {
    assert.equal(characterById('baleen-kimi-halloween').label, 'Pumpkin');
    assert.equal(characterById('retired' as never).id, CHARACTERS[0].id);
  });

  test('art and loop URLs are revision-tagged, and only loop outfits get a webm', () => {
    assert.match(artURL('baleen'), /^characters\/baleen\/full\.webp\?v=.+/);
    assert.match(loopURL('baleen') ?? '', /^characters\/baleen\/idle\.webm\?v=.+/);
    assert.match(loopURL('baleen-qwen') ?? '', /^characters\/baleen-qwen\/idle\.webm\?v=.+/);
    assert.match(loopURL('baleen-pro-witch') ?? '', /^characters\/baleen-pro-witch\/idle\.webm\?v=.+/);
    assert.equal(loopURL('retired' as never), null);
    // Every loop outfit must ship the drawing it loops.
    for (const character of CHARACTERS)
      if (loopURL(character.id)) assert.match(artURL(character.id), new RegExp(`^characters/${character.id}/`));
  });
});
