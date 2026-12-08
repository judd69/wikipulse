/** WikiPulse — what the world is reading, right now.
 *
 * Live dashboard on the Wikimedia Pageviews API. No sample data anywhere:
 * if an API is unreachable the page says so, and the only fallback is a
 * clearly labelled saved snapshot of the real 30 Nov 2026 top list.
 */

import './style.css';
import {
  articleUrl,
  fetchJson,
  fetchLatestTop,
  fetchOnThisDay,
  fetchPerArticle,
  fetchSummary,
  parseTopList,
  topUrl,
  type DailyPoint,
  type OnThisDay,
  type TopArticle,
} from './api';
import {
  addDays,
  displayTitle,
  formatApiDate,
  formatCompact,
  formatPctChange,
  formatTimestamp,
  formatViews,
  parseInputDate,
  toApiDate,
  toInputDate,
} from './format';
import { computeMovers, totalViews, type Mover } from './movers';
import { historyChartSvg, sparklineSvg } from './sparkline';
import topSnapshot from '../examples/top-2026-11-30.json';

const TOP_N = 50;
const HINDI_N = 10;
const SPARK_DAYS = 7;
const HISTORY_DAYS = 30;
const REFRESH_MINUTES = 60;

type LangMode = 'en' | 'hi' | 'both';
type View = 'top' | 'movers' | 'search';
type OtdTab = 'selected' | 'events' | 'births' | 'deaths' | 'holidays';

interface State {
  requestedDate: Date;
  shownDate: Date;
  dateWalkedBack: boolean;
  offline: boolean;
  enTop: TopArticle[];
  hiTop: TopArticle[];
  yesterdayTop: TopArticle[] | null;
  movers: Mover[];
  sparks: Map<string, number[]>;
  hero: TopArticle | null;
  selected: TopArticle | null;
  selectedLang: string;
  langMode: LangMode;
  view: View;
  otd: OnThisDay | null;
  otdTab: OtdTab;
  lastUpdated: Date | null;
}

const state: State = {
  requestedDate: new Date(),
  shownDate: new Date(),
  dateWalkedBack: false,
  offline: false,
  enTop: [],
  hiTop: [],
  yesterdayTop: null,
  movers: [],
  sparks: new Map(),
  hero: null,
  selected: null,
  selectedLang: 'en',
  langMode: 'both',
  view: 'top',
  otd: null,
  otdTab: 'selected',
  lastUpdated: null,
};

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Namespace / special pages are not "articles" a reader picks up. */
const NON_CONTENT_PREFIXES = [
  'Special:', 'Wikipedia:', 'File:', 'Category:', 'Template:', 'Portal:',
  'Help:', 'MediaWiki:', 'Draft:', 'User:', 'Talk:', 'Module:', 'Book:',
];
function isContentArticle(article: string): boolean {
  if (article === 'Main_Page') return false;
  return !NON_CONTENT_PREFIXES.some((p) => article.startsWith(p));
}

