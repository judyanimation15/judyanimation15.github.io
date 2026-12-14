/* =====================================================
pixarincparr — главная логика сайта
Данные берутся из remasters/remasters.js (глобальный массив remastersData)
Новости — из remasters/news.js (глобальный массив newsData)
===================================================== */
(function () {
'use strict';

// ---------- УТИЛИТЫ ----------
const $  = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

const toastEl = $('#toast');
function toast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Скопировано ✓');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('Скопировано ✓'); }
    catch { toast('Не удалось скопировать'); }
    document.body.removeChild(ta);
  }
}

// ---------- ЗАГРУЗКА ДАННЫХ ИЗ remasters.js ----------
function loadMoviesData() {
  if (typeof remastersData === 'undefined' || !Array.isArray(remastersData)) {
    console.error('remastersData не найден. Подключён ли remasters/remasters.js?');
    if (emptyEl) {
      emptyEl.style.display = 'block';
      emptyEl.innerHTML = '<div class="remaster-empty-icon">⚠️</div><p>Не удалось загрузить каталог фильмов</p>';
    }
    return;
  }

  // Нормализация полей (убираем лишние пробелы)
  remastersData.forEach(movie => {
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
    movie.poster = movie.poster.trim();
    movie.screenshots = movie.screenshots.map(s => s.trim());
  });

  initFilters();
  initSort();
  applyFilters();
  updateFiltersBadge();
}

