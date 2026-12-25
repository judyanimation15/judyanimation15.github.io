(function () {
'use strict';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

const EMPTY_TEXT = 'Данные не указаны';

function cleanKeys(o) {
  if (!o || typeof o !== 'object') return;
  const keys = Object.keys(o);
  const renames = [];
  for (const k of keys) {
    const t = k.trim();
    if (t !== k) renames.push([k, t]);
    if (typeof o[k] === 'string') o[k] = o[k].trim();
    else if (Array.isArray(o[k])) o[k] = o[k].map(x => typeof x === 'string' ? x.trim() : x);
    else if (o[k] && typeof o[k] === 'object') cleanKeys(o[k]);
  }
  for (const [oldK, newK] of renames) { o[newK] = o[oldK]; delete o[oldK]; }
}

const themeBtn = document.querySelector('.theme-toggle');
function applyTheme(t) {
  document.body.classList.toggle('light', t === 'light');
  themeBtn?.setAttribute('aria-label', t === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему');
}
const savedTheme = localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
applyTheme(savedTheme);
themeBtn?.addEventListener('click', () => {
  const next = document.body.classList.contains('light') ? 'dark' : 'light';
  localStorage.setItem('theme', next);
  applyTheme(next);
});

const burger = document.querySelector('.burger');
const navLinks = document.querySelector('.nav-links');
burger?.addEventListener('click', () => { burger.classList.toggle('open'); navLinks?.classList.toggle('open'); });
document.querySelectorAll('.nav-links a').forEach(a => a.addEventListener('click', () => { burger?.classList.remove('open'); navLinks?.classList.remove('open'); }));

const params = new URLSearchParams(location.search);
const id = params.get('id');
const from = params.get('from'); // 'remasters' | 'library' | null
const root = document.getElementById('movie-content');

function getBackUrl(movie) {
  if (from === 'library')   return 'index.html#library';
  if (from === 'remasters') return 'index.html#remasters';
  return movie && movie.remaster ? 'index.html#remasters' : 'index.html#library';
}
function getBackLabel(movie) {
  if (from === 'library')   return 'К библиотеке';
  if (from === 'remasters') return 'К ремастерам';
  return movie && movie.remaster ? 'К ремастерам' : 'К библиотеке';
}

function loadAndRenderMovie() {
  if (!id) { showNotFound(null); return; }
  if (typeof libraryData === 'undefined' || !Array.isArray(libraryData)) {
    console.error('libraryData не найден. Подключён ли data/library.js?');
    showNotFound(null);
    return;
  }
  libraryData.forEach(cleanKeys);

  const movie = libraryData.find(m => m.id === id);
  if (!movie) { showNotFound(null); return; }

  movie.title = String(movie.title ?? '').trim();
  movie.titleRu = String(movie.titleRu ?? '').trim();
  movie.year = String(movie.year ?? '').trim();
  movie.description = String(movie.description ?? '').trim();
  movie.country = (movie.country || []).map(c => String(c).trim());
  movie.genres = (movie.genres || []).map(g => String(g).trim());
  movie.director = (movie.director || []).map(d => String(d).trim());
  movie.actors = (movie.actors || []).map(a => String(a).trim());
  if (movie.rutracker) movie.rutracker = String(movie.rutracker).trim();
  if (movie.nnmclub) movie.nnmclub = String(movie.nnmclub).trim();
  movie.poster = String(movie.poster ?? '').trim();
  movie.screenshots = (movie.screenshots || []).map(s => String(s).trim());
  movie.remaster = Boolean(movie.remaster);

  renderMovie(movie);
}

function showNotFound(movie) {
  const backUrl = getBackUrl(movie);
  const backLabel = getBackLabel(movie);
  root.innerHTML = `<div class="stub-card">
  <div class="stub-icon"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></div>
  <h2>Фильм не найден</h2>
  <p>Возможно, он был удалён или ссылка устарела.</p>
  <a class="btn btn-more" href="${backUrl}" style="margin-top:18px;display:inline-flex">← ${backLabel}</a>
</div>`;
  document.title = 'Фильм не найден — pixarincparr';
}

// Возвращает очищенное значение или «Данные не указаны»
function valOrEmpty(value) {
  const str = String(value ?? '').trim();
  return str ? esc(str) : EMPTY_TEXT;
}

// Определяет HDR / SDR или «Данные не указаны», если данных по видео нет
function getDynamicRange(video) {
  if (typeof video.hdr === 'string' && video.hdr.trim()) {
    return esc(video.hdr.trim());
  }
  if (video.hdr === false || video.hdr === null) {
    return 'SDR';
  }
  const hasOtherVideo = Boolean(
    String(video.resolution ?? '').trim() ||
    String(video.codec ?? '').trim() ||
    String(video.bitrate ?? '').trim()
  );
  return hasOtherVideo ? 'SDR' : EMPTY_TEXT;
}

// Приводит любую аудиодорожку к объекту
function normalizeAudio(track) {
  if (Array.isArray(track)) {
    const [codec, bitrate, channels, dubType, dubStudio, language] = track;
    return { codec, bitrate, channels, dubType, dubStudio, language };
  }
  return (track && typeof track === 'object') ? track : {};
}

// Форматирует битрейт: если число — добавляет " kbps"
function formatBitrate(value) {
  if (value === null || value === undefined || String(value).trim() === '') return '';
  const s = String(value).trim();
  return /^\d+$/.test(s) ? `${s} kbps` : s;
}

// Возвращает HTML для одной аудиодорожки с заголовком «Аудио N:»
function renderAudioTrack(track, index) {
  const t = normalizeAudio(track);
  const studioLine = t.dubStudio
    ? `<p><strong>Студия:</strong> ${valOrEmpty(t.dubStudio)}</p>`
    : '';
  return `
    <div class="audio-track">
      <p class="audio-track-title"><strong>Аудио ${index + 1}:</strong></p>
      <p><strong>Кодек:</strong> ${valOrEmpty(t.codec)}</p>
      <p><strong>Битрейт:</strong> ${valOrEmpty(formatBitrate(t.bitrate))}</p>
      <p><strong>Каналов:</strong> ${valOrEmpty(t.channels)}</p>
      <p><strong>Тип дубляжа:</strong> ${valOrEmpty(t.dubType)}</p>
      <p><strong>Язык:</strong> ${valOrEmpty(t.language)}</p>
      ${studioLine}
    </div>
  `;
}

function renderMovie(movie) {
  document.title = `${movie.titleRu} (${movie.year}) — pixarincparr`;
  const setMeta = (name, content, prop = false) => {
    let el = document.querySelector(prop ? `meta[property="${name}"]` : `meta[name="${name}"]`);
    if (!el) { el = document.createElement('meta'); if (prop) el.setAttribute('property', name); else el.setAttribute('name', name); document.head.appendChild(el); }
    el.setAttribute('content', content);
  };
  const plainDesc = (movie.description || '').replace(/\s+/g, ' ').trim();
  setMeta('description', plainDesc.slice(0, 160));
  setMeta('og:title', `${movie.titleRu} (${movie.year})`, true);
  setMeta('og:description', plainDesc.slice(0, 160), true);
  setMeta('og:image', movie.poster, true);

  const hasTrackers = Boolean(movie.rutracker || movie.nnmclub);
  let trackersHTML = '';

  if (hasTrackers) {
    trackersHTML = `<div class="movie-trackers">${movie.rutracker ? `<a class="btn btn-tracker" href="${esc(movie.rutracker)}" target="_blank" rel="noopener">rutracker</a>` : ''}${movie.nnmclub ? `<a class="btn btn-tracker" href="${esc(movie.nnmclub)}" target="_blank" rel="noopener">nnmclub</a>` : ''}</div>`;
  } else if (from === 'remasters') {
    trackersHTML = `<div class="movie-trackers"><span class="soon-release soon-release-page"><span class="soon-dot"></span> Скоро релиз — трекеры будут добавлены позже</span></div>`;
  }

  const descHtml = (movie.description || '')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0)
    .map(line => `<p class="desc movie-desc">${esc(line)}</p>`)
    .join('');

  const video = (movie.video && typeof movie.video === 'object') ? movie.video : {};
  const audioList = Array.isArray(movie.audio) ? movie.audio : [];

  // remaster === true → все дорожки; иначе → только первая
  const audioToShow = movie.remaster ? audioList : audioList.slice(0, 1);

  //console.log(movie);

  const audioHTML = audioToShow.length
    ? audioToShow.map((track, i) => renderAudioTrack(track, i)).join('')
    : `<p>${EMPTY_TEXT}</p>`;

  root.innerHTML = `
    <div class="movie-hero">
      <div class="movie-poster"><img src="${esc(movie.poster)}" alt="Постер: ${esc(movie.titleRu)}" loading="eager"></div>
      <div>
        <h1 class="movie-title">${esc(movie.titleRu)}</h1>
        <div class="movie-title-ru">${esc(movie.title)}</div>
        <div class="movie-meta">
          <span class="remaster-tag year">${esc(movie.year)}</span>
          ${movie.country.map(c => `<span class="remaster-tag">${esc(c)}</span>`).join('')}
          ${movie.genres.map(g => `<span class="remaster-tag">${esc(g)}</span>`).join('')}
        </div>
        ${descHtml}
        ${trackersHTML}
        <p class="movie-warning">Нужен файл? <a href="index.html#contacts">Напиши мне!</a></p>
      </div>
    </div>

    <details class="movie-details">
    <summary>Технические данные</summary>
    <div class="movie-details-content">
      <div class="video-block">
        <p class="video-block-title"><strong>Видео</strong></p>
        <p><strong>Разрешение:</strong> ${valOrEmpty(video.resolution)}</p>
        <p><strong>Динамический диапазон:</strong> ${getDynamicRange(video)}</p>
        <p><strong>Кодек:</strong> ${valOrEmpty(video.codec)}</p>
        <p><strong>Битрейт:</strong> ${valOrEmpty(video.bitrate)}</p>
      </div>
      <div>
        <h3>Аудио</h3>
        ${audioHTML}
      </div>
    </div>
  </details>

    <p class="movie-director"><span>Режиссёр:</span> ${movie.director.length ? movie.director.map(esc).join(', ') : EMPTY_TEXT}</p>
    <p class="movie-actors"><span>В ролях:</span> ${movie.actors.length ? movie.actors.map(esc).join(', ') : EMPTY_TEXT}</p>
    
    ${movie.screenshots?.length ? `
      <h2 class="movie-shots-title">Кадры из фильма</h2>
      <div class="movie-shots">
        ${movie.screenshots.map((s, i) => `<a class="movie-shot" href="${esc(s)}" target="_blank" rel="noopener"><img src="${esc(s)}" alt="Кадр ${i + 1} — ${esc(movie.titleRu)}" loading="lazy" decoding="async"></a>`).join('')}
      </div>
    ` : ''}
  `;

  const backLink = document.querySelector('.movie-back');
  if (backLink) {
    backLink.setAttribute('href', getBackUrl(movie));
    const label = backLink.querySelector('span');
    if (label) label.textContent = getBackLabel(movie);
  }
}

loadAndRenderMovie();
})();