/** YYYYMMDD for n days before the shown date. */
function windowStart(daysBack: number): string {
  return toApiDate(addDays(state.shownDate, -daysBack));
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderBanner(): void {
  const slot = $('banner-slot');
  const shown = formatApiDate(toApiDate(state.shownDate));
  const requested = formatApiDate(toApiDate(state.requestedDate));
  if (state.offline) {
    slot.innerHTML = `<div class="banner warn"><b>Live data unreachable.</b> Showing a saved snapshot of the real top list from <b>30 Nov 2026</b> — check your connection and refresh to try again. <span class="muted">Nothing here is invented; this is the list as Wikimedia published it that day.</span></div>`;
    return;
  }
  if (state.dateWalkedBack) {
    slot.innerHTML = `<div class="banner warn"><b>Showing ${shown}.</b> ${requested} has no data yet — Wikimedia's top lists lag 1–2 days behind real time, so this is the newest date available. <span class="muted">Pick an earlier date, or come back tomorrow.</span></div>`;
    return;
  }
  slot.innerHTML = `<div class="banner">Showing the most-read articles for <b>${shown}</b> · Top-50 total: <b>${formatViews(totalViews(state.enTop.slice(0, TOP_N)))} views</b> in one day · Data: Wikimedia Pageviews API (bots partly included — see the footer).</div>`;
}

function renderHero(): void {
  const card = $('hero-card');
  const hero = state.hero;
  if (!hero) {
    card.innerHTML = '<div class="loading">No most-read article available yet…</div>';
    return;
  }
  const spark = state.sparks.get(hero.article);
  const mainPage = state.enTop.find((a) => a.article === 'Main_Page');
  card.innerHTML = `
    <div>
      <div class="hero-eyebrow">Most-read article · ${formatApiDate(toApiDate(state.shownDate))}</div>
      <div class="hero-title"><a href="${articleUrl('en', hero.article)}" target="_blank" rel="noopener">${esc(displayTitle(hero.article))}</a></div>
      <div class="hero-views"><b>${formatCompact(hero.views)}</b> views (${formatViews(hero.views)}) · ranked #${hero.rank} of all English Wikipedia</div>
      <div class="hero-note">${mainPage ? `Wikipedia's own Main Page drew ${formatCompact(mainPage.views)} views and leads the raw list — this is the most-read actual article.` : ''} Click any article in the table below to see its 30-day story.</div>
    </div>
    <div class="hero-spark">
      <div class="spark-label">Last ${SPARK_DAYS} days</div>
      ${spark ? sparklineSvg(spark) : '<div class="loading">Loading trend…</div>'}
    </div>`;
}

function tableRows(articles: TopArticle[], lang: string): string {
  return articles
    .map((a) => {
      const spark = state.sparks.get(a.article);
      const sel = state.selected?.article === a.article && state.selectedLang === lang ? ' class="selected"' : '';
      return `<tr data-article="${esc(a.article)}" data-lang="${lang}"${sel}>
        <td><span class="rank-num morph">${a.rank}</span></td>
        <td class="article-cell"><a href="${articleUrl(lang, a.article)}" target="_blank" rel="noopener">${esc(displayTitle(a.article))}</a>
          <span class="sub">${lang === 'hi' ? 'हिन्दी Wikipedia' : 'English Wikipedia'}</span></td>
        <td class="spark-cell" id="spark-${lang}-${a.rank}">${spark ? sparklineSvg(spark) : '<span class="muted">—</span>'}</td>
        <td class="views-cell">${formatViews(a.views)}</td>
      </tr>`;
    })
    .join('');
}

function renderTable(): void {
  const slot = $('table-slot');
  const lang = state.langMode === 'hi' ? 'hi' : 'en';
  const list = lang === 'hi' ? state.hiTop : state.enTop;
  const top = list.slice(0, TOP_N);
  $('table-title').textContent =
    lang === 'hi' ? "Today's most-read Hindi articles" : "Today's most-read English articles";
  $('table-sub').textContent =
    lang === 'hi'
      ? 'Top 50 by pageviews on hi.wikipedia. Click any article for its 30-day view history.'
      : 'Top 50 by pageviews. Click any article for its 30-day view history.';
  if (top.length === 0) {
    slot.innerHTML = '<div class="empty">No ranked list available for this date — the API may be unreachable. Try refreshing.</div>';
    return;
  }
  slot.innerHTML = `<table class="ranked">
    <thead><tr><th>#</th><th>Article</th><th>Last ${SPARK_DAYS} days</th><th style="text-align:right">Views</th></tr></thead>
    <tbody>${tableRows(top, lang)}</tbody>
  </table>`;
  slot.querySelectorAll('tbody tr').forEach((tr) => {
    tr.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement;
      if (target.tagName === 'A') return; // let the Wikipedia link open
      const article = (tr as HTMLElement).dataset.article;
      const trLang = (tr as HTMLElement).dataset.lang ?? 'en';
      const found = (trLang === 'hi' ? state.hiTop : state.enTop).find((a) => a.article === article);
      if (found) selectArticle(found, trLang);
    });
  });
}

function renderHindi(): void {
  const slot = $('hindi-slot');
  const section = $('hindi-section');
  if (state.langMode === 'en') {
    section.style.display = 'none';
    return;
  }
  section.style.display = '';
  if (state.hiTop.length === 0) {
    slot.innerHTML = '<div class="empty">The Hindi top list is unavailable right now — the English list above is live.</div>';
    return;
  }
  const top = state.hiTop.slice(0, HINDI_N);
  $('hindi-sub').textContent = `Top ${HINDI_N} by pageviews on hi.wikipedia, ${formatApiDate(toApiDate(state.shownDate))}.`;
  slot.innerHTML = `<ul class="hindi-list">${top
    .map(
      (a) => `<li><span class="rank-num">${a.rank}</span><a href="${articleUrl('hi', a.article)}" target="_blank" rel="noopener">${esc(displayTitle(a.article))}</a><span class="views">${formatViews(a.views)} views</span></li>`,
    )
    .join('')}</ul>`;
}

function renderMovers(): void {
  const slot = $('movers-slot');
  if (!state.yesterdayTop) {
    slot.innerHTML = '<div class="empty">Yesterday’s list is unavailable, so climbers can’t be computed yet. Try refreshing — the comparison needs two consecutive days of data.</div>';
    return;
  }
  if (state.movers.length === 0) {
    slot.innerHTML = '<div class="empty">No article in today’s top 100 gained 10 or more ranks since yesterday. A quiet day on Wikipedia.</div>';
    return;
  }
  slot.innerHTML = state.movers
    .map((m) => {
      const arrow = m.isNew
        ? `<span class="mover-arrow new">NEW · #${m.rankToday}</span>`
        : `<span class="mover-arrow up">▲ ${formatViews(m.rankGain ?? 0)} places</span>`;
      const meta = m.isNew
        ? `<b>${formatViews(m.viewsToday)}</b> views today`
        : `#${m.rankYesterday} → #${m.rankToday} · <b>${formatViews(m.viewsToday)}</b> views (${formatPctChange(m.viewsChangePct ?? 0)} vs yesterday)`;
      return `<div class="mover-row">${arrow}
        <span class="mover-title"><a href="${articleUrl('en', m.article)}" target="_blank" rel="noopener">${esc(displayTitle(m.article))}</a></span>
        <span class="mover-meta">${meta}</span></div>`;
    })
    .join('');
}

