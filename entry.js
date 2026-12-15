/* =====================================================================
   FGCH Media — record entry (second.html)
   One record at a time. Date fields start as today's date and stay editable.
   ===================================================================== */
(function () {
  'use strict';

  var F = window.FGCH;
  var $ = function (id) { return document.getElementById(id); };

  var form = $('entryForm');
  var submitBtn = $('submitBtn');
  var resetBtn = $('resetBtn');
  var banners = F.createBanners($('bannerHost'));

  var FIELDS = ['day', 'month', 'year', 'event', 'minister', 'topic', 'text', 'listenlink'];
  var input = {};
  FIELDS.forEach(function (name) { input[name] = $(name); });

  var existing = [];            // records already in the database (duplicate checks, suggestions)
  var busy = false;
  var lastSavedSig = '';
  var pendingLinkWarningSig = '';

  /* The database was built with these two columns for the old live feature.
     They are no longer used anywhere; new rows still send empty values so the
     row shape stays identical to every existing row. */
  var LEGACY_COLUMNS = { live: '0', livelink: '' };

  /* ---------- date defaults ---------- */
  function fillToday() {
    var t = F.todayParts();
    input.day.value = t.day;
    input.month.value = t.month;
    input.year.value = t.year;
  }

  /* ---------- validation ---------- */
  function setError(name, message) {
    var field = input[name];
    var out = $(name + 'Error');
    if (message) {
      field.setAttribute('aria-invalid', 'true');
      out.textContent = message;
      out.hidden = false;
    } else {
      field.removeAttribute('aria-invalid');
      out.textContent = '';
      out.hidden = true;
    }
  }

  function validate() {
    var v = {};
    var first = null;
    function check(name, message) {
      setError(name, message);
      if (message && !first) first = name;
    }

    v.day = F.normDay(input.day.value);
    check('day', v.day ? '' : 'Enter a day from 1 to 31, such as 6 or 6th.');
    v.month = F.normMonth(input.month.value);
    check('month', v.month ? '' : 'Enter a month, such as October.');
    v.year = F.normYear(input.year.value);
    check('year', v.year ? '' : 'Enter a four-digit year.');

    v.event = F.str(input.event.value);
    check('event', v.event ? '' : 'Enter the event or service name.');
    v.minister = F.str(input.minister.value);
    check('minister', v.minister ? '' : 'Enter the minister\u2019s name.');
    v.topic = F.str(input.topic.value);
    check('topic', v.topic ? '' : 'Enter the topic.');
    v.text = F.str(input.text.value);
    setError('text', '');

    v.listenlink = F.str(input.listenlink.value);
    check('listenlink', !v.listenlink ? 'Paste the link to the recording.'
      : (F.isValidMediaUrl(v.listenlink) ? '' : 'Enter a full link starting with https:// (or a page name such as fall.html).'));

    if (first) { input[first].focus(); return null; }
    return v;
  }

  function signature(v) {
    return [v.day, v.month, v.year, v.event, v.minister, v.topic, v.text, v.listenlink].join('|').toLowerCase();
  }

  /* ---------- duplicate protection ---------- */
  function sameText(a, b) { return F.str(a).toLowerCase() === F.str(b).toLowerCase(); }

  function findDuplicate(v) {
    for (var i = 0; i < existing.length; i++) {
      var r = existing[i];
      if (F.monthIndex(r.month) === F.monthIndex(v.month) && sameText(r.year, v.year) &&
          parseInt(r.day, 10) === parseInt(v.day, 10) &&
          sameText(r.event, v.event) && sameText(r.minister, v.minister) && sameText(r.topic, v.topic)) {
        return { type: 'record', record: r };
      }
    }
    for (var j = 0; j < existing.length; j++) {
      if (v.listenlink && sameText(existing[j].listenlink, v.listenlink)) return { type: 'link', record: existing[j] };
    }
    return null;
  }

  /* ---------- busy state ---------- */
  function setBusy(isBusy) {
    busy = isBusy;
    form.setAttribute('aria-busy', String(isBusy));
    submitBtn.disabled = isBusy;
    resetBtn.disabled = isBusy;
    submitBtn.classList.toggle('is-loading', isBusy);
    submitBtn.querySelector('.btn-label').textContent = isBusy ? 'Saving…' : 'Save record';
  }

  /* ---------- suggestions from existing records ---------- */
  function fillSuggestions() {
    [['events', 'event'], ['ministers', 'minister']].forEach(function (pair) {
      var list = $(pair[0]);
      var seen = {};
      list.replaceChildren();
      existing.forEach(function (r) {
        var val = F.str(r[pair[1]]);
        var key = val.toLowerCase();
        if (val && !seen[key]) { seen[key] = true; list.appendChild(F.el('option', { value: val })); }
      });
    });
  }

  function loadExisting() {
    F.fetchRecords().then(function (rows) { existing = rows; fillSuggestions(); })
      .catch(function (err) { console.warn('Could not load existing records for suggestions:', err); });
  }

  /* ---------- submit ---------- */
  function onSubmit(e) {
    e.preventDefault();
    if (busy) return;                                         // blocks double taps while a save is running

    banners.clear();
    var v = validate();
    if (!v) { banners.show('error', 'Check the highlighted fields', 'Fix the fields marked in red, then save again.'); return; }

    var sig = signature(v);
    if (sig === lastSavedSig) {
      banners.show('warn', 'Already saved', 'This exact record was just saved. Change a field if you want to add another one.');
      return;
    }

    var dup = findDuplicate(v);
    if (dup && dup.type === 'record') {
      banners.show('warn', 'This record already exists', 'A record with the same date, event, minister and topic is already in the library. Nothing was saved.');
      return;
    }
    if (dup && dup.type === 'link' && pendingLinkWarningSig !== sig) {
      pendingLinkWarningSig = sig;
      banners.show('warn', 'This link is already used',
        'The record \u201c' + F.str(dup.record.topic) + '\u201d already uses this listen link. If that is intended, press Save record again.');
      return;
    }

    var record = {
      day: v.day, month: v.month, year: v.year,
      event: v.event, minister: v.minister, topic: v.topic,
      text: v.text, listenlink: v.listenlink,
      live: LEGACY_COLUMNS.live, livelink: LEGACY_COLUMNS.livelink
    };

    setBusy(true);
    F.createRecord(record).then(function () {
      lastSavedSig = sig;
      pendingLinkWarningSig = '';
      existing.push(record);
      fillSuggestions();
      banners.show('success', 'Record saved', '\u201c' + v.topic + '\u201d was added to the library.', { autoDismiss: 7000 });
      clearEntryFields();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }).catch(function (err) {
      console.error('Save failed:', err);
      banners.show('error', F.isNetworkError(err) ? 'Could not reach the server' : 'Could not save the record',
        (F.isNetworkError(err)
          ? 'Check your internet connection. '
          : 'The database did not accept the record. ') + 'Your entries are still in the form, so you can press Save record to try again.');
    }).then(function () { setBusy(false); });
  }

  function clearEntryFields() {
    ['event', 'minister', 'topic', 'text', 'listenlink'].forEach(function (n) { input[n].value = ''; setError(n, ''); });
    input.event.focus({ preventScroll: true });
  }

  function onReset() {
    FIELDS.forEach(function (n) { input[n].value = ''; setError(n, ''); });
    fillToday();
    pendingLinkWarningSig = '';
    banners.clear();
    input.event.focus();
  }

  /* Keep date fields tidy when the person leaves them. */
  input.day.addEventListener('blur', function () { var n = F.normDay(input.day.value); if (n) input.day.value = n; });
  input.month.addEventListener('blur', function () { var n = F.normMonth(input.month.value); if (n) input.month.value = n; });
  FIELDS.forEach(function (n) { input[n].addEventListener('input', function () { if (input[n].getAttribute('aria-invalid')) setError(n, ''); }); });

  form.addEventListener('submit', onSubmit);
  resetBtn.addEventListener('click', onReset);

  fillToday();
  F.onUnlock(loadExisting);
})();
