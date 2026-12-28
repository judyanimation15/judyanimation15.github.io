(function () {
'use strict';

const $  = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

function cleanKeys(o) {
  if (!o || typeof o !== 'object') return;
  const keys = Object.keys(o);
  const renames = [];
  for (const k of keys) {
    const t = k.trim();
    if (t !== k) renames.push([k, t]);
    if (typeof o[k] === 'string') o[k] = o[k].trim();
    else if (Array.isArray(o[k])) o[k] = o[k].map(x => typeof x === 'string' ? x.trim() : x);
  }
  for (const [oldK, newK] of renames) { o[newK] = o[oldK]; delete o[oldK]; }
}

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

const themeBtn = $('.theme-toggle');
function applyTheme(t) {
  document.body.classList.toggle('light', t === 'light');
  if (themeBtn) themeBtn.setAttribute('aria-label', t === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему');
}
const savedTheme = localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
applyTheme(savedTheme);
themeBtn?.addEventListener('click', () => {
  const next = document.body.classList.contains('light') ? 'dark' : 'light';
  localStorage.setItem('theme', next);
  applyTheme(next);
});

const burger = $('.burger');
const navLinks = $('.nav-links');
burger?.addEventListener('click', () => { burger.classList.toggle('open'); navLinks?.classList.toggle('open'); });
$$('.nav-links a').forEach(a => a.addEventListener('click', () => { burger?.classList.remove('open'); navLinks?.classList.remove('open'); }));

const sections = {
  donate:    $('#section-donate'),
  catalog:   $('#section-catalog'),
  news:      $('#section-news'),
  contacts:  $('#section-contacts'),
};
const navItems = $$('.nav-links a[data-section]');

let catalogMode = 'remasters';

function showSection(name, mode) {
  Object.entries(sections).forEach(([k, el]) => { if (!el) return; el.classList.toggle('active', k === name); });
  navItems.forEach(a => {
    const isActive = a.dataset.section === name && (name !== 'catalog' || a.dataset.catalogMode === mode);
    a.classList.toggle('active', isActive);
    if (isActive) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function routeFromHash() {
  const hash = (location.hash || '#donate').replace('#', '');
  if (hash === 'remasters') {
    catalogMode = 'remasters';
    applyCatalogMode();
    showSection('catalog', 'remasters');
  } else if (hash === 'library') {
    catalogMode = 'library';
    applyCatalogMode();
    showSection('catalog', 'library');
  } else if (sections[hash]) {
    showSection(hash);
  } else {
    showSection('donate');
  }
}
window.addEventListener('hashchange', routeFromHash);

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
  f.addEventListener('click', () => { const val = f.dataset.copy || f.textContent.trim(); copyText(val); });
});
$$('.contact-item[data-copy]').forEach(c => {
  c.addEventListener('click', (e) => {
    if (c.tagName === 'A' && c.href.startsWith('http')) return;
    if (c.href?.startsWith('mailto:')) return;
    e.preventDefault();
    copyText(c.dataset.copy);
  });
});

const catalogListEl   = $('#catalog-list');
const catalogEmptyEl  = $('#catalog-empty');
const catalogCountNum = $('#count-num');
const catalogTitleEl  = $('#catalog-title');
const viewBtns        = $$('#view-switch .view-btn');

function applyCatalogMode() {
  if (catalogMode === 'remasters') {
    catalogTitleEl.textContent = 'ИИ-ремастеры фильмов';
  } else {
    catalogTitleEl.textContent = 'Моя библиотека';
  }
  const searchEl = $('#f-search');
  if (searchEl) searchEl.value = '';
  resetCustomSelect('year');
  resetCustomSelect('genre');
  resetCustomSelect('country');
  resetCustomSelect('quality');

  initCatalogFilters();
  applyCatalogFilters();
}

function hasTrackers(m) { return Boolean(m.rutracker || m.nnmclub); }

function trackersBlock(m) {
  if (hasTrackers(m)) {
    return [
      m.rutracker ? `<a class="btn btn-tracker" href="${esc(m.rutracker)}" target="_blank" rel="noopener">rutracker</a>` : '',
      m.nnmclub   ? `<a class="btn btn-tracker" href="${esc(m.nnmclub)}" target="_blank" rel="noopener">nnmclub</a>`   : '',
    ].filter(Boolean).join('');
  }
  return catalogMode === 'remasters'
    ? `<span class="soon-release"><span class="soon-dot"></span>Скоро релиз</span>`
    : '';
}

function cardHTML(m) {
  const from = catalogMode === 'remasters' ? 'remasters' : 'library';
  const href = `movie.html?id=${encodeURIComponent(m.id)}&from=${from}`;

  // Разбиваем описание по переносам строк на отдельные абзацы с общим классом .desc
  const descHtml = (m.description || '')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0)
    .map(line => `<p class="desc remaster-desc">${esc(line)}</p>`)
    .join('');

  return `<article class="remaster-card" data-id="${esc(m.id)}">
<a class="remaster-poster" href="${href}">
  <img src="${esc(m.poster)}" alt="Постер: ${esc(m.titleRu)}" loading="lazy" decoding="async">
</a>
<div class="remaster-info">
  <h3 class="remaster-title"><a href="${href}">${esc(m.titleRu)}</a></h3>
  <div class="remaster-title-ru">${esc(m.title)}</div>
  <div class="remaster-quality">Качество: ${esc(m.quality)}</div>
  <div class="remaster-meta">
    <span class="remaster-tag year">${esc(m.year)}</span>
    ${(m.genres || []).map(g => `<span class="remaster-tag">${esc(g)}</span>`).join('')}
  </div>
  ${descHtml}
  <div class="remaster-actions">
    <a class="btn btn-more" href="${href}">Подробнее</a>
    ${trackersBlock(m)}
  </div>
</div>
</article>`;
}

function renderCatalog(list) {
  if (!catalogListEl) return;
  if (list.length === 0) {
    catalogListEl.innerHTML = '';
    if (catalogEmptyEl) catalogEmptyEl.style.display = 'block';
  } else {
    if (catalogEmptyEl) catalogEmptyEl.style.display = 'none';
    catalogListEl.innerHTML = list.map(cardHTML).join('');
  }
  if (catalogCountNum) catalogCountNum.textContent = list.length;
}

catalogListEl?.addEventListener('click', (e) => {
  if (e.target.closest('.btn') || e.target.closest('a')) return;
  const card = e.target.closest('.remaster-card');
  if (card && card.dataset.id) {
    const from = catalogMode === 'remasters' ? 'remasters' : 'library';
    location.href = `movie.html?id=${encodeURIComponent(card.dataset.id)}&from=${from}`;
  }
});

function fillCustomSelect(filterName, values, placeholder, onChange) {
  const wrapper = document.querySelector(`.custom-select[data-filter="${filterName}"]`);
  if (!wrapper) return;
  const optionsEl = wrapper.querySelector('.custom-select-options');
  const trigger = wrapper.querySelector('.custom-select-trigger');
  const valueEl = wrapper.querySelector('.custom-select-value');

  optionsEl.innerHTML = '';
  const unique = [...new Set(values.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'ru'));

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

  valueEl.textContent = placeholder;
  valueEl.classList.add('placeholder');

  if (wrapper._inited) return;
  wrapper._inited = true;

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('.custom-select.open').forEach(s => { if (s !== wrapper) s.classList.remove('open'); });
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
    if (onChange) onChange();
  });
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.custom-select')) document.querySelectorAll('.custom-select.open').forEach(s => s.classList.remove('open'));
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

const SORT_OPTIONS = [
  { value: 'default',    label: 'По умолчанию' },
  { value: 'title-asc',  label: 'Название А→Я' },
  { value: 'title-desc', label: 'Название Я→А' },
  { value: 'year-desc',  label: 'Год: новые' },
  { value: 'year-asc',   label: 'Год: старые' },
];

function getSort(storageKey) {
  let s = localStorage.getItem(storageKey) || 'default';
  if (!SORT_OPTIONS.some(o => o.value === s)) s = 'default';
  return s;
}

function sortList(list, storageKey) {
  const sort = getSort(storageKey);
  const arr = [...list];
  switch (sort) {
    case 'title-asc':  return arr.sort((a, b) => String(a.titleRu).localeCompare(String(b.titleRu), 'ru'));
    case 'title-desc': return arr.sort((a, b) => String(b.titleRu).localeCompare(String(a.titleRu), 'ru'));
    case 'year-desc':  return arr.sort((a, b) => String(b.year).localeCompare(String(a.year), 'ru'));
    case 'year-asc':   return arr.sort((a, b) => String(a.year).localeCompare(String(b.year), 'ru'));
    default:           return arr;
  }
}

function initSortControl(wrapperSelector, storageKey, onChange) {
  const wrapper = document.querySelector(wrapperSelector);
  if (!wrapper) return;
  const optionsEl = wrapper.querySelector('.custom-select-options');
  const trigger   = wrapper.querySelector('.custom-select-trigger');
  const valueEl   = wrapper.querySelector('.custom-select-value');
  const current = getSort(storageKey);
  optionsEl.innerHTML = '';
  SORT_OPTIONS.forEach(opt => {
    const el = document.createElement('div');
    el.className = 'custom-option' + (opt.value === current ? ' selected' : '');
    el.dataset.value = opt.value;
    el.textContent = opt.label;
    optionsEl.appendChild(el);
  });
  const currentOpt = SORT_OPTIONS.find(o => o.value === current) || SORT_OPTIONS[0];
  valueEl.textContent = currentOpt.label;
  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('.custom-select.open').forEach(s => { if (s !== wrapper) s.classList.remove('open'); });
    wrapper.classList.toggle('open');
  });
  optionsEl.addEventListener('click', (e) => {
    const opt = e.target.closest('.custom-option');
    if (!opt) return;
    e.stopPropagation();
    optionsEl.querySelectorAll('.custom-option').forEach(o => o.classList.remove('selected'));
    opt.classList.add('selected');
    valueEl.textContent = opt.textContent;
    localStorage.setItem(storageKey, opt.dataset.value);
    wrapper.classList.remove('open');
    if (onChange) onChange();
  });
}