function renderOtd(): void {
  const slot = $('otd-slot');
  const shown = state.shownDate;
  const label = shown.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', timeZone: 'UTC',
  });
  $('otd-title').textContent = `${label} in history`;
  if (!state.otd) {
    slot.innerHTML = '<div class="empty">Today’s history is unavailable right now — the Wikimedia feed may be unreachable. Try refreshing.</div>';
    return;
  }
  const items = state.otd[state.otdTab];
  const shownItems = state.otdTab === 'selected' ? items : items.slice(0, 12);
  if (shownItems.length === 0) {
    slot.innerHTML = '<div class="empty">Nothing listed in this category for this date.</div>';
    return;
  }
  slot.innerHTML = `<ul class="otd-list">${shownItems
    .map((it) => {
      const link = it.page
        ? `<a href="${articleUrl('en', it.page)}" target="_blank" rel="noopener">${esc(it.text)}</a>`
        : esc(it.text);
      return `<li>${it.year !== undefined ? `<span class="year">${it.year}</span>` : ''}${link}</li>`;
    })
    .join('')}</ul>`;
  $('otd-sub').textContent =
    state.otdTab === 'selected'
      ? 'Selected highlights from the Wikimedia feed.'
      : `Showing ${shownItems.length} of ${items.length} ${state.otdTab} for this date.`;
}

