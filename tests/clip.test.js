// Запуск: node --test
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MIN_LENGTH,
  clipLength,
  formatTime,
  isTrimmed,
  moveEdge,
  parseTime,
  placeEdge,
  previewTime,
  splitTime,
  trimmedName,
  wholeClip,
} from '../js/clip.js';

const whole = wholeClip(10);

test('новый кусок равен всему видео', () => {
  assert.equal(clipLength(whole), 10);
  assert.equal(isTrimmed(whole), false);
});

test('сдвиг краёв укорачивает кусок', () => {
  const clip = moveEdge(moveEdge(whole, 'start', 2), 'end', 7.5);
  assert.equal(clipLength(clip), 5.5);
  assert.equal(isTrimmed(clip), true);
});

test('края не выходят за пределы видео', () => {
  assert.equal(moveEdge(whole, 'start', -5).start, 0);
  assert.equal(moveEdge(whole, 'end', 99).end, 10);
});

test('края не пересекаются', () => {
  assert.equal(moveEdge(moveEdge(whole, 'end', 5), 'start', 9).start, 5 - MIN_LENGTH);
  assert.equal(moveEdge(moveEdge(whole, 'start', 5), 'end', 0).end, 5 + MIN_LENGTH);
});

test('слишком короткое видео не обрезается', () => {
  const tiny = wholeClip(0.1);
  assert.equal(isTrimmed(moveEdge(tiny, 'start', 0.05)), false);
  assert.equal(isTrimmed(moveEdge(tiny, 'end', 0.05)), false);
});

test('вписанное время главнее другого края', () => {
  const clip = { duration: 60, start: 3, end: 8 };
  assert.deepEqual(placeEdge(clip, 'start', 5), { duration: 60, start: 5, end: 8 });
  assert.deepEqual(placeEdge(clip, 'start', 20), { duration: 60, start: 20, end: 60 });
  assert.deepEqual(placeEdge(clip, 'end', 2), { duration: 60, start: 0, end: 2 });
  assert.deepEqual(placeEdge(clip, 'end', 999), { duration: 60, start: 3, end: 60 });
  assert.equal(placeEdge(clip, 'start', 999).start, 60 - MIN_LENGTH);
});

test('время из полей ввода', () => {
  assert.equal(parseTime('1', '07.5'), 67.5);
  assert.equal(parseTime('1', '7,5'), 67.5);
  assert.equal(parseTime('', '90'), 90);
  assert.equal(parseTime('2', ''), 120);
  for (const [min, sec] of [['', ''], ['1.5', '0'], ['a', '1'], ['0', '-3'], ['0', '.'], ['0', '1.2.3']]) {
    assert.equal(parseTime(min, sec), null, `${min}:${sec}`);
  }
});

test('время для полей ввода и обратно', () => {
  assert.deepEqual(splitTime(67.5), { minutes: '1', seconds: '07.50' });
  assert.deepEqual(splitTime(0.29), { minutes: '0', seconds: '00.29' });
  assert.deepEqual(splitTime(3727.5), { minutes: '62', seconds: '07.50' });
  assert.equal(parseTime('62', '07.50'), 3727.5);
});

test('на правом крае показан последний кадр куска', () => {
  const clip = moveEdge(whole, 'end', 4);
  assert.ok(previewTime(clip, 4) < 4);
  assert.equal(previewTime(clip, 2), 2);
});

test('время показано с сотыми, часы только когда нужны', () => {
  assert.equal(formatTime(0), '0:00.00');
  assert.equal(formatTime(0.29), '0:00.29');
  assert.equal(formatTime(7.339), '0:07.33');
  assert.equal(formatTime(725), '12:05.00');
  assert.equal(formatTime(3727.5), '1:02:07.50');
});

test('имя результата', () => {
  assert.equal(trimmedName('VID_2026.12.mov'), 'VID_2026.12_trim.mp4');
  assert.equal(trimmedName('clip'), 'clip_trim.mp4');
});
