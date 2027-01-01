// Какой кусок ролика останется. Время везде в секундах, как у <video>.

/** Короче этого кусок не сделать, чтобы края не встретились. */
export const MIN_LENGTH = 0.2;

export const wholeClip = (duration) => ({ duration, start: 0, end: duration });

export const clipLength = (clip) => clip.end - clip.start;

export const isTrimmed = (clip) => clip.start > 0 || clip.end < clip.duration;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export const clampToClip = (clip, time) => clamp(time, clip.start, clip.end);

/** Двигает край ('start' или 'end'), не давая краям пересечься или выйти за пределы ролика. */
export function moveEdge(clip, edge, time) {
  const minLength = Math.min(MIN_LENGTH, clip.duration);
  return edge === 'start'
    ? { ...clip, start: clamp(time, 0, clip.end - minLength) }
    : { ...clip, end: clamp(time, clip.start + minLength, clip.duration) };
}

/**
 * Ставит край на вписанное время. В отличие от перетаскивания, вписанное число главнее другого края:
 * если начало оказалось позже конца, конец уходит в конец ролика, а если конец раньше начала —
 * начало уходит в ноль. Так можно сразу вписать следующий отрезок.
 */
export function placeEdge(clip, edge, time) {
  const crossed = edge === 'start' ? time >= clip.end : time <= clip.start;
  return moveEdge(crossed ? wholeClip(clip.duration) : clip, edge, time);
}

/**
 * Что показать в плеере. Кадр, стоящий ровно на правом крае, в результат уже не попадёт,
 * поэтому показываем последний, который попадёт.
 */
export const previewTime = (clip, time) => clamp(time, clip.start, clip.end - 0.001);

/** `0:07.33`, а от часа — `1:02:07.33`. Сотые нужны, чтобы был виден сдвиг на кадр. */
export function formatTime(seconds) {
  const hundredths = Math.floor(seconds * 100 + 1e-6);
  const two = (n) => String(n).padStart(2, '0');
  const hours = Math.floor(hundredths / 360_000);
  const minutes = Math.floor(hundredths / 6_000) % 60;
  const tail = `${two(Math.floor(hundredths / 100) % 60)}.${two(hundredths % 100)}`;
  return hours > 0 ? `${hours}:${two(minutes)}:${tail}` : `${minutes}:${tail}`;
}

/** Время для полей ввода: 67.5 → { minutes: '1', seconds: '07.50' }. */
export function splitTime(time) {
  const hundredths = Math.floor(time * 100 + 1e-6);
  return {
    minutes: String(Math.floor(hundredths / 6_000)),
    seconds: ((hundredths % 6_000) / 100).toFixed(2).padStart(5, '0'),
  };
}

/** Обратно в секунды. Пустое поле — это ноль, запятая — то же, что точка. Если вписано не время — null. */
export function parseTime(minutes, seconds) {
  const [min, sec] = [minutes, seconds].map((text) => text.trim().replace(',', '.'));
  if ((!min && !sec) || !/^\d*$/.test(min) || !/^\d*\.?\d*$/.test(sec) || sec === '.') return null;
  return Number(min) * 60 + Number(sec);
}

export const trimmedName = (name) => `${name.replace(/\.[^.]*$/, '') || 'video'}_trim.mp4`;