// ---------- ТЕМА ----------
const themeBtn = $('.theme-toggle');
function applyTheme(t) {
  document.body.classList.toggle('light', t === 'light');
  if (themeBtn) {
    themeBtn.setAttribute('aria-label', t === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему');
  }
}
const savedTheme = localStorage.getItem('theme') ||
  (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
applyTheme(savedTheme);
themeBtn?.addEventListener('click', () => {
  const next = document.body.classList.contains('light') ? 'dark' : 'light';
  localStorage.setItem('theme', next);
  applyTheme(next);
});

// ---------- БУРГЕР-МЕНЮ ----------
const burger = $('.burger');
const navLinks = $('.nav-links');
burger?.addEventListener('click', () => {
  burger.classList.toggle('open');
  navLinks?.classList.toggle('open');
});
$$('.nav-links a').forEach(a => a.addEventListener('click', () => {
  burger?.classList.remove('open');
  navLinks?.classList.remove('open');
}));

// ---------- SPA-НАВИГАЦИЯ ----------
const sections = {
  donate:    $('#section-donate'),
  remasters: $('#section-remasters'),
  news:      $('#section-news'),
  contacts:  $('#section-contacts'),
};
const navItems = $$('.nav-links a[data-section]');
function showSection(name) {
  Object.entries(sections).forEach(([k, el]) => {
    if (!el) return;
    el.classList.toggle('active', k === name);
  });
  navItems.forEach(a => {
    a.classList.toggle('active', a.dataset.section === name);
    if (a.classList.contains('active')) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function routeFromHash() {
  const hash = (location.hash || '#donate').replace('#', '');
  if (sections[hash]) showSection(hash);
  else showSection('donate');
}
window.addEventListener('hashchange', routeFromHash);

// ---------- ДОНАТ ----------
const bankBtns = $$('.bank-btn');
const requisites = $$('.requisites');
function selectBank(id) {
  bankBtns.forEach(b => b.classList.toggle('active', b.dataset.bank === id));
  requisites.forEach(r => r.classList.toggle('show', r.dataset.bank === id));
  if (id) localStorage.setItem('bank', id);
}
bankBtns.forEach(b => b.addEventListener('click', () => selectBank(b.dataset.bank)));
const savedBank = localStorage.getItem('bank');
if (savedBank && $(`.bank-btn[data-bank="${savedBank}"]`)) selectBank(savedBank);
else if (bankBtns[0]) selectBank(bankBtns[0].dataset.bank);

$$('.field-value:not(.placeholder)').forEach(f => {
  f.addEventListener('click', () => {
    const val = f.dataset.copy || f.textContent.trim();
    copyText(val);
  });
});

$$('.contact-item[data-copy]').forEach(c => {
  c.addEventListener('click', (e) => {
    if (c.tagName === 'A' && c.href.startsWith('http')) return;
    if (c.href?.startsWith('mailto:')) return;
    e.preventDefault();
    copyText(c.dataset.copy);
  });
});

// ---------- КАТАЛОГ РЕМЕЙКОВ ----------
const listEl   = $('.remaster-list');
const countNum = $('.count-num');
const emptyEl  = $('.remaster-empty');
const viewBtns = $$('.view-btn');

function hasTrackers(m) {
  return Boolean(m.rutracker || m.nnmclub);
}

function trackersBlock(m) {
  if (!hasTrackers(m)) {
    return `<span class="soon-release"><span class="soon-dot"></span>Скоро релиз</span>`;
  }
  const btns = [
    m.rutracker ? `<a class="btn btn-tracker" href="${esc(m.rutracker)}" target="_blank" rel="noopener">rutracker</a>` : '',
    m.nnmclub   ? `<a class="btn btn-tracker" href="${esc(m.nnmclub)}" target="_blank" rel="noopener">nnmclub</a>`   : '',
  ].filter(Boolean).join('');
  return btns;
}

function cardHTML(m) {
  return `<article class="remaster-card" data-id="${esc(m.id)}">
    <a class="remaster-poster" href="movie.html?id=${encodeURIComponent(m.id)}">
      <img src="${esc(m.poster)}" alt="Постер: ${esc(m.titleRu)}" loading="lazy" decoding="async">
    </a>
    <div class="remaster-info">
      <h3 class="remaster-title">
        <a href="movie.html?id=${encodeURIComponent(m.id)}">${esc(m.titleRu)}</a>
      </h3>
      <div class="remaster-title-ru">${esc(m.title)}</div>
      <div class="remaster-meta">
        <span class="remaster-tag year">${esc(m.year)}</span>
        ${m.genres.map(g => `<span class="remaster-tag">${esc(g)}</span>`).join('')}
      </div>
      <p class="remaster-desc">${esc(m.description)}</p>
      <div class="remaster-actions">
        <a class="btn btn-more" href="movie.html?id=${encodeURIComponent(m.id)}">Подробнее</a>
        ${trackersBlock(m)}
      </div>
    </div>
  </article>`;
}

function render(list) {
  if (!listEl) return;
  if (list.length === 0) {
    listEl.innerHTML = '';
    if (emptyEl) emptyEl.style.display = 'block';
  } else {
    if (emptyEl) emptyEl.style.display = 'none';
    listEl.innerHTML = list.map(cardHTML).join('');
  }
  if (countNum) countNum.textContent = list.length;
}

listEl?.addEventListener('click', (e) => {
  if (e.target.closest('.btn') || e.target.closest('a')) return;
  const card = e.target.closest('.remaster-card');
  if (card && card.dataset.id) {
    location.href = `movie.html?id=${encodeURIComponent(card.dataset.id)}`;
  }
});

// ---------- КАСТОМНЫЕ DROPDOWN ----------
function fillCustomSelect(filterName, values, placeholder) {
  const wrapper = document.querySelector(`.custom-select[data-filter="${filterName}"]`);
  if (!wrapper) return;
  const optionsEl = wrapper.querySelector('.custom-select-options');
  const trigger = wrapper.querySelector('.custom-select-trigger');
  const valueEl = wrapper.querySelector('.custom-select-value');

  optionsEl.innerHTML = '';

  const unique = [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));

  const allOpt = document.createElement('div');
  allOpt.className = 'custom-option placeholder-opt selected';
  allOpt.dataset.value = '';
  allOpt.textContent = placeholder;
  optionsEl.appendChild(allOpt);

  unique.forEach(v => {
    const opt = document.createElement('div');
    opt.className = 'custom-option';
    opt.dataset.value = v;
    opt.textContent = v;
    optionsEl.appendChild(opt);
  });

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('.custom-select.open').forEach(s => {
      if (s !== wrapper) s.classList.remove('open');
    });
    wrapper.classList.toggle('open');
  });

  optionsEl.addEventListener('click', (e) => {
    const opt = e.target.closest('.custom-option');
    if (!opt) return;
    e.stopPropagation();
    optionsEl.querySelectorAll('.custom-option').forEach(o => o.classList.remove('selected'));
    opt.classList.add('selected');
    valueEl.textContent = opt.textContent;
    valueEl.classList.toggle('placeholder', opt.dataset.value === '');
    wrapper.classList.remove('open');
    applyFilters();
  });
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.custom-select')) {
    document.querySelectorAll('.custom-select.open').forEach(s => s.classList.remove('open'));
  }
});

