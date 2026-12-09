import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { NOTES_BUDGET, notesContext, takeNote } from '../src/shared/notes';

describe('takeNote', () => {
  test('splits the hidden marker off the reply and returns the draft', () => {
    const reply = 'Glad that worked.\n\n[[BALEEN-NOTE]] {"key":"Reading","value":"prefers long articles"}';
    const result = takeNote(reply);
    assert.equal(result.text, 'Glad that worked.');
    assert.deepEqual(result.note, { key: 'Reading', value: 'prefers long articles' });
  });

  test('removes a fence or bullet that wrapped the marker', () => {
    const reply = 'Noted.\n\n```\n[[BALEEN-MEMORY]] {"key":"Goal","value":"ship 3.0"}\n```';
    const result = takeNote(reply);
    assert.equal(result.text, 'Noted.');
    assert.deepEqual(result.note, { key: 'Goal', value: 'ship 3.0' });
  });

  test('trailing punctuation the model added is hidden with the marker', () => {
    const result = takeNote('Done.\n[[BALEEN-NOTE]] {"key":"Tea","value":"earl grey"}.');
    assert.equal(result.text, 'Done.');
    assert.equal(result.note?.key, 'Tea');
  });

  test('an unreadable marker is hidden without inventing a note', () => {
    const result = takeNote('Answer.\n[[BALEEN-NOTE]] not json');
    assert.equal(result.note, null);
    assert.ok(!result.text.includes('[[BALEEN'));
    assert.ok(result.text.startsWith('Answer.'));
  });

  test('a draft with no key or value is dropped', () => {
    assert.equal(takeNote('Hi.\n[[BALEEN-NOTE]] {"key":"","value":"x"}').note, null);
    assert.equal(takeNote('Hi.\n[[BALEEN-NOTE]] {"key":"x","value":""}').note, null);
  });

  test('plain replies pass through untouched', () => {
    const result = takeNote('  Just an answer.  ');
    assert.deepEqual(result, { text: 'Just an answer.', note: null });
  });

  test('only the first marker becomes the note; later ones are stripped too', () => {
    const result = takeNote(
      'A\n[[BALEEN-NOTE]] {"key":"one","value":"first"}\nB\n[[BALEEN-NOTE]] {"key":"two","value":"second"}',
    );
    assert.equal(result.note?.key, 'one');
    assert.ok(!result.text.includes('[[BALEEN'));
    assert.ok(result.text.includes('B'));
  });
});

describe('notesContext', () => {
  test('lists newest notes first, one line each', () => {
    const context = notesContext([
      { key: 'Old', value: 'first thing', at: 1 },
      { key: 'New', value: 'second\nwrapped', at: 2 },
    ]);
    assert.equal(context, '- New: second wrapped\n- Old: first thing');
  });

  test('stays inside the budget, clipping a long entry rather than dropping it', () => {
    const long = { key: 'Long', value: 'x'.repeat(NOTES_BUDGET + 500), at: 1 };
    const context = notesContext([long]);
    assert.ok(context.length <= NOTES_BUDGET);
    assert.ok(context.startsWith('- Long: xxx'));
    assert.ok(context.endsWith('\u2026'));
  });

  test('an empty list gives an empty block', () => {
    assert.equal(notesContext([]), '');
  });
});
