/* =====================================================
pixarincparr — страница «Моя библиотека»
Данные берутся из data/library.js (глобальный массив libraryData)
Логика повторяет app.js (каталог ремастеров), но со своими id/ключами.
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

// ---------- ТЕМА ----------
const themeBtn = $('.theme-toggle');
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

// ---------- БУРГЕР ----------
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

// ---------- DOM ----------
const listEl   = $('#lib-list');
const countNum = $('#lib-count-num');
const emptyEl  = $('#lib-empty');
const viewBtns = $$('#lib-view-switch .view-btn');

if (!listEl) return;

// ---------- КАРТОЧКА ----------
function hasTrackers(m) {
  return Boolean(m.rutracker || m.nnmclub);
}

function trackersBlock(m) {
  if (!hasTrackers(m)) {
    return `<span class="soon-release"><span class="soon-dot"></span>Скоро релиз</span>`;
  }
  return [
    m.rutracker ? `<a class="btn btn-tracker" href="${esc(m.rutracker)}" target="_blank" rel="noopener">rutracker</a>` : '',
    m.nnmclub   ? `<a class="btn btn-tracker" href="${esc(m.nnmclub)}" target="_blank" rel="noopener">nnmclub</a>`   : '',
  ].filter(Boolean).join('');
}

function movieUrl(id) {
  return 'movie.html?source=library&id=' + encodeURIComponent(id);
}

function cardHTML(m) {
  return `<article class="remaster-card" data-id="${esc(m.id)}">
    <a class="remaster-poster" href="${movieUrl(m.id)}">
      <img src="${esc(m.poster)}" alt="Постер: ${esc(m.titleRu)}" loading="lazy" decoding="async">
    </a>
    <div class="remaster-info">
      <h3 class="remaster-title">
        <a href="${movieUrl(m.id)}">${esc(m.titleRu)}</a>
      </h3>
      <div class="remaster-title-ru">${esc(m.title)}</div>
      <div class="remaster-meta">
        <span class="remaster-tag year">${esc(m.year)}</span>
        ${(m.genres || []).map(g => `<span class="remaster-tag">${esc(g)}</span>`).join('')}
      </div>
      <p class="remaster-desc">${esc(m.description)}</p>
      <div class="remaster-actions">
        <a class="btn btn-more" href="${movieUrl(m.id)}">Подробнее</a>
        ${trackersBlock(m)}
      </div>
    </div>
  </article>`;
}

function render(list) {
  if (list.length === 0) {
    listEl.innerHTML = '';
    if (emptyEl) emptyEl.style.display = 'block';
  } else {
    if (emptyEl) emptyEl.style.display = 'none';
    listEl.innerHTML = list.map(cardHTML).join('');
  }
  if (countNum) countNum.textContent = list.length;
}

listEl.addEventListener('click', (e) => {
  if (e.target.closest('.btn') || e.target.closest('a')) return;
  const card = e.target.closest('.remaster-card');
  if (card && card.dataset.id) {
    location.href = movieUrl(card.dataset.id);
  }
});

// ---------- КАСТОМНЫЕ DROPDOWN ----------
function fillLibSelect(filterName, values, placeholder) {
  const wrapper = document.querySelector(`.custom-select[data-filter="${filterName}"]`);
  if (!wrapper) return;
  const optionsEl = wrapper.querySelector('.custom-select-options');
  const trigger   = wrapper.querySelector('.custom-select-trigger');
  const valueEl   = wrapper.querySelector('.custom-select-value');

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
    applyLibFilters();
  });
}

function getLibSelectValue(filterName) {
  const wrapper = document.querySelector(`.custom-select[data-filter="${filterName}"]`);
  if (!wrapper) return '';
  const selected = wrapper.querySelector('.custom-option.selected');
  return selected ? selected.dataset.value : '';
}

function resetLibSelect(filterName) {
  const wrapper = document.querySelector(`.custom-select[data-filter="${filterName}"]`);
  if (!wrapper) return;
  wrapper.querySelectorAll('.custom-option').forEach(o => {
    if (o.dataset.value === '') {
      o.classList.add('selected');
      wrapper.querySelector('.custom-select-value').textContent = o.textContent;
      wrapper.querySelector('.custom-select-value').classList.add('placeholder');
    } else {
      o.classList.remove('selected');
    }
  });
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.custom-select')) {
    document.querySelectorAll('.custom-select.open').forEach(s => s.classList.remove('open'));
  }
});

// ---------- СОРТИРОВКА ----------
const SORT_OPTIONS = [
  { value: 'default',    label: 'По умолчанию' },
  { value: 'title-asc',  label: 'Название А→Я' },
  { value: 'title-desc', label: 'Название Я→А' },
  { value: 'year-desc',  label: 'Год: новые' },
  { value: 'year-asc',   label: 'Год: старые' },
];

let libSort = localStorage.getItem('libSort') || 'default';
if (!SORT_OPTIONS.some(o => o.value === libSort)) {
  libSort = 'default';
  localStorage.setItem('libSort', libSort);
}

function initLibSort() {
  const wrapper = document.querySelector('.custom-select[data-sort="lib-sort"]');
  if (!wrapper) return;
  const optionsEl = wrapper.querySelector('.custom-select-options');
  const trigger   = wrapper.querySelector('.custom-select-trigger');
  const valueEl   = wrapper.querySelector('.custom-select-value');

  optionsEl.innerHTML = '';
  SORT_OPTIONS.forEach(opt => {
    const el = document.createElement('div');
    el.className = 'custom-option' + (opt.value === libSort ? ' selected' : '');
    el.dataset.value = opt.value;
    el.textContent = opt.label;
    optionsEl.appendChild(el);
  });

  const current = SORT_OPTIONS.find(o => o.value === libSort) || SORT_OPTIONS[0];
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
    libSort = opt.dataset.value;
    localStorage.setItem('libSort', libSort);
    wrapper.classList.remove('open');
    applyLibFilters();
  });
}

function sortLibList(list) {
  const arr = [...list];
  switch (libSort) {
    case 'title-asc':  return arr.sort((a, b) => a.titleRu.localeCompare(b.titleRu, 'ru'));
    case 'title-desc': return arr.sort((a, b) => b.titleRu.localeCompare(a.titleRu, 'ru'));
    case 'year-desc':  return arr.sort((a, b) => String(b.year).localeCompare(String(a.year), 'ru'));
    case 'year-asc':   return arr.sort((a, b) => String(a.year).localeCompare(String(b.year), 'ru'));
    default:           return arr;
  }
}

// ---------- ФИЛЬТРЫ ----------
const filtersToggle = $('#lib-filters-toggle');
const filtersBadge  = $('#lib-filters-badge');

function updateLibFiltersBadge() {
  const active = [
    ($('#lib-f-search')?.value || '').trim(),
    getLibSelectValue('lib-year'),
    getLibSelectValue('lib-genre'),
    getLibSelectValue('lib-country'),
  ].filter(Boolean).length;

  if (filtersBadge) {
    filtersBadge.textContent = active;
    filtersBadge.style.display = active ? 'inline-flex' : 'none';
  }
  filtersToggle?.classList.toggle('has-active', active > 0);
}

function applyLibFilters() {
  if (typeof libraryData === 'undefined' || !Array.isArray(libraryData)) return;

  const q       = ($('#lib-f-search')?.value || '').toLowerCase().trim();
  const year    = getLibSelectValue('lib-year');
  const genre   = getLibSelectValue('lib-genre');
  const country = getLibSelectValue('lib-country');

  let filtered = libraryData.filter(m => {
    if (q && !((m.titleRu + ' ' + m.title).toLowerCase().includes(q))) return false;
    if (year    && String(m.year) !== year) return false;
    if (genre   && !(m.genres || []).includes(genre)) return false;
    if (country && !(m.country || []).includes(country)) return false;
    return true;
  });

  filtered = sortLibList(filtered);
  render(filtered);
  updateLibFiltersBadge();
}

$('#lib-f-search')?.addEventListener('input', applyLibFilters);
$('#lib-filter-reset')?.addEventListener('click', () => {
  const searchEl = $('#lib-f-search');
  if (searchEl) searchEl.value = '';
  resetLibSelect('lib-year');
  resetLibSelect('lib-genre');
  resetLibSelect('lib-country');
  applyLibFilters();
});

// ---------- ПАНЕЛЬ ФИЛЬТРОВ ----------
const filtersPanel   = $('#lib-filters-panel');
const filtersOverlay = $('#lib-filters-overlay');

function openFilters() {
  filtersPanel?.classList.add('open');
  if (filtersOverlay) { filtersOverlay.hidden = false; filtersOverlay.classList.add('show'); }
}

function closeFilters() {
  filtersPanel?.classList.remove('open');
  if (filtersOverlay) { filtersOverlay.hidden = true; filtersOverlay.classList.remove('show'); }
}

filtersToggle?.addEventListener('click', openFilters);
$('#lib-filters-close')?.addEventListener('click', closeFilters);
filtersOverlay?.addEventListener('click', closeFilters);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFilters(); });

// ---------- ВИД (список / сетка) ----------
function setLibView(v) {
  listEl.classList.toggle('view-grid', v === 'grid');
  viewBtns.forEach(b => b.classList.toggle('active', b.dataset.view === v));
  localStorage.setItem('libView', v);
}

viewBtns.forEach(b => b.addEventListener('click', () => setLibView(b.dataset.view)));
setLibView(localStorage.getItem('libView') || 'list');

// ---------- ЗАГРУЗКА ДАННЫХ ----------
function normalizeLibrary(list) {
  list.forEach(m => {
    m.id = String(m.id ?? '').trim();
    m.title = String(m.title ?? '').trim();
    m.titleRu = String(m.titleRu ?? '').trim();
    m.year = String(m.year ?? '').trim();
    m.description = String(m.description ?? '').trim();
    m.country = (m.country || []).map(c => String(c).trim());
    m.genres = (m.genres || []).map(g => String(g).trim());
    m.director = (m.director || []).map(d => String(d).trim());
    m.actors = (m.actors || []).map(a => String(a).trim());
    if (m.rutracker) m.rutracker = String(m.rutracker).trim();
    if (m.nnmclub) m.nnmclub = String(m.nnmclub).trim();
    m.poster = String(m.poster ?? '').trim();
    m.screenshots = (m.screenshots || []).map(s => String(s).trim());
  });
}

function loadLibraryData() {
  if (typeof libraryData === 'undefined' || !Array.isArray(libraryData)) {
    console.error('libraryData не найден. Подключён ли data/library.js?');
    if (emptyEl) {
      emptyEl.style.display = 'block';
      emptyEl.innerHTML = '<div class="remaster-empty-icon">⚠️</div><p>Не удалось загрузить библиотеку</p>';
    }
    return;
  }

  normalizeLibrary(libraryData);

  fillLibSelect('lib-year',    libraryData.map(m => m.year),            'Все годы');
  fillLibSelect('lib-genre',   libraryData.flatMap(m => m.genres),      'Все жанры');
  fillLibSelect('lib-country', libraryData.flatMap(m => m.country),     'Все страны');

  initLibSort();
  applyLibFilters();
}

// ---------- ЗАПУСК ----------
loadLibraryData();

})();