function getCustomSelectValue(filterName) {
  const wrapper = document.querySelector(`.custom-select[data-filter="${filterName}"]`);
  if (!wrapper) return '';
  const selected = wrapper.querySelector('.custom-option.selected');
  return selected ? selected.dataset.value : '';
}

function resetCustomSelect(filterName) {
  const wrapper = document.querySelector(`.custom-select[data-filter="${filterName}"]`);
  if (!wrapper) return;
  const options = wrapper.querySelectorAll('.custom-option');
  options.forEach(o => {
    if (o.dataset.value === '') {
      o.classList.add('selected');
      wrapper.querySelector('.custom-select-value').textContent = o.textContent;
      wrapper.querySelector('.custom-select-value').classList.add('placeholder');
    } else {
      o.classList.remove('selected');
    }
  });
}

// =====================================================
// СОРТИРОВКА
// =====================================================
const SORT_OPTIONS = [
  { value: 'default',    label: 'По умолчанию' },
  { value: 'title-asc',  label: 'Название А→Я' },
  { value: 'title-desc', label: 'Название Я→А' },
  { value: 'year-desc',  label: 'Год: новые' },
  { value: 'year-asc',   label: 'Год: старые' },
];

let currentSort = localStorage.getItem('sort') || 'default';
if (!SORT_OPTIONS.some(o => o.value === currentSort)) {
  currentSort = 'default';
  localStorage.setItem('sort', currentSort);
}

function initSort() {
  const wrapper = document.querySelector('.custom-select[data-sort="sort"]');
  if (!wrapper) return;

  const optionsEl = wrapper.querySelector('.custom-select-options');
  const trigger   = wrapper.querySelector('.custom-select-trigger');
  const valueEl   = wrapper.querySelector('.custom-select-value');

  optionsEl.innerHTML = '';

  SORT_OPTIONS.forEach(opt => {
    const el = document.createElement('div');
    el.className = 'custom-option' + (opt.value === currentSort ? ' selected' : '');
    el.dataset.value = opt.value;
    el.textContent = opt.label;
    optionsEl.appendChild(el);
  });

  const current = SORT_OPTIONS.find(o => o.value === currentSort) || SORT_OPTIONS[0];
  valueEl.textContent = current.label;

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('.custom-select.open').forEach(s => {
      if (s !== wrapper) s.classList.remove('open');
    });
    wrapper.classList.toggle('open');
  });

  optionsEl.addEventListener('click', (e) => {
    const opt = e.target.closest('.custom-option');
    if (!opt) return;
    e.stopPropagation();
    optionsEl.querySelectorAll('.custom-option').forEach(o => o.classList.remove('selected'));
    opt.classList.add('selected');
    valueEl.textContent = opt.textContent;
    currentSort = opt.dataset.value;
    localStorage.setItem('sort', currentSort);
    wrapper.classList.remove('open');
    applyFilters();
  });
}

function sortList(list) {
  const arr = [...list];
  switch (currentSort) {
    case 'title-asc':
      return arr.sort((a, b) => a.titleRu.localeCompare(b.titleRu, 'ru'));
    case 'title-desc':
      return arr.sort((a, b) => b.titleRu.localeCompare(a.titleRu, 'ru'));
    case 'year-desc':
      return arr.sort((a, b) => b.year.localeCompare(a.year, 'ru'));
    case 'year-asc':
      return arr.sort((a, b) => a.year.localeCompare(b.year, 'ru'));
    default:
      return arr;
  }
}

