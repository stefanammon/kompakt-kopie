// DE PH Redaktionssystem, Ausbaustufe 1 – Formularseite. Alle Texte werden nur per textContent gesetzt.
(function () {
  'use strict';
  var API = window.KOMPAKT_BACKEND || '';
  var KEY = 'kompakt.session';
  var $ = function (id) { return document.getElementById(id); };
  var me = null, settings = null;
  // Sichtbare Auftragsarten. TEXT ist seit 19.12.2026 stillgelegt und wird nicht mehr angezeigt; bestehende
  // TEXT-Einträge in admins.txt bleiben beim Speichern der Settings unverändert erhalten (siehe row/collect).
  var SHOWN_KINDS = ['LINK', 'THEMA'];

  var ERR = {
    BAD_EMAIL: 'Bitte eine gültige E-Mail-Adresse eingeben.',
    LOGIN_INVALID: 'Der Anmeldelink ist abgelaufen oder wurde schon benutzt. Bitte neu anfordern.',
    SESSION_INVALID: 'Bitte neu anmelden.',
    KIND_NOT_ALLOWED: 'Diese Auftragsart ist für dich derzeit nicht freigeschaltet.',
    BAD_URL: 'Bitte genau einen vollständigen Link (https://…) eingeben.',
    NOTE_TOO_LONG: 'Der Wunsch ist zu lang (höchstens 1000 Zeichen).',
    NOTE_HAS_LINK: 'Im Wunsch bitte keine Links. Der Artikel-Link gehört in das Linkfeld.',
    DAY_LIMIT: 'Dein Tageslimit ist erreicht. Morgen geht es weiter.',
    QUEUE_FULL: 'Gerade sind zu viele Aufträge offen. Bitte später erneut senden.',
    FORBIDDEN: 'Kein Zugriff.',
    CONFLICT: 'Die Rechte wurden zwischenzeitlich geändert. Bitte neu laden und erneut speichern.',
    INVALID: 'Eingaben prüfen: ',
    CONFIG_UNAVAILABLE: 'Die Rechte-Konfiguration ist gerade nicht erreichbar.',
    CONFIG_INVALID: 'Die Rechte-Konfiguration ist ungültig: ',
    BUSY: 'Der Dienst ist gerade beschäftigt. Bitte gleich noch einmal.',
    TOO_LARGE: 'Eingabe zu groß.',
    NETWORK: 'Keine Verbindung zum Redaktionssystem. Bitte später erneut versuchen.',
  };
  var STATE = { queued: 'Eingegangen', delivered: 'Beim KOMPAKT-Dienst', accepted: 'Angenommen', refused: 'Abgelehnt' };
  var REFUSED = {
    KIND_NOT_ALLOWED: 'Auftragsart nicht freigeschaltet', LIMIT: 'Tageslimit erreicht', DAY_LIMIT: 'Tageslimit erreicht',
    MULTIPLE_LINKS: 'mehr als ein Link', NOT_ALLOWED: 'Adresse nicht freigeschaltet', TOO_LARGE: 'zu lang',
  };

  function say(text, bad) { var m = $('msg'); m.textContent = text || ''; m.className = bad ? 'bad' : ''; }
  function errText(r) {
    var t = ERR[r.error] || ('Fehler: ' + r.error);
    return (r.error === 'INVALID' || r.error === 'CONFIG_INVALID') && r.detail ? t + r.detail : t;
  }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function fmt(iso) {
    if (!iso) return '–';
    var d = new Date(iso);
    return isNaN(d) ? iso : d.toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
  }
  function fmtUtc(v) {
    if (!v) return '–';
    if (/^\d+(\.\d+)?$/.test(String(v))) v = new Date(Number(v) * 1000).toISOString();   // Pi meldet Unix-Zeit
    return String(v).replace('T', ' ').replace(/(\.\d+)?Z$/, ' UTC');
  }

  function api(action, data) {
    if (!API) return Promise.resolve({ ok: false, error: 'NETWORK' });
    var body = Object.assign({ action: action }, data || {});
    var s = localStorage.getItem(KEY);
    if (s && !body.session && action !== 'login' && action !== 'exchange') body.session = s;
    return fetch(API, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'NETWORK' }; })
      .then(function (r) {
        if (!r.ok && r.error === 'SESSION_INVALID') { localStorage.removeItem(KEY); showLogin(); }
        return r;
      });
  }

  function busy(btn, on) { btn.disabled = on; }

  /* ---------- Ansichten */
  var TITLES = { vLogin: 'Anmeldung', vOrder: 'Einzelartikel', vPress: 'PhilNews', vStatus: 'Meine Aufträge', vSettings: 'Settings' };
  function show(id) {
    ['vLogin', 'vOrder', 'vPress', 'vStatus', 'vSettings'].forEach(function (v) { $(v).hidden = v !== id; });
    $('pageTitle').textContent = TITLES[id] || '';
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) { t.classList.toggle('on', t.dataset.tab === id); });
  }
  function showLogin() { me = null; $('who').hidden = true; $('tabs').hidden = true; show('vLogin'); }
  function showApp() {
    $('who').hidden = false; $('whoMail').textContent = me.email; $('tabs').hidden = false;
    $('tabSettings').hidden = !me.operator;
    $('tabPress').hidden = !me.press;
    renderKinds();
    show(me.kinds.length ? 'vOrder' : (me.operator ? 'vSettings' : 'vOrder'));
    if (!me.kinds.length && me.operator) loadSettings('');
  }

  function renderKinds() {
    var box = $('kinds'); box.textContent = '';
    SHOWN_KINDS.forEach(function (k) {
      var on = me.kinds.indexOf(k) >= 0;
      var l = el('label', null, 'kind' + (on ? '' : ' off'));
      var i = el('input'); i.type = 'radio'; i.name = 'kind'; i.value = k; i.disabled = !on; i.checked = on && k === me.kinds[0];
      l.appendChild(i); l.appendChild(document.createTextNode(k + (on ? '' : ' (gesperrt)')));
      box.appendChild(l);
    });
    $('submitBtn').disabled = !me.kinds.length;
    if (!me.kinds.length) say('Für deine Adresse ist derzeit keine Auftragsart freigeschaltet.', true);
  }

  /* ---------- Anmeldung */
  $('loginBtn').onclick = function () {
    var b = this; busy(b, true); say('');
    api('login', { email: $('email').value.trim() }).then(function (r) {
      busy(b, false);
      say(r.ok ? r.message : errText(r), !r.ok);
    });
  };
  $('logout').onclick = function () {
    api('logout').then(function () { localStorage.removeItem(KEY); say('Abgemeldet.'); showLogin(); });
  };

  /* ---------- Auftrag */
  $('note').oninput = function () { $('noteCount').textContent = String(this.value.length); };
  $('submitBtn').onclick = function () {
    var b = this, kind = (document.querySelector('input[name=kind]:checked') || {}).value;
    var url = $('url').value.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) { say(ERR.BAD_URL, true); return; }
    busy(b, true); say('Wird gesendet …'); $('receipt').hidden = true;
    api('submit', { kind: kind, url: url, note: $('note').value, renew: $('renew').checked,
                    options: $('optContext').checked ? ['einordnung'] : [] }).then(function (r) {
      busy(b, false);
      if (!r.ok) { say(errText(r), true); return; }
      say('');
      var rc = $('receipt'); rc.textContent = ''; rc.hidden = false;
      rc.appendChild(el('div', r.duplicate ? 'Dieser Link ist bereits beauftragt.' : 'Auftrag eingegangen.', 'ok'));
      rc.appendChild(el('div', 'Auftragsnummer: ' + r.id));
      if (r.url && r.url !== url) rc.appendChild(el('div', 'Weiterleitung aufgelöst, verwendet wird: ' + r.url, 'small'));
      rc.appendChild(el('div', 'Das Ergebnis kommt per Mail mit dem Knopf „Beitrag kopieren“.', 'mut small'));
      if (!r.duplicate) { $('url').value = ''; $('note').value = ''; $('noteCount').textContent = '0'; $('renew').checked = false; $('optContext').checked = false; }
    });
  };

  /* ---------- PhilNews (Pressespiegel, Entwicklungsauftrag 04) */
  $('pressBtn').onclick = function () {
    var b = this; busy(b, true); say('Wird angefordert …'); $('pressReceipt').hidden = true;
    api('press', { renew: $('pressRenew').checked }).then(function (r) {
      busy(b, false);
      if (!r.ok) { say(errText(r), true); return; }
      say('');
      var rc = $('pressReceipt'); rc.textContent = ''; rc.hidden = false;
      rc.appendChild(el('div', r.duplicate ? 'Eine PhilNews-Ausgabe ist bereits angefordert.' : 'PhilNews-Ausgabe angefordert.', 'ok'));
      rc.appendChild(el('div', 'Auftragsnummer: ' + r.id));
      rc.appendChild(el('div', 'Das Ergebnis kommt in einigen Minuten per Mail an alle Empfänger von PhilNews.', 'mut small'));
      $('pressRenew').checked = false;
    });
  };

  /* ---------- Banner */
  Array.prototype.forEach.call(document.querySelectorAll('.copyImg'), function (btn) {
    btn.onclick = function () {
      var msg = btn.closest('section').querySelector('.imgMsg');
      if (!navigator.clipboard || !window.ClipboardItem) {
        msg.textContent = 'Kopieren wird von diesem Browser nicht unterstützt. Bitte „Bild herunterladen“ nutzen oder lange auf das Bild tippen.';
        return;
      }
      var blob = fetch(btn.dataset.src, { cache: 'force-cache' }).then(function (r) { return r.blob(); });
      navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
        .then(function () { msg.textContent = 'Bild kopiert. In Facebook einfügen oder „Foto hinzufügen“.'; })
        .catch(function () { msg.textContent = 'Kopieren hat nicht geklappt. Bitte „Bild herunterladen“ nutzen oder lange auf das Bild tippen.'; });
    };
  });

  /* ---------- Status */
  function loadStatus() {
    var list = $('statusList'); list.textContent = '';
    api('status').then(function (r) {
      if (!r.ok) { say(errText(r), true); return; }
      $('piLine').textContent = r.pi && r.pi.reachable ? 'KOMPAKT-Dienst erreichbar (zuletzt ' + fmt(r.pi.seen) + ').'
        : 'KOMPAKT-Dienst holt gerade keine Aufträge ab' + (r.pi && r.pi.seen ? ' (zuletzt ' + fmt(r.pi.seen) + ')' : '') + '. Aufträge bleiben gespeichert.';
      if (!r.items.length) list.appendChild(el('li', 'Noch keine Aufträge.', 'mut'));
      r.items.forEach(function (x) {
        var li = el('li');
        var st = el('span', STATE[x.state] || x.state, 'st ' + x.state);
        li.appendChild(st);
        if (x.state === 'accepted') li.appendChild(document.createTextNode(' – Ergebnis per Mail' + (x.job_id ? ' (Auftrag ' + x.job_id + ')' : '')));
        if (x.state === 'refused') li.appendChild(document.createTextNode(' – ' + (REFUSED[x.code] || x.code || 'siehe Mail')));
        li.appendChild(el('div', x.id + ' · ' + x.kind + ' · ' + fmt(x.created), 'mut small'));
        li.appendChild(el('div', x.url, 'small'));
        list.appendChild(li);
      });
    });
  }
  $('reloadStatus').onclick = loadStatus;

  /* ---------- Settings */
  function row(a) {
    var tr = el('tr');
    var td = function (node) { var c = el('td'); c.appendChild(node); tr.appendChild(c); return node; };
    var mail = td(el('input')); mail.type = 'email'; mail.value = a.email || ''; mail.maxLength = 254; mail.dataset.f = 'email';
    mail.readOnly = !!a.email;
    // Nicht angezeigte Arten (TEXT) unverändert mitführen, damit sie beim Speichern nicht still entfallen.
    tr.dataset.kept = (a.kinds || []).filter(function (k) { return SHOWN_KINDS.indexOf(k) < 0; }).join(',');
    SHOWN_KINDS.forEach(function (k) {
      var c = td(el('input')); c.type = 'checkbox'; c.dataset.k = k; c.checked = (a.kinds || []).indexOf(k) >= 0;
      var enabled = settings.enabled_kinds.indexOf(k) >= 0;
      if (!enabled) { c.disabled = true; c.title = 'In Ausbaustufe 1 gesperrt'; }
    });
    var lim = td(el('input')); lim.type = 'number'; lim.min = 0; lim.max = 100; lim.step = 1; lim.dataset.f = 'limit';
    lim.value = a.limit === null || a.limit === undefined ? '' : String(a.limit); lim.placeholder = String(settings.default_day_limit);
    var act = td(el('input')); act.type = 'checkbox'; act.dataset.f = 'active'; act.checked = a.active !== false;
    var prs = td(el('input')); prs.type = 'checkbox'; prs.dataset.f = 'press'; prs.checked = !!a.press;
    prs.title = 'Darf PhilNews anfordern und empfängt die Ausgaben';
    var del = td(el('button', 'Entfernen', 'link')); del.onclick = function () { tr.remove(); };
    return tr;
  }
  function collect() {
    return Array.prototype.map.call(document.querySelectorAll('#adm tbody tr'), function (tr) {
      var q = function (s) { return tr.querySelector(s); };
      var shown = Array.prototype.filter.call(tr.querySelectorAll('[data-k]'), function (c) { return c.checked; }).map(function (c) { return c.dataset.k; });
      var kept = tr.dataset.kept ? tr.dataset.kept.split(',') : [];
      return {
        email: q('[data-f=email]').value.trim(),
        kinds: shown.concat(kept),
        limit: q('[data-f=limit]').value === '' ? null : Number(q('[data-f=limit]').value),
        active: q('[data-f=active]').checked,
        press: q('[data-f=press]').checked,
      };
    }).filter(function (a) { return a.email; });
  }
  function loadSettings(done) {
    say('Settings werden geladen …');
    api('settings_get').then(function (r) {
      if (!r.ok) { say(errText(r), true); return; }
      say(done || ''); settings = r;
      $('defLimit').textContent = String(r.default_day_limit);
      var tb = document.querySelector('#adm tbody'); tb.textContent = '';
      r.admins.forEach(function (a) { tb.appendChild(row(a)); });
      var m = $('setMeta'); m.textContent = '';
      var h = r.history[0];
      m.appendChild(el('div', 'Gespeicherter Stand: ' + (r.revision ? r.revision.slice(0, 7) : '–') + (h ? ' vom ' + fmtUtc(h.date) : '')));
      if (!r.pi) m.appendChild(el('div', 'Pi: hat sich noch nicht gemeldet.', 'warn'));
      else {
        m.appendChild(el('div', r.pi.in_sync ? 'Pi: Stand angewendet (' + (r.pi.revision || '').slice(0, 7) + ', ' + fmtUtc(r.pi.applied_at) + ')'
          : 'Pi: noch nicht angewendet (Pi hat ' + ((r.pi.revision || '–').slice(0, 7)) + ', Übernahme meist innerhalb von 2 Minuten)', r.pi.in_sync ? 'ok' : 'warn'));
        m.appendChild(el('div', 'Pi zuletzt gemeldet: ' + fmtUtc(r.pi.seen) + (r.pi.reachable ? '' : ' (nicht erreichbar)') + ' · letzte Prüfung: ' + fmtUtc(r.pi.checked_at), 'mut'));
        if (r.pi.error) m.appendChild(el('div', 'Pi meldet: ' + r.pi.error, 'warn'));
      }
      var hl = $('hist'); hl.textContent = '';
      r.history.forEach(function (c, i) {
        var li = el('li');
        li.appendChild(el('div', fmtUtc(c.date) + ' · ' + c.revision.slice(0, 7) + (i === 0 ? ' (aktuell)' : '')));
        li.appendChild(el('div', c.message, 'mut small'));
        if (i > 0) {
          var b = el('button', 'Auf diesen Stand zurücksetzen', 'sec');
          b.onclick = function () {
            if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Wirklich zurücksetzen? Nochmal tippen'; return; }
            busy(b, true);
            api('settings_rollback', { revision: c.revision, blob_sha: settings.blob_sha }).then(function (x) {
              if (!x.ok) { busy(b, false); say(errText(x), true); return; }
              loadSettings('Zurückgesetzt. Der Pi übernimmt den Stand automatisch.');
            });
          };
          li.appendChild(b);
        }
        hl.appendChild(li);
      });
    });
  }
  $('addRow').onclick = function () {
    var tr = row({ email: '', kinds: ['LINK'], limit: null, active: true });
    document.querySelector('#adm tbody').appendChild(tr);
    tr.querySelector('[data-f=email]').readOnly = false; tr.querySelector('[data-f=email]').focus();
  };
  $('saveBtn').onclick = function () {
    var b = this; busy(b, true); say('Wird gespeichert …');
    api('settings_save', { admins: collect(), blob_sha: settings.blob_sha, message: $('setMsg').value }).then(function (r) {
      busy(b, false);
      if (!r.ok) { say(errText(r), true); return; }
      $('setMsg').value = '';
      loadSettings(r.unchanged ? 'Keine Änderung.' : 'Gespeichert (' + r.revision.slice(0, 7) + '). Der Pi übernimmt den Stand automatisch.');
    });
  };

  Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
    t.onclick = function () {
      say(''); show(t.dataset.tab);
      if (t.dataset.tab === 'vStatus') loadStatus();
      if (t.dataset.tab === 'vSettings') loadSettings('');
    };
  });

  /* ---------- Start */
  $('today').textContent = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  function start() {
    if (!API) { showLogin(); say('Das Redaktionssystem ist noch nicht eingerichtet.', true); $('loginBtn').disabled = true; return; }
    var m = /^#login=([a-f0-9]{64})$/.exec(location.hash);
    if (m) {
      history.replaceState(null, '', location.pathname);
      say('Anmeldung …');
      api('exchange', { token: m[1] }).then(function (r) {
        if (!r.ok) { showLogin(); say(errText(r), true); return; }
        localStorage.setItem(KEY, r.session); me = r.me; say('Angemeldet.'); showApp();
      });
      return;
    }
    if (!localStorage.getItem(KEY)) { showLogin(); return; }
    api('me').then(function (r) {
      if (!r.ok) { if (r.error !== 'SESSION_INVALID') { showLogin(); say(errText(r), true); } return; }
      me = r.me; showApp();
    });
  }
  start();
})();