async function renderDetail(article: TopArticle, lang: string): Promise<void> {
  const slot = $('detail-slot');
  slot.innerHTML = `<div class="loading">Loading ${esc(displayTitle(article.article))}…</div>`;
  const end = toApiDate(state.shownDate);
  const start = windowStart(HISTORY_DAYS - 1);
  try {
    const [points, summary] = await Promise.all([
      fetchPerArticle(lang === 'hi' ? 'hi.wikipedia' : 'en.wikipedia', article.article, start, end),
      fetchSummary(lang, article.article),
    ]);
    if (points.length === 0) throw new Error('No daily points');
    const views = points.map((p: DailyPoint) => p.views);
    const total = views.reduce((s, v) => s + v, 0);
    const peak = points.reduce((best, p) => (p.views > best.views ? p : best), points[0]);
    const labels = points.map((p: DailyPoint) => formatTimestamp(p.timestamp));
    slot.innerHTML = `
      <h3><a href="${summary.pageUrl}" target="_blank" rel="noopener">${esc(summary.title)}</a></h3>
      <div class="detail-stats">
        <div class="stat"><b>${formatViews(article.views)}</b><span>Views · ${formatApiDate(end)}</span></div>
        <div class="stat"><b>${formatCompact(total)}</b><span>Total · last ${points.length} days</span></div>
        <div class="stat"><b>${formatViews(peak.views)}</b><span>Peak · ${formatTimestamp(peak.timestamp)}</span></div>
      </div>
      ${historyChartSvg(views, labels)}
      ${summary.thumbnail ? `<img class="detail-thumb" src="${esc(summary.thumbnail)}" alt="Thumbnail for ${esc(summary.title)}" loading="lazy" />` : ''}
      <p class="detail-extract">${esc(summary.extract)}</p>
      <a class="detail-link" href="${summary.pageUrl}" target="_blank" rel="noopener">Read the full article on Wikipedia →</a>`;
  } catch {
    slot.innerHTML = `<div class="empty">Could not load the detail for <b>${esc(displayTitle(article.article))}</b> — the per-article or summary endpoint is unreachable right now. The ranking above is still live data.</div>`;
  }
}

function selectArticle(article: TopArticle, lang: string): void {
  state.selected = article;
  state.selectedLang = lang;
  document.querySelectorAll('table.ranked tbody tr').forEach((tr) => {
    const el = tr as HTMLElement;
    el.classList.toggle(
      'selected',
      el.dataset.article === article.article && el.dataset.lang === lang,
    );
  });
  void renderDetail(article, lang);
}