function applyFilters() {
  const q       = ($('#f-search')?.value || '').toLowerCase().trim();
  const year    = getCustomSelectValue('year');
  const genre   = getCustomSelectValue('genre');
  const country = getCustomSelectValue('country');

  let filtered = remastersData.filter(m => {
    if (q && !(m.titleRu + ' ' + m.title).toLowerCase().includes(q)) return false;
    if (year    && m.year    !== year)    return false;
    if (genre   && !m.genres.includes(genre))    return false;
    if (country && !m.country.includes(country)) return false;
    return true;
  });

  filtered = sortList(filtered);

  render(filtered);
  updateFiltersBadge();
}

const filtersToggle = $('.filters-toggle');
const filtersBadge  = $('.filters-badge');

function updateFiltersBadge() {
  const active = [
    ($('#f-search')?.value || '').trim(),
    getCustomSelectValue('year'),
    getCustomSelectValue('genre'),
    getCustomSelectValue('country'),
  ].filter(Boolean).length;

  if (filtersBadge) {
    filtersBadge.textContent = active;
    filtersBadge.style.display = active ? 'inline-flex' : 'none';
  }
  filtersToggle?.classList.toggle('has-active', active > 0);
}

$('#f-search')?.addEventListener('input', applyFilters);
$('#filter-reset')?.addEventListener('click', () => {
  const searchEl = $('#f-search');
  if (searchEl) searchEl.value = '';
  resetCustomSelect('year');
  resetCustomSelect('genre');
  resetCustomSelect('country');
  applyFilters();
});

// ---------- ПАНЕЛЬ ФИЛЬТРОВ ----------
const filtersPanel = $('.filters-panel');
const filtersOverlay = $('.filters-overlay');

function openFilters() {
  filtersPanel?.classList.add('open');
  if (filtersOverlay) { filtersOverlay.hidden = false; filtersOverlay.classList.add('show'); }
}
function closeFilters() {
  filtersPanel?.classList.remove('open');
  if (filtersOverlay) { filtersOverlay.hidden = true; filtersOverlay.classList.remove('show'); }
}

filtersToggle?.addEventListener('click', openFilters);
$('.filters-close')?.addEventListener('click', closeFilters);
filtersOverlay?.addEventListener('click', closeFilters);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFilters(); });

// ---------- ИНИЦИАЛИЗАЦИЯ ФИЛЬТРОВ ----------
function initFilters() {
  fillCustomSelect('year',    remastersData.map(m => m.year),              'Все годы');
  fillCustomSelect('genre',   remastersData.flatMap(m => m.genres),        'Все жанры');
  fillCustomSelect('country', remastersData.flatMap(m => m.country),       'Все страны');
}

// ---------- ВИД (список / сетка) ----------
function setView(v) {
  if (!listEl) return;
  listEl.classList.toggle('view-grid', v === 'grid');
  viewBtns.forEach(b => b.classList.toggle('active', b.dataset.view === v));
  localStorage.setItem('view', v);
}
viewBtns.forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
setView(localStorage.getItem('view') || 'list');

// =====================================================
// НОВОСТИ
// =====================================================
const newsListEl    = $('#news-list');
const newsEmptyEl   = $('#news-empty');
const newsCountNum  = $('.news-count-num');

const NEWS_SORT_OPTIONS = [
  { value: 'date-desc', label: 'Сначала новые' },
  { value: 'date-asc',  label: 'Сначала старые' },
];

let newsSort = localStorage.getItem('newsSort') || 'date-desc';
if (!NEWS_SORT_OPTIONS.some(o => o.value === newsSort)) {
  newsSort = 'date-desc';
  localStorage.setItem('newsSort', newsSort);
}