function applyCatalogFilters() {
  if (typeof libraryData === 'undefined' || !Array.isArray(libraryData)) return;
  let base = libraryData;
  if (catalogMode === 'remasters') {
    base = libraryData.filter(m => m.remaster === true);
  }
  const q       = ($('#f-search')?.value || '').toLowerCase().trim();
  const year    = getCustomSelectValue('year');
  const genre   = getCustomSelectValue('genre');
  const country = getCustomSelectValue('country');
  const quality = getCustomSelectValue('quality');
  let filtered = base.filter(m => {
    if (q && !(m.titleRu + ' ' + m.title).toLowerCase().includes(q)) return false;
    if (year    && String(m.year) !== year) return false;
    if (genre   && !(m.genres || []).includes(genre)) return false;
    if (country && !(m.country || []).includes(country)) return false;
    if (quality && !(m.quality || []).includes(quality)) return false;
    return true;
  });
  filtered = sortList(filtered, 'catalogSort');
  renderCatalog(filtered);
  updateCatalogBadge();
}

const filtersToggle = $('#filters-toggle');
const filtersBadge  = $('#filters-badge');
function updateCatalogBadge() {
  const active = [
    ($('#f-search')?.value || '').trim(),
    getCustomSelectValue('year'),
    getCustomSelectValue('genre'),
    getCustomSelectValue('country'),
    getCustomSelectValue('quality'),
  ].filter(Boolean).length;
  if (filtersBadge) {
    const countEl = filtersBadge.querySelector('.filters-badge-count');
    if (countEl) {
      countEl.textContent = active;
    } else {
      filtersBadge.textContent = active;
    }
    filtersBadge.style.display = active ? 'block' : 'none';
  }
  filtersToggle?.classList.toggle('has-active', active > 0);
}

