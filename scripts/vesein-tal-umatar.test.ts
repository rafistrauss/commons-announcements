import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { isVeseinTalUmatarNotice } from '../src/lib/vesein-tal-umatar.ts';

test('notice runs from the first Maariv until 30 days later', () => {
  assert.equal(isVeseinTalUmatarNotice(new Date(2026, 11, 3), 'maariv'), false);
  assert.equal(isVeseinTalUmatarNotice(new Date(2026, 11, 4), 'mincha'), false);
  assert.equal(isVeseinTalUmatarNotice(new Date(2026, 11, 4), 'maariv'), false);
  assert.equal(isVeseinTalUmatarNotice(new Date(2026, 11, 5), 'maariv'), true);
  assert.equal(isVeseinTalUmatarNotice(new Date(2027, 0, 3), 'shacharit'), true);
  assert.equal(isVeseinTalUmatarNotice(new Date(2027, 0, 3), 'mincha'), true);
  assert.equal(isVeseinTalUmatarNotice(new Date(2027, 0, 3), 'maariv'), false);
  assert.equal(isVeseinTalUmatarNotice(new Date(2027, 0, 4), 'shacharit'), false);
  assert.equal(isVeseinTalUmatarNotice(new Date(2027, 2, 1), 'maariv'), false);
});

test('notice is omitted for Shabbat prayers', () => {
  assert.equal(isVeseinTalUmatarNotice(new Date(2026, 11, 4), 'maariv'), false);
  assert.equal(isVeseinTalUmatarNotice(new Date(2026, 11, 5), 'shacharit'), false);
  assert.equal(isVeseinTalUmatarNotice(new Date(2026, 11, 5), 'mincha'), false);
  assert.equal(isVeseinTalUmatarNotice(new Date(2026, 11, 5), 'maariv'), true);
});

test('notice starts and ends a day later before a Gregorian leap year', () => {
  assert.equal(isVeseinTalUmatarNotice(new Date(2027, 11, 4), 'maariv'), false);
  assert.equal(isVeseinTalUmatarNotice(new Date(2027, 11, 5), 'maariv'), true);
  assert.equal(isVeseinTalUmatarNotice(new Date(2028, 0, 4), 'mincha'), true);
  assert.equal(isVeseinTalUmatarNotice(new Date(2028, 0, 4), 'maariv'), false);
  assert.equal(isVeseinTalUmatarNotice(new Date(2099, 11, 4), 'maariv'), false);
  assert.equal(isVeseinTalUmatarNotice(new Date(2399, 11, 5), 'maariv'), true);
});