function newsCardHTML(n) {
  const dateStr = new Date(n.date).toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric'
  });
  const imageBlock = n.image
    ? `<div class="news-image">
         <img src="remasters/${esc(n.image)}" alt="${esc(n.title)}" loading="lazy" decoding="async">
       </div>`
    : '';

  return `<article class="news-card${n.image ? ' has-image' : ''}" id="news-${esc(n.id)}">
    ${imageBlock}
    <div class="news-content">
      <div class="news-card-head">
        <time class="news-date" datetime="${esc(n.date)}">${esc(dateStr)}</time>
        ${n.tags?.length
          ? `<div class="news-tags">${n.tags.map(t => `<span class="news-tag">${esc(t)}</span>`).join('')}</div>`
          : ''}
      </div>
      <h3 class="news-title">${esc(n.title)}</h3>
      <p class="news-text">${esc(n.text)}</p>
      ${n.link
        ? `<a class="btn btn-more news-link" href="${esc(n.link)}">${esc(n.linkText || 'Подробнее')}</a>`
        : ''}
    </div>
  </article>`;
}

function getNewsFilterValue(name) {
  return getCustomSelectValue(name);
}

function resetNewsSelect(name) {
  resetCustomSelect(name);
}

function applyNewsFilters() {
  if (typeof newsData === 'undefined' || !Array.isArray(newsData)) {
    console.error('newsData не найден. Подключён ли remasters/news.js?');
    return;
  }

  const q     = ($('#nf-search')?.value || '').toLowerCase().trim();
  const tag   = getNewsFilterValue('news-tag');
  const year  = getNewsFilterValue('news-year');
  const month = getNewsFilterValue('news-month');

  let list = newsData.filter(n => {
    if (q && !((n.title + ' ' + n.text).toLowerCase().includes(q))) return false;
    if (tag && !(n.tags || []).includes(tag)) return false;
    if (year && n.date.slice(0, 4) !== year) return false;
    if (month && n.date.slice(5, 7) !== month) return false;
    return true;
  });

  const arr = [...list];
  switch (newsSort) {
    case 'date-asc':  arr.sort((a, b) => a.date.localeCompare(b.date)); break;
    case 'title-asc': arr.sort((a, b) => a.title.localeCompare(b.title, 'ru')); break;
    case 'title-desc':arr.sort((a, b) => b.title.localeCompare(a.title, 'ru')); break;
    default:          arr.sort((a, b) => b.date.localeCompare(a.date));
  }

  if (newsCountNum) newsCountNum.textContent = arr.length;

  if (arr.length === 0) {
    newsListEl.innerHTML = '';
    if (newsEmptyEl) newsEmptyEl.style.display = 'block';
  } else {
    if (newsEmptyEl) newsEmptyEl.style.display = 'none';
    newsListEl.innerHTML = arr.map(newsCardHTML).join('');
  }
  updateNewsFiltersBadge();
}

function updateNewsFiltersBadge() {
  const active = [
    ($('#nf-search')?.value || '').trim(),
    getNewsFilterValue('news-tag'),
    getNewsFilterValue('news-year'),
    getNewsFilterValue('news-month'),
  ].filter(Boolean).length;

  const badge = $('.news-filters-badge');
  const btn   = $('.news-filters-toggle');
  if (badge) {
    badge.textContent = active;
    badge.style.display = active ? 'inline-flex' : 'none';
  }
  btn?.classList.toggle('has-active', active > 0);
}

function fillNewsMonthSelect(monthNumbers) {
  const wrapper = document.querySelector('.custom-select[data-filter="news-month"]');
  if (!wrapper) return;
  const optionsEl = wrapper.querySelector('.custom-select-options');
  const trigger   = wrapper.querySelector('.custom-select-trigger');
  const valueEl   = wrapper.querySelector('.custom-select-value');
  optionsEl.innerHTML = '';

  const allOpt = document.createElement('div');
  allOpt.className = 'custom-option placeholder-opt selected';
  allOpt.dataset.value = '';
  allOpt.textContent = 'Все месяцы';
  optionsEl.appendChild(allOpt);

  monthNumbers.forEach(mn => {
    const label = MONTHS_RU[parseInt(mn, 10) - 1] || mn;
    const opt = document.createElement('div');
    opt.className = 'custom-option';
    opt.dataset.value = mn;
    opt.textContent = label;
    optionsEl.appendChild(opt);
  });

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('.custom-select.open').forEach(s => {
      if (s !== wrapper) s.classList.remove('open');
    });
    wrapper.classList.toggle('open');
  });
  optionsEl.addEventListener('click', (e) => {
    const opt = e.target.closest('.custom-option');
    if (!opt) return;
    e.stopPropagation();
    optionsEl.querySelectorAll('.custom-option').forEach(o => o.classList.remove('selected'));
    opt.classList.add('selected');
    valueEl.textContent = opt.textContent;
    valueEl.classList.toggle('placeholder', opt.dataset.value === '');
    wrapper.classList.remove('open');
    applyNewsFilters();
  });
}

