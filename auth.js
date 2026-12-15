/* =====================================================================
   FGCH Media: password gate for the record-management pages.
   Checks the typed password against the salted PBKDF2 hash in auth.config.js.
   Note: this is a front-end gate for a static site. It keeps casual visitors
   out; it cannot replace server-side security (see the README).
   ===================================================================== */
(function () {
  'use strict';

  var F = window.FGCH;
  var cfg = window.FGCH_AUTH_CONFIG;
  var root = document.documentElement;
  var SESSION_KEY = 'fgch-admin';
  var waiting = [];
  var unlocked = false;

  function hexToBytes(hex) {
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }
  function bytesToHex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  /* PBKDF2-SHA256 -> hex. Shared with the password-change page. */
  function derive(password, saltHex, iterations) {
    if (!window.crypto || !window.crypto.subtle) return Promise.reject(new Error('insecure'));
    return crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
      .then(function (key) {
        return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: hexToBytes(saltHex), iterations: iterations }, key, 256);
      }).then(bytesToHex);
  }

  F.auth = {
    derive: derive,
    randomSalt: function () { return bytesToHex(crypto.getRandomValues(new Uint8Array(16))); },
    iterations: cfg ? cfg.iterations : 150000
  };
  F.onUnlock = function (cb) { if (unlocked) cb(); else waiting.push(cb); };

  var lockEl = null;
  function unlock() {
    unlocked = true;
    root.classList.remove('locked');
    if (lockEl) { lockEl.remove(); lockEl = null; }
    var lockBtn = document.getElementById('lockBtn');
    if (lockBtn) lockBtn.hidden = false;
    waiting.splice(0).forEach(function (cb) { cb(); });
  }

  function buildLock() {
    var main = document.querySelector('main');
    var input = F.el('input', { class: 'input', type: 'password', id: 'pw', autocomplete: 'current-password', required: true });
    var err = F.el('p', { class: 'error-text', id: 'pwError', role: 'alert', hidden: true });
    var btn = F.el('button', { type: 'submit', class: 'btn btn-primary' }, F.el('span', { class: 'btn-label', text: 'Unlock' }));
    var form = F.el('form', { novalidate: true },
      F.el('div', { class: 'field' }, F.el('label', { for: 'pw', text: 'Password' }), input, err), btn);
    lockEl = F.el('section', { class: 'wrap lock', 'aria-labelledby': 'lockTitle' },
      F.el('div', { class: 'panel' },
        F.el('h1', { id: 'lockTitle', text: 'Team only' }),
        F.el('p', { class: 'lead', text: 'Enter the password to manage records.' }),
        form));
    main.parentNode.insertBefore(lockEl, main);

    var busy = false;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return;
      var typed = input.value;
      if (!typed) { show('Enter the password.'); return; }
      busy = true; btn.disabled = true; btn.classList.add('is-loading');
      derive(typed, cfg.salt, cfg.iterations).then(function (hash) {
        if (hash === cfg.hash) {
          try { sessionStorage.setItem(SESSION_KEY, cfg.hash); } catch (x) { /* ignore */ }
          unlock();
        } else {
          input.value = '';
          show('That password is not right. Try again.');
          input.focus();
        }
      }).catch(function (x) {
        show(x && x.message === 'insecure' ? 'This page must be opened over https to check the password.' : 'Could not check the password. Try again.');
      }).then(function () { busy = false; btn.disabled = false; btn.classList.remove('is-loading'); });
    });
    function show(msg) { input.setAttribute('aria-invalid', 'true'); err.textContent = msg; err.hidden = false; }
    input.addEventListener('input', function () { input.removeAttribute('aria-invalid'); err.hidden = true; });
    input.focus();
  }

  function init() {
    var lockBtn = document.getElementById('lockBtn');
    if (lockBtn) lockBtn.addEventListener('click', function () {
      try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
      window.location.reload();
    });
    var token = null;
    try { token = sessionStorage.getItem(SESSION_KEY); } catch (e) { /* ignore */ }
    if (cfg && token && token === cfg.hash) unlock();
    else if (cfg) buildLock();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
