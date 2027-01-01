// Лента кадров с двумя ручками.
import { clampToClip, formatTime } from './clip.js';

export const THUMBNAIL_COUNT = 10;

/** С какого расстояния палец ещё цепляет ручку, px. */
const TOUCH_REACH = 32;

/**
 * callbacks: onEdge(edge, time), onSeek(time), onScrub(active).
 * Ручки стоят снаружи выбранного куска, поэтому не закрывают его кадры
 * и за каждую можно взяться, даже когда кусок совсем короткий.
 */
export function createTimeline(root, { onEdge, onSeek, onScrub }) {
  const strip = root.querySelector('.strip');
  const frames = root.querySelector('.frames');
  const handles = { start: root.querySelector('.handle-start'), end: root.querySelector('.handle-end') };
  let clip = null;
  let frameStep = 0;

  root.addEventListener('pointerdown', (down) => {
    if (!clip || !down.isPrimary || down.button !== 0) return;
    down.preventDefault();
    onScrub(true); // Раньше расчётов: здесь ещё может примениться время, вписанное с клавиатуры.
    const { left, width } = strip.getBoundingClientRect();
    const toX = (time) => left + (time / clip.duration) * width;
    const distance = (edge) => {
      const box = handles[edge].getBoundingClientRect();
      return Math.abs(down.clientX - (box.left + box.right) / 2);
    };
    const nearest = distance('start') <= distance('end') ? 'start' : 'end';
    const edge = distance(nearest) <= TOUCH_REACH ? nearest : null;
    // Палец редко попадает точно в край: запоминаем промах, чтобы край не прыгнул.
    const grab = edge ? down.clientX - toX(clip[edge]) : 0;

    const moveTo = (x) => {
      const time = ((x - grab - left) / width) * clip.duration;
      if (edge) onEdge(edge, time);
      else onSeek(time);
    };

    root.setPointerCapture(down.pointerId);
    // Касание ручки только выбирает её, край сдвинется лишь вместе с пальцем.
    if (edge) onEdge(edge, clip[edge]);
    else moveTo(down.clientX);

    const move = (event) => event.pointerId === down.pointerId && moveTo(event.clientX);
    const stop = (event) => {
      if (event.pointerId !== down.pointerId) return;
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerup', stop);
      root.removeEventListener('pointercancel', stop);
      onScrub(false);
    };
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerup', stop);
    root.addEventListener('pointercancel', stop);
  });

  for (const [edge, handle] of Object.entries(handles)) {
    handle.addEventListener('keydown', (event) => {
      const step = { ArrowLeft: -frameStep, ArrowRight: frameStep, PageDown: -1, PageUp: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      onEdge(edge, clip[edge] + step);
    });
  }

  return {
    reset(newClip, frame) {
      clip = newClip;
      frameStep = frame;
      frames.replaceChildren(...Array.from({ length: THUMBNAIL_COUNT }, () => document.createElement('canvas')));
    },
    setThumbnail(index, canvas) {
      frames.children[index].replaceWith(canvas);
    },
    setClip(newClip) {
      clip = newClip;
      for (const [edge, handle] of Object.entries(handles)) {
        root.style.setProperty(`--${edge}`, clip[edge] / clip.duration);
        handle.setAttribute('aria-valuemax', clip.duration.toFixed(2));
        handle.setAttribute('aria-valuenow', clip[edge].toFixed(2));
        handle.setAttribute('aria-valuetext', formatTime(clip[edge]));
      }
    },
    setPosition(time) {
      root.style.setProperty('--position', clampToClip(clip, time) / clip.duration);
    },
  };
}