function initNewsSelects() {
  if (typeof newsData === 'undefined' || !Array.isArray(newsData)) return;

  const tags   = [...new Set(newsData.flatMap(n => n.tags || []))].sort();
  const years  = [...new Set(newsData.map(n => n.date.slice(0, 4)))].sort();
  const months = [...new Set(newsData.map(n => n.date.slice(5, 7)))].sort();

  fillCustomSelect('news-tag',  tags,  'Все теги');
  fillCustomSelect('news-year', years, 'Все годы');
  fillNewsMonthSelect(months);

  const wrapper = document.querySelector('.custom-select[data-sort="news-sort"]');
  if (wrapper) {
    const optionsEl = wrapper.querySelector('.custom-select-options');
    const trigger   = wrapper.querySelector('.custom-select-trigger');
    const valueEl   = wrapper.querySelector('.custom-select-value');
    optionsEl.innerHTML = '';
    NEWS_SORT_OPTIONS.forEach(opt => {
      const el = document.createElement('div');
      el.className = 'custom-option' + (opt.value === newsSort ? ' selected' : '');
      el.dataset.value = opt.value;
      el.textContent = opt.label;
      optionsEl.appendChild(el);
    });
    const cur = NEWS_SORT_OPTIONS.find(o => o.value === newsSort) || NEWS_SORT_OPTIONS[0];
    valueEl.textContent = cur.label;

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      document.querySelectorAll('.custom-select.open').forEach(s => {
        if (s !== wrapper) s.classList.remove('open');
      });
      wrapper.classList.toggle('open');
    });
    optionsEl.addEventListener('click', (e) => {
      const opt = e.target.closest('.custom-option');
      if (!opt) return;
      e.stopPropagation();
      optionsEl.querySelectorAll('.custom-option').forEach(o => o.classList.remove('selected'));
      opt.classList.add('selected');
      valueEl.textContent = opt.textContent;
      newsSort = opt.dataset.value;
      localStorage.setItem('newsSort', newsSort);
      wrapper.classList.remove('open');
      applyNewsFilters();
    });
  }
}

// ---------- ПАНЕЛЬ ФИЛЬТРОВ НОВОСТЕЙ ----------
const newsFiltersPanel   = $('.news-filters-panel');
const newsFiltersOverlay = $('.news-filters-overlay');
function openNewsFilters() {
  newsFiltersPanel?.classList.add('open');
  if (newsFiltersOverlay) { newsFiltersOverlay.hidden = false; newsFiltersOverlay.classList.add('show'); }
}
function closeNewsFilters() {
  newsFiltersPanel?.classList.remove('open');
  if (newsFiltersOverlay) { newsFiltersOverlay.hidden = true; newsFiltersOverlay.classList.remove('show'); }
}

$('.news-filters-toggle')?.addEventListener('click', openNewsFilters);
$('.news-filters-close')?.addEventListener('click', closeNewsFilters);
newsFiltersOverlay?.addEventListener('click', closeNewsFilters);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeNewsFilters(); });

$('#nf-search')?.addEventListener('input', applyNewsFilters);
$('#news-filter-reset')?.addEventListener('click', () => {
  const s = $('#nf-search'); if (s) s.value = '';
  resetNewsSelect('news-tag');
  resetNewsSelect('news-year');
  resetNewsSelect('news-month');
  applyNewsFilters();
});

// ---------- ЗАПУСК ----------
routeFromHash();
loadMoviesData();
initNewsSelects();
applyNewsFilters();

})();