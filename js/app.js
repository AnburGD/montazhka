import { clampToClip, clipLength, formatTime, isTrimmed, moveEdge, previewTime, wholeClip } from './clip.js';
import { UnsupportedVideoError, clearStorage, readThumbnails, readVideo, trimVideo } from './media.js';
import { THUMBNAIL_COUNT, createTimeline } from './timeline.js';

const $ = (id) => document.getElementById(id);
const editor = $('editor');
const player = $('player');
const edgeButtons = [...document.querySelectorAll('.edge')];

const WELCOME_TEXT = $('welcome-text').textContent;
const OPEN_FAILED = 'Это видео не открылось. Возможно, файл повреждён или браузер не знает такой формат. Попробуй другое.';

/** Открытое видео: { file, input, track, duration, frame, url }. */
let video = null;
let clip = null;
let activeEdge = 'start';
let position = 0;
let result = null;

const timeline = createTimeline($('timeline'), {
  onEdge: setEdge,
  onSeek: seek,
  onScrub: (active) => active && player.pause(),
});

// ---------- Открытие и закрытие ----------

$('pick').addEventListener('click', () => $('file').click());

$('file').addEventListener('change', async ({ target }) => {
  const [file] = target.files;
  target.value = ''; // Чтобы то же видео можно было выбрать ещё раз.
  if (file) await open(file);
});

async function open(file) {
  $('pick').disabled = true;
  $('pick').textContent = 'Открываю…';
  try {
    video = { ...(await readVideo(file)), url: URL.createObjectURL(file) };
    await loadIntoPlayer(video.url);
  } catch (error) {
    console.error(error);
    unload();
    showWelcome(OPEN_FAILED);
    return;
  }
  clip = wholeClip(video.duration);
  activeEdge = 'start';
  timeline.reset(clip, video.frame);
  $('welcome').hidden = true;
  editor.hidden = false;
  render();
  seek(0);
  // Кнопка «назад» должна закрывать видео, а не всё приложение.
  history.pushState({ editing: true }, '');
  fillThumbnails(video);
}

function loadIntoPlayer(url) {
  return new Promise((resolve, reject) => {
    player.onloadeddata = resolve;
    player.onerror = () => reject(player.error);
    player.src = url;
    player.load();
  });
}

async function fillThumbnails(source) {
  const { width, height } = document.querySelector('.strip').getBoundingClientRect();
  const scale = Math.min(devicePixelRatio, 2);
  const size = [Math.ceil((width / THUMBNAIL_COUNT) * scale), Math.ceil(height * scale)];
  try {
    let index = 0;
    for await (const image of readThumbnails(source, THUMBNAIL_COUNT, ...size)) {
      if (video !== source) return;
      if (image) timeline.setThumbnail(index, image);
      index += 1;
    }
  } catch (error) {
    // Без картинок лента всё равно работает.
    console.warn(error);
  }
}

function unload() {
  if (!video) return;
  player.onerror = null;
  player.removeAttribute('src');
  player.load();
  URL.revokeObjectURL(video.url);
  video.input.dispose();
  video = null;
}

function showWelcome(text = WELCOME_TEXT) {
  editor.hidden = true;
  $('welcome').hidden = false;
  $('pick').disabled = false;
  $('pick').textContent = 'Выбрать видео';
  $('welcome-text').textContent = text;
  $('welcome-text').classList.toggle('warning', text !== WELCOME_TEXT);
}

$('close').addEventListener('click', () => history.back());

window.addEventListener('popstate', () => {
  if (!video) return;
  if (!isTrimmed(clip) && !document.querySelector('dialog[open]')) {
    closeEditor();
    return;
  }
  // Остаёмся в редакторе, пока человек не подтвердит.
  history.pushState({ editing: true }, '');
  if (!document.querySelector('dialog[open]')) $('discard-dialog').showModal();
});

$('discard-dialog').addEventListener('close', ({ target }) => {
  const confirmed = target.returnValue === 'close';
  target.returnValue = '';
  if (!confirmed) return;
  closeEditor();
  history.back();
});

function closeEditor() {
  unload();
  showWelcome();
}

// ---------- Плеер ----------

$('play').addEventListener('click', () => {
  if (!player.paused) {
    player.pause();
    return;
  }
  if (position >= clip.end - video.frame) seek(clip.start);
  player.play().catch(() => {}); // Прервали паузой раньше, чем началось.
});

player.addEventListener('play', () => {
  editor.classList.add('playing');
  $('play').setAttribute('aria-label', 'Пауза');
  requestAnimationFrame(followPlayback);
});

player.addEventListener('pause', () => {
  editor.classList.remove('playing');
  $('play').setAttribute('aria-label', 'Смотреть');
});

