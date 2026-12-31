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

export const trimmedName = (name) => `${name.replace(/\.[^.]*$/, '') || 'video'}_trim.mp4`;
