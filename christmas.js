/* =====================================================================
   FGCH Media — Christmas decorations (seasonal, removable)
   Controlled by FGCH_CONFIG.christmas in config.js. See christmas.css.
   ===================================================================== */
(function () {
  'use strict';

  var cfg = window.FGCH_CONFIG && window.FGCH_CONFIG.christmas;
  if (!cfg || !cfg.enabled) return;

  function mmdd(s) { var p = String(s).split('-'); return (parseInt(p[0], 10) || 0) * 100 + (parseInt(p[1], 10) || 0); }
  var now = new Date();
  var today = (now.getMonth() + 1) * 100 + now.getDate();
  var from = mmdd(cfg.from), until = mmdd(cfg.until);
  var inSeason = from <= until ? (today >= from && today <= until) : (today >= from || today <= until);
  if (!inSeason) return;

  var root = document.documentElement;
  root.setAttribute('data-season', 'christmas');

  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }

  function init() {
    var header = document.querySelector('.site-header');
    if (!header) return;

    /* Dismissible banner (remembered for the browser session only). */
    var dismissed = false;
    try { dismissed = sessionStorage.getItem('fgch-xmas-banner') === 'closed'; } catch (e) { /* storage unavailable */ }
    if (!dismissed) {
      var banner = document.createElement('div');
      banner.className = 'xmas-banner';
      banner.setAttribute('role', 'note');
      var strong = document.createElement('strong');
      strong.textContent = 'Merry Christmas';
      banner.appendChild(strong);
      banner.appendChild(document.createTextNode(' from the Foursquare Jesus Cares Media Department.'));
      var close = document.createElement('button');
      close.type = 'button';
      close.setAttribute('aria-label', 'Dismiss Christmas message');
      close.textContent = '\u00d7';
      close.addEventListener('click', function () {
        banner.remove();
        try { sessionStorage.setItem('fgch-xmas-banner', 'closed'); } catch (e) { /* ignore */ }
      });
      banner.appendChild(close);
      header.parentNode.insertBefore(banner, header);
    }

    /* Holly sprig next to the site name. */
    var slot = header.querySelector('[data-xmas-slot]');
    if (slot) {
      var holly = svg('svg', { 'class': 'xmas-holly', viewBox: '0 0 32 32', 'aria-hidden': 'true', focusable: 'false' });
      holly.appendChild(svg('path', { d: 'M16 17c-3-5-9-6-13-3 1 5 7 8 13 3z', fill: '#3f9a6b' }));
      holly.appendChild(svg('path', { d: 'M16 17c3-5 9-6 13-3-1 5-7 8-13 3z', fill: '#2f7f56' }));
      [[13, 20], [19, 20], [16, 24]].forEach(function (p) {
        holly.appendChild(svg('circle', { cx: p[0], cy: p[1], r: '3', fill: '#e5565f' }));
      });
      slot.appendChild(holly);
    }

    /* String of lights along the bottom of the header (decorative, ignores clicks). */
    var lights = document.createElement('div');
    lights.className = 'xmas-lights';
    lights.setAttribute('aria-hidden', 'true');
    header.appendChild(lights);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