player.addEventListener('ended', () => seek(clip.end));

function followPlayback() {
  if (player.paused || !video) return;
  if (player.currentTime >= clip.end) {
    player.pause();
    seek(clip.end);
    return;
  }
  if (!player.seeking) showPosition(player.currentTime);
  requestAnimationFrame(followPlayback);
}

function showPosition(time) {
  position = clampToClip(clip, time);
  $('position').textContent = formatTime(position);
  timeline.setPosition(position);
}

function seek(time) {
  showPosition(time);
  requestFrame(previewTime(clip, position));
}

// Пока плеер ищет кадр, палец успевает уйти дальше: промежуточные запросы
// выбрасываем и показываем сразу последний.
let nextFrame = null;

function requestFrame(time) {
  if (player.seeking) nextFrame = time;
  else player.currentTime = time;
}

player.addEventListener('seeked', () => {
  if (nextFrame === null) return;
  player.currentTime = nextFrame;
  nextFrame = null;
});

// ---------- Обрезка ----------

function setEdge(edge, time) {
  player.pause();
  activeEdge = edge;
  clip = moveEdge(clip, edge, time);
  render();
  seek(clip[edge]);
}

for (const button of edgeButtons) {
  button.addEventListener('click', () => setEdge(button.dataset.edge, clip[button.dataset.edge]));
}

document.querySelector('.nudges').addEventListener('click', ({ target }) => {
  const { seconds, frames } = target.dataset;
  if (seconds) setEdge(activeEdge, clip[activeEdge] + Number(seconds));
  if (frames) setEdge(activeEdge, clip[activeEdge] + frames * video.frame);
});

function render() {
  timeline.setClip(clip);
  $('length').textContent = formatTime(clipLength(clip));
  $('save').disabled = !isTrimmed(clip);
  for (const button of edgeButtons) {
    button.setAttribute('aria-pressed', button.dataset.edge === activeEdge);
    button.querySelector('.time').textContent = formatTime(clip[button.dataset.edge]);
  }
}

// ---------- Сохранение ----------

let running = null;

$('save').addEventListener('click', async () => {
  player.pause();
  releaseResult();
  running = new AbortController();
  const { signal } = running;
  showProgress(0);
  $('progress-dialog').showModal();
  // Погасший экран остановил бы работу на полпути.
  const wakeLock = await navigator.wakeLock?.request('screen').catch(() => null);
  try {
    const trimmed = await trimVideo(video, clip, { onProgress: showProgress, signal });
    $('progress-dialog').close();
    showResult(trimmed);
  } catch (error) {
    $('progress-dialog').close();
    if (!signal.aborted) showError(error);
  } finally {
    wakeLock?.release();
  }
});

function showProgress(value) {
  $('progress').value = value;
  $('percent').textContent = `${Math.floor(value * 100)}%`;
}

$('cancel').addEventListener('click', () => running.abort());
$('progress-dialog').addEventListener('cancel', (event) => event.preventDefault());

function showResult({ file, lostAudio }) {
  result = { file, url: URL.createObjectURL(file) };
  const megabytes = (file.size / 1e6).toLocaleString('ru', { maximumFractionDigits: 1 });
  $('done-text').textContent = `${file.name}, ${megabytes} МБ`;
  $('lost-audio').hidden = !lostAudio;
  $('download').href = result.url;
  $('download').download = file.name;
  $('share').hidden = !navigator.canShare?.({ files: [file] });
  $('done-dialog').showModal();
}

$('share').addEventListener('click', () => {
  navigator.share({ files: [result.file] }).catch(() => {}); // Передумал делиться.
});

$('back').addEventListener('click', () => $('done-dialog').close());

function releaseResult() {
  if (result) URL.revokeObjectURL(result.url);
  result = null;
}

function showError(error) {
  console.error(error);
  $('error-text').textContent = errorText(error);
  $('error-dialog').showModal();
}

function errorText(error) {
  if (error instanceof UnsupportedVideoError) {
    return `Браузер не умеет перекодировать это видео. Обнови Chrome или попробуй другой файл. Причина: ${error.message}`;
  }
  if (error.name === 'QuotaExceededError') return 'Не хватает свободного места. Освободи память и попробуй ещё раз.';
  return `Попробуй ещё раз. Если повторится, вот код ошибки: ${error.name}: ${error.message}`;
}

// ---------- Установка на телефон ----------

let installPrompt = null;

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  $('install').hidden = false;
});

$('install').addEventListener('click', () => {
  $('install').hidden = true;
  installPrompt.prompt();
});

navigator.serviceWorker?.register('sw.js');
clearStorage();