async function renderSearchResult(title: string): Promise<void> {
  const slot = $('search-slot');
  slot.innerHTML = '<div class="loading">Fetching daily views…</div>';
  const end = toApiDate(state.shownDate);
  const start = windowStart(HISTORY_DAYS - 1);
  try {
    const points = await fetchPerArticle('en.wikipedia', title, start, end);
    if (points.length === 0) throw new Error('No points');
    const views = points.map((p) => p.views);
    const total = views.reduce((s, v) => s + v, 0);
    const peak = points.reduce((best, p) => (p.views > best.views ? p : best), points[0]);
    const labels = points.map((p) => formatTimestamp(p.timestamp));
    let summaryHtml = '';
    try {
      const summary = await fetchSummary('en', title);
      summaryHtml = `<p class="detail-extract">${esc(summary.extract)}</p>`;
    } catch {
      summaryHtml = '';
    }
    slot.innerHTML = `
      <h3 style="margin:0 0 4px;font-size:22px;letter-spacing:-0.02em;"><a href="${articleUrl('en', title)}" target="_blank" rel="noopener">${esc(displayTitle(title))}</a></h3>
      <div class="detail-stats">
        <div class="stat"><b>${formatCompact(total)}</b><span>Total views · last ${points.length} days</span></div>
        <div class="stat"><b>${formatViews(peak.views)}</b><span>Peak day · ${formatTimestamp(peak.timestamp)}</span></div>
        <div class="stat"><b>${formatViews(Math.round(total / points.length))}</b><span>Average per day</span></div>
      </div>
      ${historyChartSvg(views, labels)}
      ${summaryHtml}
      <a class="detail-link" href="${articleUrl('en', title)}" target="_blank" rel="noopener">Read the full article on Wikipedia →</a>`;
  } catch {
    slot.innerHTML = `<div class="empty">No pageview data for “${esc(title)}” in the last ${HISTORY_DAYS} days — check the spelling, or the article may be very new, renamed, or not exist yet. Try the exact Wikipedia title, e.g. <b>Ramayana: Part 1</b>.</div>`;
  }
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

async function loadSparks(articles: TopArticle[], lang: string): Promise<void> {
  const end = toApiDate(state.shownDate);
  const start = windowStart(SPARK_DAYS - 1);
  const project = lang === 'hi' ? 'hi.wikipedia' : 'en.wikipedia';
  const queue = [...articles];
  const workers = Array.from({ length: 6 }, async () => {
    while (queue.length > 0) {
      const a = queue.shift();
      if (!a) break;
      if (state.sparks.has(a.article)) continue;
      try {
        const points = await fetchPerArticle(project, a.article, start, end);
        state.sparks.set(a.article, points.map((p) => p.views));
        const cell = document.getElementById(`spark-${lang}-${a.rank}`);
        if (cell) cell.innerHTML = sparklineSvg(state.sparks.get(a.article) ?? []);
      } catch {
        // Sparkline is a nice-to-have: a missing one shows "—", never fake data.
      }
    }
  });
  await Promise.all(workers);
  renderHero();
}

async function loadMovers(): Promise<void> {
  const slot = $('movers-slot');
  if (state.offline || state.enTop.length === 0) {
    state.yesterdayTop = null;
    renderMovers();
    return;
  }
  // Yesterday's list: exact date, one step back if that day is also missing.
  for (const back of [1, 2]) {
    const d = addDays(state.shownDate, -back);
    const ymd = toApiDate(d);
    try {
      const payload = await fetchJson(topUrl('en.wikipedia', ymd));
      state.yesterdayTop = parseTopList(payload);
      state.movers = computeMovers(state.enTop, state.yesterdayTop);
      $('movers-sub').textContent = `Comparing ${formatApiDate(toApiDate(state.shownDate))} with ${formatApiDate(ymd)} — articles in today's top 100 that gained at least 10 ranks, or entered from outside the top 1000.`;
      renderMovers();
      return;
    } catch {
      // try one more day back
    }
  }
  state.yesterdayTop = null;
  slot.innerHTML = '<div class="empty">Yesterday’s list is unavailable, so climbers can’t be computed yet.</div>';
}

async function loadOtd(): Promise<void> {
  const slot = $('otd-slot');
  const mm = String(state.shownDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(state.shownDate.getUTCDate()).padStart(2, '0');
  try {
    state.otd = await fetchOnThisDay(mm, dd);
  } catch {
    state.otd = null;
  }
  slot.innerHTML = '';
  renderOtd();
}

function updateRefreshStatus(): void {
  const el = $('refresh-status');
  if (state.lastUpdated) {
    el.textContent = `Last updated ${state.lastUpdated.toLocaleTimeString('en-GB')} · auto-refresh every ${REFRESH_MINUTES} min`;
  }
}

async function loadAll(): Promise<void> {
  const requested = state.requestedDate;
  state.sparks = new Map();
  state.offline = false;
  state.dateWalkedBack = false;

  // English top list — the core of the page. Fall back to the labelled
  // saved snapshot only if the live API is unreachable at all.
  try {
    const { date, articles } = await fetchLatestTop('en.wikipedia', requested);
    state.shownDate = date;
    state.enTop = articles;
    state.dateWalkedBack = toApiDate(date) !== toApiDate(requested);
  } catch {
    state.offline = true;
    state.shownDate = parseInputDate('2026-11-30') ?? new Date();
    state.enTop = parseTopList(topSnapshot as unknown);
  }

  state.hero = state.enTop.find((a) => isContentArticle(a.article)) ?? state.enTop[0] ?? null;
  state.selected = state.hero;
  state.selectedLang = 'en';
  state.lastUpdated = new Date();

  // Shareable URL + date picker follow the date actually shown.
  const url = new URL(window.location.href);
  url.searchParams.set('date', toInputDate(state.shownDate));
  window.history.replaceState(null, '', url);
  ($('date-picker') as HTMLInputElement).value = toInputDate(state.shownDate);

  renderBanner();
  renderHero();
  renderTable();
  renderHindi();
  renderMovers();
  updateRefreshStatus();
  if (state.selected) void renderDetail(state.selected, 'en');

  // Hindi list, yesterday's list, and history — best effort, in parallel.
  const hindiPromise = (async () => {
    if (state.offline) {
      state.hiTop = [];
    } else {
      try {
        const { articles } = await fetchLatestTop('hi.wikipedia', state.shownDate, 2);
        state.hiTop = articles;
      } catch {
        state.hiTop = [];
      }
    }
    renderHindi();
    if (state.langMode === 'hi') renderTable();
  })();
  const moversPromise = loadMovers();
  const otdPromise = loadOtd();
  const sparksPromise = state.offline
    ? Promise.resolve()
    : loadSparks(state.enTop.slice(0, TOP_N), 'en');
  await Promise.allSettled([hindiPromise, moversPromise, otdPromise, sparksPromise]);
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

function setView(view: View): void {
  state.view = view;
  $('view-top').classList.toggle('active', view === 'top');
  $('view-movers').classList.toggle('active', view === 'movers');
  $('view-search').classList.toggle('active', view === 'search');
  $('view-top-panel').hidden = view !== 'top';
  $('view-movers-panel').hidden = view !== 'movers';
  $('view-search-panel').hidden = view !== 'search';
  if (view === 'movers') renderMovers();
}

function setLangMode(mode: LangMode): void {
  state.langMode = mode;
  $('lang-en').classList.toggle('active', mode === 'en');
  $('lang-hi').classList.toggle('active', mode === 'hi');
  $('lang-both').classList.toggle('active', mode === 'both');
  renderTable();
  renderHindi();
  if (mode === 'hi' && state.hiTop.length > 0) {
    void loadSparks(state.hiTop.slice(0, TOP_N), 'hi');
  }
}

function init(): void {
  // ?date=YYYY-MM-DD — shareable links.
  const params = new URLSearchParams(window.location.search);
  const paramDate = params.get('date');
  if (paramDate) {
    const parsed = parseInputDate(paramDate);
    if (parsed) state.requestedDate = parsed;
  } else {
    state.requestedDate = new Date();
  }

  $('view-top').addEventListener('click', () => setView('top'));
  $('view-movers').addEventListener('click', () => setView('movers'));
  $('view-search').addEventListener('click', () => setView('search'));
  $('lang-en').addEventListener('click', () => setLangMode('en'));
  $('lang-hi').addEventListener('click', () => setLangMode('hi'));
  $('lang-both').addEventListener('click', () => setLangMode('both'));
  $('lang-both').classList.add('active');
  $('lang-en').classList.remove('active');

  ($('date-picker') as HTMLInputElement).addEventListener('change', (ev) => {
    const value = (ev.target as HTMLInputElement).value;
    const parsed = parseInputDate(value);
    if (!parsed) return;
    state.requestedDate = parsed;
    void loadAll();
  });

  $('refresh-btn').addEventListener('click', () => {
    state.requestedDate = new Date();
    void loadAll();
  });

  const doSearch = () => {
    const title = ($('search-input') as HTMLInputElement).value.trim().replace(/ /g, '_');
    if (!title) return;
    void renderSearchResult(title);
  };
  $('search-btn').addEventListener('click', doSearch);
  ($('search-input') as HTMLInputElement).addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') doSearch();
  });

  document.querySelectorAll('[data-otd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.otdTab = (btn as HTMLElement).dataset.otd as OtdTab;
      document.querySelectorAll('[data-otd]').forEach((b) => b.classList.toggle('active', b === btn));
      renderOtd();
    });
  });

  // 60-minute auto-refresh.
  window.setInterval(() => {
    state.requestedDate = new Date();
    void loadAll();
  }, REFRESH_MINUTES * 60 * 1000);

  void loadAll();
}

init();
