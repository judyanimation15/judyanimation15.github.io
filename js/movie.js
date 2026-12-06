(function () {
'use strict';

// ---------- Утилиты ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

// ---------- Тема ----------
const themeBtn = document.querySelector('.theme-toggle');
function applyTheme(t) {
  document.body.classList.toggle('light', t === 'light');
  themeBtn?.setAttribute('aria-label', t === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему');
}
const savedTheme = localStorage.getItem('theme') ||
  (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
applyTheme(savedTheme);
themeBtn?.addEventListener('click', () => {
  const next = document.body.classList.contains('light') ? 'dark' : 'light';
  localStorage.setItem('theme', next);
  applyTheme(next);
});

// ---------- Бургер ----------
const burger = document.querySelector('.burger');
const navLinks = document.querySelector('.nav-links');
burger?.addEventListener('click', () => {
  burger.classList.toggle('open');
  navLinks?.classList.toggle('open');
});

// ---------- Работа с путями ----------
function getBaseDir(jsonPath) {
  const parts = jsonPath.split('/');
  parts.pop();
  return parts.join('/') + '/';
}

function resolvePath(base, filename) {
  if (!filename) return '';
  if (filename.includes('/')) return filename;
  return base + filename;
}

// Поиск пути к JSON по id фильма
// id "A-Bugs-Life" → файл "A_Bugs_Life.json"
function findMoviePath(paths, id) {
  const norm = s => s.toLowerCase().replace(/[-\s]/g, '_');
  const target = norm(id);
  return paths.find(path => {
    const fileName = path.split('/').pop().replace('.json', '');
    return norm(fileName) === target;
  });
}

// ---------- Рендер фильма ----------
const params = new URLSearchParams(location.search);
const id = params.get('id');
const root = document.getElementById('movie-content');

async function loadAndRenderMovie() {
  if (!id) {
    showNotFound();
    return;
  }

  try {
    const indexRes = await fetch('remasters/index.json');
    if (!indexRes.ok) throw new Error('Не удалось загрузить index.json');
    const paths = await indexRes.json();

    const moviePath = findMoviePath(paths, id);
    if (!moviePath) {
      showNotFound();
      return;
    }

    const movieRes = await fetch(moviePath);
    if (!movieRes.ok) throw new Error(`Не удалось загрузить ${moviePath}`);
    const movie = await movieRes.json();
    const base = getBaseDir(moviePath);

    // Очистка пробелов
    movie.id = movie.id.trim();
    movie.title = movie.title.trim();
    movie.titleRu = movie.titleRu.trim();
    movie.year = movie.year.trim();
    movie.description = movie.description.trim();
    movie.country = movie.country.map(c => c.trim());
    movie.genres = movie.genres.map(g => g.trim());
    movie.director = movie.director.map(d => d.trim());
    movie.actors = movie.actors.map(a => a.trim());
    if (movie.rutracker) movie.rutracker = movie.rutracker.trim();
    if (movie.nnmclub) movie.nnmclub = movie.nnmclub.trim();

    // Склейка путей к картинкам
    movie.poster = resolvePath(base, movie.poster.trim());
    movie.screenshots = movie.screenshots.map(s => resolvePath(base, s.trim()));

    renderMovie(movie);

  } catch (err) {
    console.error('Ошибка загрузки фильма:', err);
    showNotFound();
  }
}

function showNotFound() {
  root.innerHTML = `<div class="stub-card">
    <div class="stub-icon">
      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
    </div>
    <h2>Фильм не найден</h2>
    <p>Возможно, он был удалён или ссылка устарела.</p>
    <a class="btn btn-more" href="index.html#remasters" style="margin-top:18px;display:inline-flex">← Вернуться в каталог</a>
  </div>`;
  document.title = 'Фильм не найден — pixarincparr';
}

function renderMovie(movie) {
  document.title = `${movie.titleRu} (${movie.year}) — pixarincparr`;
  const setMeta = (name, content, prop = false) => {
    let el = document.querySelector(prop ? `meta[property="${name}"]` : `meta[name="${name}"]`);
    if (!el) {
      el = document.createElement('meta');
      if (prop) el.setAttribute('property', name); else el.setAttribute('name', name);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };
  setMeta('description', movie.description.slice(0, 160));
  setMeta('og:title',       `${movie.titleRu} (${movie.year})`, true);
  setMeta('og:description', movie.description.slice(0, 160),    true);
  setMeta('og:image',       movie.poster,                       true);

  const hasTrackers = Boolean(movie.rutracker || movie.nnmclub);
  const trackersHTML = hasTrackers
    ? `<div class="movie-trackers">
        ${movie.rutracker ? `<a class="btn btn-tracker" href="${esc(movie.rutracker)}" target="_blank" rel="noopener">rutracker</a>` : ''}
        ${movie.nnmclub   ? `<a class="btn btn-tracker" href="${esc(movie.nnmclub)}" target="_blank" rel="noopener">nnmclub</a>`   : ''}
      </div>`
    : `<div class="movie-trackers">
        <span class="soon-release soon-release-page">
          <span class="soon-dot"></span> Скоро релиз — трекеры будут добавлены позже
        </span>
      </div>`;

  root.innerHTML = `
    <div class="movie-hero">
      <div class="movie-poster">
        <img src="${esc(movie.poster)}" alt="Постер: ${esc(movie.titleRu)}" loading="eager">
      </div>
      <div>
        <h1 class="movie-title">${esc(movie.titleRu)}</h1>
        <div class="movie-title-ru">${esc(movie.title)}</div>
        <div class="movie-meta">
          <span class="remaster-tag year">${esc(movie.year)}</span>
          ${movie.country.map(c => `<span class="remaster-tag">${esc(c)}</span>`).join('')}
          ${movie.genres.map(g => `<span class="remaster-tag">${esc(g)}</span>`).join('')}
        </div>
        <p class="movie-desc">${esc(movie.description)}</p>
        ${trackersHTML}
      </div>
    </div>
    <p class="movie-director"><span>Режиссёр:</span> ${movie.director.map(esc).join(', ')}</p>
    <p class="movie-actors"><span>В ролях:</span> ${movie.actors.map(esc).join(', ')}</p>
    ${movie.screenshots?.length ? `
      <h2 class="movie-shots-title">Кадры из фильма</h2>
      <div class="movie-shots">
        ${movie.screenshots.map((s, i) => `
          <a class="movie-shot" href="${esc(s)}" target="_blank" rel="noopener">
            <img src="${esc(s)}" alt="Кадр ${i + 1} — ${esc(movie.titleRu)}" loading="lazy" decoding="async">
          </a>
        `).join('')}
      </div>
    ` : ''}
  `;
}

loadAndRenderMovie();

})();