$('#f-search')?.addEventListener('input', applyCatalogFilters);
$('#filter-reset')?.addEventListener('click', () => {
  const searchEl = $('#f-search'); if (searchEl) searchEl.value = '';
  resetCustomSelect('year');
  resetCustomSelect('genre');
  resetCustomSelect('country');
  resetCustomSelect('quality');
  applyCatalogFilters();
});

const filtersPanel = $('#filters-panel');
const filtersOverlay = $('#filters-overlay');
function openFilters() { filtersPanel?.classList.add('open'); if (filtersOverlay) { filtersOverlay.hidden = false; filtersOverlay.classList.add('show'); } }
function closeFilters() { filtersPanel?.classList.remove('open'); if (filtersOverlay) { filtersOverlay.hidden = true; filtersOverlay.classList.remove('show'); } }
filtersToggle?.addEventListener('click', openFilters);
$('#filters-close')?.addEventListener('click', closeFilters);
filtersOverlay?.addEventListener('click', closeFilters);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFilters(); });

function initCatalogFilters() {
  if (typeof libraryData === 'undefined' || !Array.isArray(libraryData)) return;
  let base = libraryData;
  if (catalogMode === 'remasters') base = libraryData.filter(m => m.remaster === true);
  fillCustomSelect('year',    base.map(m => m.year),        'Все годы', applyCatalogFilters);
  fillCustomSelect('genre',   base.flatMap(m => m.genres),  'Все жанры', applyCatalogFilters);
  fillCustomSelect('country', base.flatMap(m => m.country), 'Все страны', applyCatalogFilters);
  fillCustomSelect('quality', base.map(m => m.quality), 'Все качество', applyCatalogFilters);
}

