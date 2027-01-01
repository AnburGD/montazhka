// Чтение и обрезка видео. Всё происходит в браузере, файл никуда не отправляется.
import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSink,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  StreamTarget,
} from '../vendor/mediabunny.min.mjs';
import { trimmedName } from './clip.js';

const RESULT_FILE = 'result.mp4';

/** Видео нельзя сохранить: браузер не умеет читать или записывать его формат. */
export class UnsupportedVideoError extends Error {}

/** Бросает ошибку, если это не видео. */
export async function readVideo(file) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new UnsupportedVideoError('no video track');
  const duration = await input.computeDuration();
  const { averagePacketRate: fps } = await track.computePacketStats(200);
  const frame = Number.isFinite(fps) && fps > 0 ? Math.min(1 / fps, 0.1) : 1 / 30;
  return { file, input, track, duration, frame };
}

/** Кадры для ленты, по одному из середины каждого из `count` равных отрезков. */
export async function* readThumbnails({ track, duration }, count, width, height) {
  const sink = new CanvasSink(track, { width, height, fit: 'cover' });
  const times = Array.from({ length: count }, (_, i) => (duration * (i + 0.5)) / count);
  for await (const frame of sink.canvasesAtTimestamps(times)) yield frame?.canvas;
}

/**
 * Вырезает кусок в новый MP4. Если сдвинут только конец, видео копируется без потерь.
 * Если сдвинуто начало, оно перекодируется: иначе резать можно было бы лишь по ключевым кадрам.
 */
export async function trimVideo({ file, input }, clip, { onProgress, signal }) {
  const storage = await openStorage();
  const output = new Output({ format: new Mp4OutputFormat(), target: storage.target });
  try {
    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      ...conversionOptions(file, clip),
      showWarnings: false,
    });
    const lost = conversion.discardedTracks.filter(({ reason }) => !reason.startsWith('max_track_count'));
    if (!conversion.isValid || lost.some(({ track }) => track.type === 'video')) {
      throw new UnsupportedVideoError(lost.map(({ reason }) => reason).join(', '));
    }
    conversion.onProgress = onProgress;
    signal.throwIfAborted();
    signal.addEventListener('abort', () => conversion.cancel(), { once: true });
    await conversion.execute();

    const result = await storage.read();
    return {
      file: new File([result], trimmedName(file.name), { type: 'video/mp4' }),
      duration: await measure(result),
      lostAudio: lost.some(({ track }) => track.type === 'audio'),
    };
  } catch (error) {
    await output.cancel();
    throw error;
  }
}

/** Длина готового файла. От выставленной может отличаться на кадр: видео нельзя разрезать посреди кадра. */
async function measure(blob) {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    return await input.computeDuration();
  } finally {
    input.dispose();
  }
}

function conversionOptions(file, clip) {
  const trim = clip.end < clip.duration ? { end: clip.end } : {};
  if (clip.start === 0) return { trim };
  // Битрейт исходника сохраняет качество. Без сдвига начала его задавать нельзя:
  // любая настройка качества заставляет перекодировать.
  const bitrate = Math.round((file.size * 8) / clip.duration);
  return { trim: { ...trim, start: clip.start }, video: { quality: new Quality({ bitrate }) } };
}

/** Пишем на диск, в личную папку сайта: большое видео может не поместиться в память телефона. */
async function openStorage() {
  try {
    const folder = await navigator.storage.getDirectory();
    const handle = await folder.getFileHandle(RESULT_FILE, { create: true });
    const target = new StreamTarget(await handle.createWritable(), { chunked: true });
    return { target, read: () => handle.getFile() };
  } catch {
    const target = new BufferTarget();
    return { target, read: () => new Blob([target.buffer]) };
  }
}

/** Убирает прошлый результат, чтобы он не занимал место. */
export async function clearStorage() {
  try {
    const folder = await navigator.storage.getDirectory();
    await folder.removeEntry(RESULT_FILE);
  } catch {
    // Хранилища нет или удалять нечего.
  }
}
