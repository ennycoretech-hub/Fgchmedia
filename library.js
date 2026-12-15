/* =====================================================================
   FGCH Media — public library (index.html)
   Loads records from SheetLabs, then search, filter, paginate and play.
   ===================================================================== */
(function () {
  'use strict';

  var F = window.FGCH;
  var el = F.el;
  var PAGE_SIZE = (window.FGCH_CONFIG && window.FGCH_CONFIG.pageSize) || 10;

  var $ = function (id) { return document.getElementById(id); };
  var ui = {
    form: $('searchForm'), q: $('q'), year: $('year'), month: $('month'), clear: $('clearBtn'),
    status: $('status'), results: $('results'), pager: $('pager'), prev: $('prevBtn'), next: $('nextBtn'), pageInfo: $('pageInfo'),
    latest: $('latest'), latestEvent: $('latestEvent'), latestTopic: $('latestTopic'), latestMeta: $('latestMeta'), latestActions: $('latestActions'), latestPlayer: $('latestPlayer'),
    scripture: $('scripture'), scriptureRef: $('scriptureRef'), scriptureVerse: $('scriptureVerse'), scriptureVersion: $('scriptureVersion'), scriptureFrom: $('scriptureFrom'), nextVerse: $('nextVerse')
  };

  var state = { all: [], view: [], page: 1, q: '', year: '', month: '' };
  var openPlayer = null;
  var debounceTimer = null;

  /* ---------- prepare records for display and search ---------- */
  function prepare(rec) {
    var r = {
      id: rec.__id,
      event: F.str(rec.event),
      topic: F.str(rec.topic),
      minister: F.str(rec.minister),
      ref: F.str(rec.text),                                  // Bible reference lives in "text"
      verse: F.str(rec.versetext || rec.verse),               // verse wording, only if the sheet ever gets such a column
      day: F.str(rec.day), month: F.str(rec.month), year: F.str(rec.year),
      monthIdx: F.monthIndex(rec.month)
    };
    r.media = F.mediaInfo(rec.listenlink);
    r.date = F.dateLabel(r);

    var fullMonth = r.monthIdx >= 0 ? F.MONTHS[r.monthIdx] : r.month;
    r.blob = [r.event, r.topic, r.minister, r.ref, r.day, r.month, fullMonth, r.year].join(' ').toLowerCase();
    r.words = r.blob.split(/[^a-z0-9]+/).filter(Boolean);
    r.nums = (r.day + ' ' + r.year + ' ' + r.ref).match(/\d+/g) || [];
    return r;
  }

  /* ---------- search ---------- */
  function withinOneEdit(a, b) {
    if (a === b) return true;
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    var i = 0, j = 0, edits = 0;
    while (i < la && j < lb) {
      if (a.charAt(i) === b.charAt(j)) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (la > lb) i++; else if (lb > la) j++; else { i++; j++; }
    }
    return edits + (la - i) + (lb - j) <= 1;
  }

  function matchToken(r, t) {
    if (/^\d+(st|nd|rd|th)?$/.test(t)) {                      // numbers: whole-number match so "6" does not hit "2026"
      return r.nums.indexOf(t.replace(/(st|nd|rd|th)$/, '').replace(/^0+(?=\d)/, '')) !== -1 ||
             r.nums.indexOf(t.replace(/(st|nd|rd|th)$/, '')) !== -1;
    }
    if (r.blob.indexOf(t) !== -1) return true;
    if (t.length >= 5) {                                        // forgive one typo in longer words
      for (var i = 0; i < r.words.length; i++) {
        if (withinOneEdit(r.words[i], t)) return true;
      }
    }
    return false;
  }

  function applyFilters() {
    var tokens = state.q.toLowerCase().replace(/[\u2018\u2019]/g, "'").split(/\s+/).filter(Boolean);
    state.view = state.all.filter(function (r) {
      if (state.year && r.year !== state.year) return false;
      if (state.month !== '' && r.monthIdx !== Number(state.month)) return false;
      return tokens.every(function (t) { return matchToken(r, t); });
    });
  }

  /* ---------- media controls ---------- */
  var ICON_PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>';

  function closePlayer() {
    if (!openPlayer) return;
    var media = openPlayer.host.querySelector('audio, video');
    if (media) { try { media.pause(); } catch (e) { /* ignore */ } }
    openPlayer.host.replaceChildren();
    openPlayer.host.hidden = true;
    openPlayer.btn.setAttribute('aria-expanded', 'false');
    openPlayer.btn.lastChild.textContent = 'Play';
    openPlayer = null;
  }

  function buildPlayerNode(r, host) {
    var m = r.media, node;
    function fail() {
      if (host.querySelector('.player-error')) return;
      host.appendChild(el('p', { class: 'player-error', role: 'alert', text: 'This recording could not be played here. Use "Open in new tab" instead.' }));
    }
    if (m.kind === 'audio' || m.kind === 'video') {
      node = el(m.kind === 'audio' ? 'audio' : 'video', { controls: true, preload: 'metadata', src: m.url, playsinline: m.kind === 'video' });
      node.addEventListener('error', fail);
    } else {
      node = el('iframe', {
        src: m.embed, title: 'Player: ' + (r.topic || r.event || 'media'), loading: 'lazy', allowfullscreen: true,
        allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', referrerpolicy: 'strict-origin-when-cross-origin'
      });
    }
    return node;
  }

  function mediaControls(r, playerHost) {
    var m = r.media, out = [];
    var label = r.topic || r.event || 'this recording';

    if (m.kind === 'none') {
      out.push(el('span', { class: 'soon', text: 'Recording coming soon' }));
      return out;
    }
    if (m.inline) {
      var btn = el('button', { type: 'button', class: 'btn btn-primary', 'aria-expanded': 'false', 'aria-label': 'Play ' + label });
      btn.innerHTML = ICON_PLAY;
      btn.appendChild(el('span', { text: 'Play' }));
      btn.addEventListener('click', function () {
        var wasOpen = openPlayer && openPlayer.btn === btn;
        closePlayer();
        if (wasOpen) return;
        playerHost.hidden = false;
        var node = buildPlayerNode(r, playerHost);
        playerHost.appendChild(node);
        btn.setAttribute('aria-expanded', 'true');
        btn.lastChild.textContent = 'Close player';
        openPlayer = { host: playerHost, btn: btn };
        if (typeof node.play === 'function') { var p = node.play(); if (p && p.catch) p.catch(function () { /* user can press play */ }); }
      });
      out.push(btn);
      out.push(el('a', { class: 'btn btn-quiet', href: m.url, target: '_blank', rel: 'noopener noreferrer', text: 'Open in new tab' }));
    } else if (m.kind === 'internal') {
      out.push(el('a', { class: 'btn btn-primary', href: m.url, text: 'Open' }));
    } else {
      out.push(el('a', { class: 'btn btn-primary', href: m.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Open ' + label + ' in a new tab', text: 'Listen or watch' }));
    }
    return out;
  }

  /* ---------- rendering ---------- */
  var TITLES = /^(pastor|pst|pr|rev|reverend|bishop|evang|evangelist|dr|mr|mrs|ms|apostle|prophet|prophetess|elder|deacon|deaconess|min|minister|snr|sis|bro|brother|sister)\.?$/i;
  function initials(name) {
    var words = name.split(/\s+/).filter(function (w) { return w && !TITLES.test(w); });
    if (!words.length) words = name.split(/\s+/).filter(Boolean);
    return (words[0] ? words[0].charAt(0) : '') + (words[1] ? words[1].charAt(0) : '');
  }
  function tone(text) {                                   // steady colour per name, so the same minister always matches
    var h = 0;
    for (var i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 4;
    return h;
  }
  function chips(r) {
    var box = el('div', { class: 'chips' });
    if (r.minister) {
      box.appendChild(el('p', { class: 'who' },
        el('span', { class: 'avatar tone-' + tone(r.minister.toLowerCase()), 'aria-hidden': 'true', text: initials(r.minister).toUpperCase() }),
        el('span', { class: 'who-name' }, el('span', { class: 'visually-hidden', text: 'Minister: ' }), r.minister)));
    }
    var tags = el('p', { class: 'tags' });
    if (r.date) tags.appendChild(el('span', { class: 'tag' }, el('span', { class: 'visually-hidden', text: 'Date: ' }), r.date));
    if (r.ref) tags.appendChild(el('span', { class: 'tag tag-ref' }, el('span', { class: 'visually-hidden', text: 'Scripture: ' }), r.ref));
    if (tags.firstChild) box.appendChild(tags);
    return box;
  }

  function buildCard(r) {
    var host = el('div', { class: 'player-host', hidden: true });
    return el('article', { class: 'card' },
      r.event ? el('span', { class: 'pill tone-' + tone(r.event.toLowerCase()), text: r.event }) : null,
      el('h3', { class: 'card-topic', text: r.topic || 'Untitled message' }),
      chips(r),
      host,
      el('div', { class: 'card-actions' }, mediaControls(r, host)));
  }

  function renderSkeleton() {
    ui.results.replaceChildren();
    ui.results.setAttribute('aria-busy', 'true');
    ui.results.className = 'cards';
    for (var i = 0; i < 4; i++) {
      ui.results.appendChild(el('div', { class: 'card skeleton', 'aria-hidden': 'true' },
        el('span', { class: 'sk w40' }), el('span', { class: 'sk tall w90' }), el('span', { class: 'sk w70' }), el('span', { class: 'sk w40' })));
    }
    ui.status.textContent = 'Loading the library…';
    ui.pager.hidden = true;
  }

  function renderNotice(kind, title, text, actionLabel, action) {
    ui.results.replaceChildren();
    ui.results.removeAttribute('aria-busy');
    ui.results.className = '';
    var box = el('div', { class: 'notice' + (kind === 'error' ? ' is-error' : '') },
      el('h2', { text: title }), el('p', { text: text }));
    if (actionLabel) {
      var b = el('button', { type: 'button', class: 'btn' + (kind === 'error' ? ' btn-primary' : ''), text: actionLabel });
      b.addEventListener('click', action);
      box.appendChild(b);
    }
    ui.results.appendChild(box);
  }

  function pageCount() { return Math.max(1, Math.ceil(state.view.length / PAGE_SIZE)); }

  function render() {
    closePlayer();
    ui.results.removeAttribute('aria-busy');
    var total = state.view.length;
    var searching = !!(state.q || state.year || state.month !== '');
    ui.clear.hidden = !searching;

    if (!state.all.length) {
      renderNotice('empty', 'No messages yet', 'Recordings will appear here as soon as they are added. Please check back soon.');
      ui.status.textContent = '';
      ui.pager.hidden = true;
      return;
    }
    if (!total) {
      var what = state.q ? '\u201c' + state.q + '\u201d' : 'those filters';
      renderNotice('empty', 'No messages found', 'Nothing matches ' + what + '. Check the spelling, try fewer words, or search by minister, topic, event or Bible book.',
        'Clear search', clearSearch);
      ui.status.textContent = '0 messages found';
      ui.pager.hidden = true;
      return;
    }

    var pages = pageCount();
    if (state.page > pages) state.page = pages;
    var start = (state.page - 1) * PAGE_SIZE;
    var slice = state.view.slice(start, start + PAGE_SIZE);

    ui.results.className = 'cards';
    ui.results.replaceChildren.apply(ui.results, slice.map(buildCard));
    ui.status.textContent = 'Showing ' + (start + 1) + '\u2013' + (start + slice.length) + ' of ' + total + ' message' + (total === 1 ? '' : 's') +
      (searching ? ' found' : '');

    ui.pager.hidden = pages <= 1;
    ui.prev.disabled = state.page <= 1;
    ui.next.disabled = state.page >= pages;
    ui.pageInfo.firstChild.textContent = 'Page ' + state.page + ' of ' + pages;
  }

  function renderHero() {
    if (!state.all.length) return;
    var r = state.all[0];                                       // newest record
    ui.latestEvent.textContent = r.event;
    ui.latestEvent.className = 'pill tone-' + tone(r.event.toLowerCase());
    ui.latestEvent.hidden = !r.event;
    ui.latestTopic.textContent = r.topic || 'Untitled message';
    ui.latestMeta.replaceChildren.apply(ui.latestMeta, Array.prototype.slice.call(chips(r).childNodes));
    ui.latestPlayer.replaceChildren();
    ui.latestPlayer.hidden = true;
    ui.latestActions.replaceChildren.apply(ui.latestActions, mediaControls(r, ui.latestPlayer));
    ui.latest.hidden = false;

    setupVerses();
  }

  /* ---------- verse of a recent message (text from a Bible API) ---------- */
  var BIBLE = (window.FGCH_CONFIG && window.FGCH_CONFIG.bible) || {};
  var verses = { list: [], index: 0, cache: {}, token: 0 };

  /* "Acts 10:38, Daniel 11:32" -> ["Acts 10:38", "Daniel 11:32"]; "John 3:16, 18" stays together. */
  function splitReferences(ref) {
    return ref.split(/\s*;\s*|\s*,\s*(?=(?:[1-3]\s*)?[A-Za-z]{2,})/).map(function (x) { return x.trim(); }).filter(Boolean);
  }

  function fetchPassage(passage) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
    var url = (BIBLE.api || 'https://bible-api.com/') + encodeURIComponent(passage) + '?translation=' + encodeURIComponent(BIBLE.translation || 'kjv');
    return fetch(url, ctrl ? { signal: ctrl.signal } : {}).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error('status ' + res.status);
      return res.json();
    }).then(function (d) {
      var text = F.str(d && d.text).replace(/\s+/g, ' ');
      if (!text) throw new Error('empty');
      if (text.length > 380) text = text.slice(0, 380).replace(/\s+\S*$/, '') + '\u2026';
      return { text: text, reference: F.str(d.reference) || passage, version: F.str(d.translation_id || BIBLE.translation) };
    }, function (e) { clearTimeout(timer); throw e; });
  }

  function loadVerse(r) {
    if (r.verse) return Promise.resolve({ text: r.verse, reference: r.ref, version: '' });   // wording stored in the sheet wins
    if (verses.cache[r.ref]) return verses.cache[r.ref];
    var passages = splitReferences(r.ref).slice(0, 3);
    var p = passages.reduce(function (chain, passage) {
      return chain.catch(function () { return fetchPassage(passage); });
    }, Promise.reject(new Error('start')));
    verses.cache[r.ref] = p;
    p.catch(function () { delete verses.cache[r.ref]; });
    return p;
  }

  function showVerse() {
    var r = verses.list[verses.index];
    var token = ++verses.token;
    ui.scriptureRef.textContent = r.ref;
    ui.scriptureVersion.textContent = '';
    ui.scriptureVerse.textContent = 'Loading verse\u2026';
    ui.scriptureVerse.className = 'scripture-verse is-loading';
    ui.scriptureFrom.textContent = 'From \u201c' + (r.topic || r.event) + '\u201d' + (r.date ? ', ' + r.date : '');
    ui.nextVerse.hidden = verses.list.length < 2;
    ui.scripture.hidden = false;
    loadVerse(r).then(function (v) {
      if (token !== verses.token) return;
      ui.scriptureVerse.textContent = '\u201c' + v.text + '\u201d';
      ui.scriptureVerse.className = 'scripture-verse';
      ui.scriptureRef.textContent = v.reference;
      ui.scriptureVersion.textContent = v.version;
    }).catch(function () {
      if (token !== verses.token) return;
      ui.scriptureVerse.textContent = 'Open your Bible to ' + r.ref + '.';
      ui.scriptureVerse.className = 'scripture-verse';
    });
  }

  function setupVerses() {
    var n = (BIBLE.latestCount || 5);
    verses.list = state.all.filter(function (r) { return r.ref; }).slice(0, n);
    verses.index = 0;
    if (verses.list.length) showVerse();
  }
  ui.nextVerse.addEventListener('click', function () {
    if (verses.list.length < 2) return;
    verses.index = (verses.index + 1) % verses.list.length;
    showVerse();
  });

  /* ---------- URL <-> state (shareable searches) ---------- */
  function readUrl() {
    var p = new URLSearchParams(window.location.search);
    state.q = (p.get('q') || '').trim();
    state.year = /^\d{4}$/.test(p.get('year') || '') ? p.get('year') : '';
    var mo = p.get('month');
    state.month = mo !== null && /^(?:[0-9]|1[01])$/.test(mo) ? mo : '';
    state.page = Math.max(1, parseInt(p.get('page'), 10) || 1);
  }
  function writeUrl() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.year) p.set('year', state.year);
    if (state.month !== '') p.set('month', state.month);
    if (state.page > 1) p.set('page', String(state.page));
    var qs = p.toString();
    try { history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : '')); } catch (e) { /* ignore */ }
  }

  /* ---------- actions ---------- */
  function search(resetPage) {
    state.q = ui.q.value.trim();
    state.year = ui.year.value;
    state.month = ui.month.value;
    if (resetPage !== false) state.page = 1;
    applyFilters();
    writeUrl();
    render();
  }

  function clearSearch() {
    ui.q.value = ''; ui.year.value = ''; ui.month.value = '';
    search();
    ui.q.focus();
  }

  function goTo(page) {
    state.page = page;
    writeUrl();
    render();
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ui.status.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  function fillFilters() {
    var years = {};
    state.all.forEach(function (r) { if (/^\d{4}$/.test(r.year)) years[r.year] = true; });
    Object.keys(years).sort().reverse().forEach(function (y) { ui.year.appendChild(el('option', { value: y, text: y })); });
    F.MONTHS.forEach(function (m, i) { ui.month.appendChild(el('option', { value: String(i), text: m })); });
    ui.q.value = state.q; ui.year.value = state.year; ui.month.value = state.month;
    if (ui.year.value !== state.year) { state.year = ''; ui.year.value = ''; }
  }

  function load() {
    renderSkeleton();
    F.fetchRecords().then(function (rows) {
      state.all = F.sortNewestFirst(rows).map(prepare);
      fillFilters();
      applyFilters();
      renderHero();
      render();
    }).catch(function (err) {
      console.error('Library failed to load:', err);
      renderNotice('error', 'The library could not be loaded',
        F.isNetworkError(err) ? 'Check your internet connection and try again.' : 'The media database is not responding right now. Please try again in a moment.',
        'Try again', load);
      ui.status.textContent = '';
      ui.pager.hidden = true;
    });
  }

  /* ---------- wiring ---------- */
  ui.form.addEventListener('submit', function (e) { e.preventDefault(); search(); });
  ui.q.addEventListener('input', function () {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(search, 200);
  });
  ui.year.addEventListener('change', search);
  ui.month.addEventListener('change', search);
  ui.clear.addEventListener('click', clearSearch);
  ui.prev.addEventListener('click', function () { if (state.page > 1) goTo(state.page - 1); });
  ui.next.addEventListener('click', function () { if (state.page < pageCount()) goTo(state.page + 1); });

  readUrl();
  load();
})();