function setView(v) {
  if (!catalogListEl) return;
  catalogListEl.classList.toggle('view-grid', v === 'grid');
  viewBtns.forEach(b => b.classList.toggle('active', b.dataset.view === v));
  localStorage.setItem('catalogView', v);
}
viewBtns.forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
setView(localStorage.getItem('catalogView') || 'list');

function loadCatalogData() {
  if (typeof libraryData === 'undefined' || !Array.isArray(libraryData)) {
    console.error('libraryData не найден');
    if (catalogEmptyEl) { catalogEmptyEl.style.display = 'block'; catalogEmptyEl.innerHTML = '<div class="remaster-empty-icon">⚠️</div><p>Не удалось загрузить каталог фильмов</p>'; }
    return;
  }
  libraryData.forEach(cleanKeys);
  initCatalogFilters();
  initSortControl('.custom-select[data-sort="sort"]', 'catalogSort', applyCatalogFilters);
  applyCatalogFilters();
  updateCatalogBadge();
}

const newsListEl    = $('#news-list');
const newsEmptyEl   = $('#news-empty');
const newsCountNum  = $('#news-count-num');
const NEWS_SORT_OPTIONS = [
  { value: 'date-desc', label: 'Сначала новые' },
  { value: 'date-asc',  label: 'Сначала старые' },
];

function newsCardHTML(n) {
  const dateStr = new Date(n.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  const imageBlock = n.image ? `<div class="news-image"><img src="${esc(n.image)}" alt="${esc(n.title)}" loading="lazy" decoding="async"></div>` : '';
  return `<article class="news-card${n.image ? ' has-image' : ''}${n.link ? ' is-clickable' : ''}" id="news-${esc(n.id)}"${n.link ? ` data-link="${esc(n.link)}"` : ''}>
  ${imageBlock}
  <div class="news-content">
    <div class="news-card-head">
      <time class="news-date" datetime="${esc(n.date)}">${esc(dateStr)}</time>
      ${n.tags?.length ? `<div class="news-tags">${n.tags.map(t => `<span class="news-tag">${esc(t)}</span>`).join('')}</div>` : ''}
    </div>
    <h3 class="news-title">${esc(n.title)}</h3>
    <p class="news-text">${esc(n.text)}</p>
    ${n.link ? `<a class="btn btn-more news-link" href="${esc(n.link)}">${esc(n.linkText || 'Подробнее')}</a>` : ''}
  </div>
</article>`;
}

newsListEl?.addEventListener('click', (e) => {
  if (e.target.closest('.btn') || e.target.closest('a')) return;
  const card = e.target.closest('.news-card[data-link]');
  if (card && card.dataset.link) location.href = card.dataset.link;
});

function applyNewsFilters() {
  if (typeof newsData === 'undefined' || !Array.isArray(newsData)) return;
  const tag  = getCustomSelectValue('news-tag');
  const year = getCustomSelectValue('news-year');
  let list = newsData.filter(n => {
    if (tag && !(n.tags || []).includes(tag)) return false;
    if (year && n.date.slice(0, 4) !== year) return false;
    return true;
  });
  const newsSort = localStorage.getItem('newsSort') || 'date-desc';
  const arr = [...list];
  switch (newsSort) {
    case 'date-asc': arr.sort((a, b) => a.date.localeCompare(b.date)); break;
    default:         arr.sort((a, b) => b.date.localeCompare(a.date));
  }
  if (newsCountNum) newsCountNum.textContent = arr.length;
  if (arr.length === 0) { newsListEl.innerHTML = ''; if (newsEmptyEl) newsEmptyEl.style.display = 'block'; }
  else { if (newsEmptyEl) newsEmptyEl.style.display = 'none'; newsListEl.innerHTML = arr.map(newsCardHTML).join(''); }
  updateNewsBadge();
}

const newsFiltersToggle = $('#news-filters-toggle');
const newsFiltersBadge  = $('#news-filters-badge');
function updateNewsBadge() {
  const active = [getCustomSelectValue('news-tag'), getCustomSelectValue('news-year')].filter(Boolean).length;
  if (newsFiltersBadge) { newsFiltersBadge.textContent = active; newsFiltersBadge.style.display = active ? 'inline-flex' : 'none'; }
  newsFiltersToggle?.classList.toggle('has-active', active > 0);
}

function initNewsSelects() {
  if (typeof newsData === 'undefined' || !Array.isArray(newsData)) return;
  newsData.forEach(cleanKeys);
  const tags  = [...new Set(newsData.flatMap(n => n.tags || []))].sort();
  const years = [...new Set(newsData.map(n => n.date.slice(0, 4)))].sort();
  fillCustomSelect('news-tag',  tags,  'Все теги', applyNewsFilters);
  fillCustomSelect('news-year', years, 'Все годы', applyNewsFilters);
  const wrapper = document.querySelector('.custom-select[data-sort="news-sort"]');
  if (wrapper) {
    const optionsEl = wrapper.querySelector('.custom-select-options');
    const trigger   = wrapper.querySelector('.custom-select-trigger');
    const valueEl   = wrapper.querySelector('.custom-select-value');
    let newsSort = localStorage.getItem('newsSort') || 'date-desc';
    if (!NEWS_SORT_OPTIONS.some(o => o.value === newsSort)) { newsSort = 'date-desc'; localStorage.setItem('newsSort', newsSort); }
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
      document.querySelectorAll('.custom-select.open').forEach(s => { if (s !== wrapper) s.classList.remove('open'); });
      wrapper.classList.toggle('open');
    });
    optionsEl.addEventListener('click', (e) => {
      const opt = e.target.closest('.custom-option');
      if (!opt) return;
      e.stopPropagation();
      optionsEl.querySelectorAll('.custom-option').forEach(o => o.classList.remove('selected'));
      opt.classList.add('selected');
      valueEl.textContent = opt.textContent;
      localStorage.setItem('newsSort', opt.dataset.value);
      wrapper.classList.remove('open');
      applyNewsFilters();
    });
  }
}

const newsFiltersPanel = $('#news-filters-panel');
const newsFiltersOverlay = $('#news-filters-overlay');
function openNewsFilters() { newsFiltersPanel?.classList.add('open'); if (newsFiltersOverlay) { newsFiltersOverlay.hidden = false; newsFiltersOverlay.classList.add('show'); } }
function closeNewsFilters() { newsFiltersPanel?.classList.remove('open'); if (newsFiltersOverlay) { newsFiltersOverlay.hidden = true; newsFiltersOverlay.classList.remove('show'); } }
$('#news-filters-toggle')?.addEventListener('click', openNewsFilters);
$('#news-filters-close')?.addEventListener('click', closeNewsFilters);
newsFiltersOverlay?.addEventListener('click', closeNewsFilters);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeNewsFilters(); });
$('#news-filter-reset')?.addEventListener('click', () => { resetCustomSelect('news-tag'); resetCustomSelect('news-year'); applyNewsFilters(); });

routeFromHash();
loadCatalogData();
initNewsSelects();
applyNewsFilters();

})();