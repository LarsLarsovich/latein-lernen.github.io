'use strict';

// ── Rahmen jeder Seite ────────────────────────────────────────
// Jede HTML-Seite der Website lädt diese Datei und ruft am Ende App.init({...}) auf.
// Der Rahmen kümmert sich um alles, was überall gleich ist:
//   • Kopfzeile, Fußzeile und die gemeinsamen Fenster (Admins, Melden)
//   • Admin-Knöpfe ein- und ausblenden (angemeldet wird über gemeinsam/konto.js)
//   • Daten laden und aktuell halten (gemeinsam/daten.js)
//   • Wechsel zwischen den Ansichten (<main class="page">) innerhalb einer Themenseite
//
// Themenseiten hängen ihre eigenen Funktionen mit Object.assign(App, {...}) an.
const App = {

  // Adresse des Hauptordners – daraus entstehen alle Links (funktioniert in jedem Unterordner)
  ROOT: new URL('..', document.currentScript.src).href,

  // Alle Themen der Website. Die Startseite baut daraus ihre Karten.
  // Neues Thema: Ordner mit index.html anlegen und hier eine Zeile ergänzen.
  TOPICS: [
    { id: 'vokabeln',        title: 'Vokabeln',             lat: 'vocabula',      desc: 'Alle Listen durchsuchen, Formen nachschlagen und abfragen lassen' },
    { id: 'pronomina',       title: 'Pronomina',            lat: 'pronomina',     desc: 'Tabellen und Quiz zu den Pronomen' },
    { id: 'deklinationen',   title: 'Deklinationen',        lat: 'declinationes', desc: 'Die Endungen aller 5 Deklinationen, mit Erklärvideos' },
    { id: 'konjugationen',   title: 'Konjugationen',        lat: 'coniugationes', desc: 'Die 4 Konjugationen und alle Zeiten, im Aktiv und im Passiv' },
    { id: 'steigerung',      title: 'Steigerung',           lat: 'comparatio',    desc: 'Komparativ und Superlativ der Adjektive, auch die unregelmäßigen' },
    { id: 'unregelmaessige', title: 'Unregelmäßige Verben', lat: 'verba anomala', desc: 'esse, posse, ire und alle weiteren Formen zum Nachschlagen' },
    { id: 'kulturkunde',     title: 'Kulturkunde',          lat: 'res divinae',   desc: 'Die Götter mit Stammbaum und die Sage der Argonauten' },
  ],


  url(path) { return this.ROOT + path; },
  topicUrl(id) { return this.url(id + '/'); },

  // Karten der Startseite. Unter jeder Karte steht, wie viel es dort gibt (homeCounts).
  renderTopics(el) {
    el.innerHTML = this.TOPICS.map(t => `
      <a class="quiz-card topic-card" href="${this.topicUrl(t.id)}">
        <div class="topic-card-lat" lang="la">${escHtml(t.lat)}</div>
        <div class="quiz-card-name">${escHtml(t.title)}</div>
        <div class="quiz-card-desc">${escHtml(t.desc)}</div>
        <div class="topic-card-count" id="topic-count-${t.id}"></div>
        <span class="topic-card-arrow">›</span>
      </a>`).join('');
  },

  homeCounts() {
    const n = (count, one, many) => count ? `${count} ${count === 1 ? one : many}` : '';
    const words = state.vokabel.reduce((sum, t) => sum + (t.rows?.length || 0), 0);
    const text = {
      vokabeln:        words ? `${words} Vokabeln in ${n(state.vokabel.length, 'Liste', 'Listen')}` : '',
      pronomina:       n(state.pronomen.length, 'Tabelle', 'Tabellen'),
      unregelmaessige: n(state.unregelmaessige.length, 'Verb', 'Verben'),
      kulturkunde:     n(state.goetter.length, 'Gottheit', 'Gottheiten')
    };
    Object.entries(text).forEach(([id, t]) => {
      const el = document.getElementById('topic-count-' + id);
      if (el) el.textContent = t;
    });
  },

  // Kopf einer Themen-Übersicht: große Überschrift mit einer Zeile darunter
  setTopicInfo(text) {
    const el = document.getElementById('topic-info');
    if (el) el.textContent = text || '';
  },

  config: {},
  _unsubs: {},
  _prevPage: null,

  // ── Start ─────────────────────────────────────────────────
  // config = {
  //   title:       Name der Seite (steht oben in der Mitte)
  //   collections: Sammlungen, die alle sehen dürfen, z.B. ['vokabel']
  //   drafts:      Sammlungen nur für Admins, z.B. ['vokabelDrafts']
  //   onData():    wird aufgerufen, wenn Daten da sind oder sich ändern (auch bei Login/Logout)
  //   onAdd():     was der Plus-Knopf für Admins auf dieser Seite macht (weglassen = kein Plus)
  //   adminOnly:   true = Seite nur für Admins (Meldungen)
  // }
  // ── Hinweis „Neu" (erscheint einmal pro Browser) ─────────
  // Neuen Hinweis zeigen: NEWS_KEY ändern, dann sehen ihn alle wieder einmal.
  NEWS_KEY: 'news_seen_konto',

  _initNews() {
    if (this.config.adminOnly) return;
    try { if (localStorage.getItem(this.NEWS_KEY)) return; } catch (e) { return; }
    setTimeout(() => {
      if (document.getElementById('news-overlay')) return;
      // Wer schon angemeldet ist, kennt die Neuerung bereits
      if (window.Konto?.user) { this._closeNews(true); return; }
      const el = document.createElement('div');
      el.className = 'news-overlay';
      el.id = 'news-overlay';
      el.innerHTML = `
        <div class="news-modal" role="dialog" aria-modal="true" aria-labelledby="news-title">
          <button class="news-close" onclick="App._closeNews()" aria-label="Schließen">✕</button>
          <span class="news-tag">Neu</span>
          <div class="news-title" id="news-title">Konten und Rangliste</div>
          <ul class="news-list">
            <li class="news-item"><span class="news-icon">☁</span><div>
              <div class="news-item-title">Dein Fortschritt auf allen Geräten</div>
              <div class="news-item-desc">Melde dich mit E-Mail oder Google an. Deine Quiz-Ergebnisse werden gespeichert und sind auf Handy, Tablet und Computer da.</div></div></li>
            <li class="news-item"><span class="news-icon">★</span><div>
              <div class="news-item-title">Rangliste</div>
              <div class="news-item-desc">Für richtige Antworten gibt es Punkte. Vergleiche dich mit anderen. Du findest die Rangliste über dein Profil oben.</div></div></li>
            <li class="news-item"><span class="news-icon">✓</span><div>
              <div class="news-item-title">Alles bleibt freiwillig</div>
              <div class="news-item-desc">Ohne Konto kannst du die Seite wie bisher nutzen.</div></div></li>
          </ul>
          <button class="news-btn" onclick="App._closeNews(); window.Konto?.open()">Jetzt anmelden</button>
          <button class="news-later" onclick="App._closeNews()">Später</button>
        </div>`;
      el.addEventListener('click', e => { if (e.target === el) this._closeNews(); });
      document.body.appendChild(el);
    }, 1200);
  },

  _closeNews(silent) {
    try { localStorage.setItem(this.NEWS_KEY, '1'); } catch (e) {}
    document.getElementById('news-overlay')?.remove();
  },

  // Bis Ende 2026 lief hier Google Analytics: dessen Cookies bei früheren Besuchern entfernen
  _dropGoogleCookies() {
    document.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => /^_ga(_|$)/.test(n)).forEach(n =>
      ['', '; domain=.' + location.hostname].forEach(d => { document.cookie = `${n}=; max-age=0; path=/${d}`; }));
  },

  init(config) {
    this.config = config || {};
    this._buildFrame();
    window.Konto?.init();            // Anmelden-Knopf, erkennt auch Admins (gemeinsam/konto.js)
    this._bindKeys();
    this._initOrnament();
    this._initNews();
    window.Statistik?.init();        // anonyme Besucherzählung (gemeinsam/statistik.js)
    this._dropGoogleCookies();

    const loader = document.getElementById('loading-screen');
    const hide   = () => { loader.style.display = 'none'; };
    const cols   = this.config.collections || [];
    let waiting  = cols.length;
    if (!waiting) hide(); else setTimeout(hide, 6000);

    cols.forEach(key => this._listen(key, () => { if (waiting > 0 && --waiting === 0) hide(); }));
    this._setTitle(this.config.title || '');
    this.config.onData?.();
  },

  // Sammlung laden und bei jeder Änderung neu zeichnen
  _listen(key, onFirst) {
    if (this._unsubs[key]) this._unsubs[key]();
    let first = true;
    const done = () => { if (first) { first = false; onFirst?.(); } };
    this._unsubs[key] = COL[key].listen(docs => {
      state[key] = docs.sort((a, b) => (a.order || 0) - (b.order || 0));
      done();
      this.config.onData?.();
    }, err => { console.warn(key, err.message); done(); });
  },

  _stopListening(key) {
    if (this._unsubs[key]) { this._unsubs[key](); delete this._unsubs[key]; }
    state[key] = [];
  },

  // ── Kopfzeile, Fußzeile, gemeinsame Fenster ───────────────
  _buildFrame() {
    const top = document.createElement('div');
    top.innerHTML = `
<header class="topbar">
  <a class="logo" href="${this.url('')}" title="Zur Startseite">Latein</a>
  <div class="topbar-center" id="topbar-center"></div>
  <div class="topbar-right">
    <button class="add-btn hidden" id="add-btn" onclick="App.add()" title="Neu hinzufügen">+</button>
    <a class="topbar-reports-btn hidden" id="bell-btn" href="${this.topicUrl('meldungen')}">Meldungen<span class="badge" id="bell-badge" style="display:none"></span></a>
    <button class="topbar-icon-btn hidden" id="admin-settings-btn" onclick="App.openAdminSettings()" title="Admin-Verwaltung">⚙️</button>
  </div>
</header>
<div id="loading-screen" class="loading-screen">
  <div class="loading-spinner"></div>
  <div class="loading-text">Wird geladen…</div>
</div>`;
    document.body.prepend(...top.children);

    const bottom = document.createElement('div');
    bottom.innerHTML = `
<!-- Admin-Verwaltung (nur Haupt-Admin) -->
<div class="modal-overlay hidden" id="admin-settings-overlay" onclick="App.closeAdminSettings(event)">
  <div class="modal admin-settings-modal">
    <button class="modal-close" onclick="App.closeAdminSettings()">✕</button>
    <div class="modal-title">Admin-Verwaltung</div>
    <div class="admin-section-label">Bestehende Admins</div>
    <div id="admin-list"></div>
    <div class="admin-section-label admin-section-label--gap">Neuen Admin hinzufügen</div>
    <div class="field-group">
      <label>Spitzname <span class="label-note">(die Person braucht schon ein Konto auf dieser Seite)</span></label>
      <input type="text" id="new-admin-nick" class="modal-input" maxlength="20" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" />
    </div>
    <div class="create-error hidden" id="new-admin-error"></div>
    <button class="start-btn btn--mt" id="new-admin-btn" onclick="App.saveNewAdmin()">Admin hinzufügen</button>
  </div>
</div>

<!-- Fehler melden -->
<div class="modal-overlay hidden" id="report-overlay" onclick="Report.close(event)">
  <div class="modal report-modal">
    <button class="modal-close" onclick="Report.close()">✕</button>
    <div class="modal-title">Fehler melden</div>
    <div class="report-context-badge" id="report-context-display"></div>
    <div id="report-form-body">
      <div class="field-group">
        <label>Worum geht es?</label>
        <div class="report-categories" id="report-categories"></div>
        <div class="report-category-hint" id="report-category-hint"></div>
      </div>
      <div class="field-group">
        <label>Was ist falsch?</label>
        <textarea id="report-message" autocorrect="off" spellcheck="false" class="modal-input report-textarea" placeholder="Beschreibe den Fehler…"></textarea>
      </div>
      <div class="create-error hidden" id="report-error"></div>
      <button class="start-btn" id="report-send-btn" onclick="Report.send()">Melden</button>
    </div>
    <div class="report-success-screen hidden" id="report-success">
      <div class="report-success-icon">✓</div>
      <div class="report-success-text">Gesendet! Danke für deinen Hinweis.</div>
    </div>
  </div>
</div>

<div id="print-area"></div>

<footer class="site-footer">
  <a class="footer-link" href="${this.url('impressum/')}">Impressum</a>
  <span class="footer-sep">·</span>
  <a class="footer-link" href="${this.url('datenschutz/')}">Datenschutz</a>
  <span class="footer-sep">·</span>
  <span class="footer-hint">Inhalte können fehlerhaft sein – bitte bei Fehlern melden.</span>
</footer>`;
    document.body.append(...bottom.children);
  },

  // Easter Egg: das Mäanderband am Seitenrand bewegt sich beim Scrollen ganz leicht mit.
  // Gibt nur zwei Werte an das CSS weiter (--sy, --sp); die Bewegung selbst steht in style.css.
  _initOrnament() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const root = document.documentElement;
    let queued = false;
    const update = () => {
      queued = false;
      const max = root.scrollHeight - innerHeight;
      root.style.setProperty('--sy', scrollY + 'px');
      root.style.setProperty('--sp', max > 0 ? (scrollY / max).toFixed(3) : '0');
    };
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  },

  _setTitle(name) { document.getElementById('topbar-center').textContent = name || ''; },

  _bindKeys() {
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && document.getElementById('news-overlay')) { this._closeNews(); return; }
      if (e.key !== 'Enter') return;
      if (!document.getElementById('admin-settings-overlay').classList.contains('hidden') && e.target.id === 'new-admin-nick') this.saveNewAdmin();
    });
  },

  // ── Ansichten innerhalb einer Themenseite ─────────────────
  // Jede Themenseite hat mehrere <main id="page-…" class="page">; sichtbar ist immer eine.
  // "page-home" ist die Übersicht des Themas.
  _activePage() { return document.querySelector('.page.active')?.id?.replace('page-', '') || null; },
  _onHome()     { return this._activePage() === 'home'; },

  showPage(id, name) {
    const current = this._activePage();
    if (current && current !== id) this._prevPage = current === 'home' ? null : current;
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-' + id)?.classList.add('active');
    window.scrollTo(0, 0);
    this._setTitle(name || this.config.title || '');
  },

  goBack() {
    if (this._prevPage && this._prevPage !== 'home') {
      const target   = this._prevPage;
      this._prevPage = null;
      document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
      document.getElementById('page-' + target)?.classList.add('active');
      window.scrollTo(0, 0);
    } else if (this._onHome()) {
      location.href = this.url('');       // von der Themen-Übersicht zurück zur Startseite
    } else {
      this.goHome();
    }
  },

  // Zur Übersicht des aktuellen Themas
  goHome() {
    document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
    this._prevPage = null;
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-home')?.classList.add('active');
    window.scrollTo(0, 0);
    this._setTitle(this.config.title || '');
    this.config.onData?.();
  },

  // Plus-Knopf: legt direkt das an, was zur Seite gehört
  add() { this.config.onAdd?.(); },

  // ── Admins ────────────────────────────────────────────────
  // Admins melden sich wie alle anderen über „Anmelden" an. Konto (gemeinsam/konto.js) fragt danach die
  // Rolle ab und ruft _setAdmin auf: { uid, name, isSuperAdmin } oder null.
  // Die Anzeige hier ist nur Komfort – geprüft wird jede Änderung in der Datenbank (Tabelle admins).
  _setAdmin(admin) {
    const was = state.adminLoggedIn;
    state.adminLoggedIn = !!admin;
    state.currentAdmin  = admin;

    const show = (id, on) => document.getElementById(id)?.classList.toggle('hidden', !on);
    show('add-btn', !!admin && !!this.config.onAdd);
    show('bell-btn', !!admin);
    show('admin-settings-btn', !!admin && admin.isSuperAdmin);

    // Alles mit data-admin (Bearbeiten-Knöpfe in den Ansichten) nur für Admins zeigen.
    // Wichtig bei Direktlinks: die Ansicht ist oft schon offen, bevor die Anmeldung erkannt ist.
    document.body.classList.toggle('is-admin', !!admin);
    document.querySelectorAll('[data-admin]').forEach(el => el.classList.toggle('hidden', !admin));

    // Entwürfe gibt es nur für Admins
    (this.config.drafts || []).forEach(key => admin ? this._listen(key) : this._stopListening(key));

    if (admin) this.updateBellBadge();
    else document.getElementById('admin-settings-overlay').classList.add('hidden');
    if (was !== state.adminLoggedIn || this.config.adminOnly) this.config.onData?.();
  },

  // Zahl der ungelesenen Meldungen am Knopf „Meldungen"
  async updateBellBadge() {
    if (!state.adminLoggedIn) return;
    try {
      const n     = await Meldebox.unread();
      const badge = document.getElementById('bell-badge');
      badge.textContent   = n;
      badge.style.display = n > 0 ? 'block' : 'none';
    } catch (e) { console.error('updateBellBadge:', e); }
  },

  // ── Admin-Verwaltung (nur Haupt-Admin) ────────────────────
  openAdminSettings() {
    document.getElementById('new-admin-error').classList.add('hidden');
    document.getElementById('admin-settings-overlay').classList.remove('hidden');
    this.loadAdminList();
  },

  closeAdminSettings(e) {
    if (e && e.target !== document.getElementById('admin-settings-overlay')) return;
    document.getElementById('admin-settings-overlay').classList.add('hidden');
  },

  async loadAdminList() {
    const list = document.getElementById('admin-list');
    try {
      const sb    = await datenClient();
      const rows  = datenCheck(await sb.rpc('admin_list'));
      list.innerHTML = rows.map(d => `
        <div class="admin-list-row">
          <div class="admin-list-info">
            <span class="admin-list-name">${escHtml(d.nickname || d.email)}</span>
            <span class="admin-list-user">${escHtml(d.email || '')}${d.role === 'super' ? ' · Haupt-Admin' : ''}</span>
          </div>
          <div class="admin-list-actions">
            ${d.role === 'super' ? '' : `<button class="btn-danger-text" data-uid="${escHtml(d.user_id)}" onclick="App.deleteAdmin(this.dataset.uid)">Entfernen</button>`}
          </div>
        </div>`).join('') || '<div class="admin-list-empty">Keine Admins gefunden.</div>';
    } catch (e) { list.innerHTML = `<div class="admin-list-empty">Fehler: ${escHtml(e.message)}</div>`; }
  },

  // Einem bestehenden Konto Admin-Rechte geben. Gesucht wird nach dem Spitznamen, weil der eindeutig ist;
  // eine E-Mail-Adresse wäre kein Beweis, wem das Konto gehört (Adressen werden nicht bestätigt).
  async saveNewAdmin() {
    const input = document.getElementById('new-admin-nick');
    const nick  = input.value.trim();
    const err   = document.getElementById('new-admin-error');
    const fail  = msg => { err.textContent = msg; err.classList.remove('hidden'); };
    err.classList.add('hidden');
    if (!nick) return fail('Bitte den Spitznamen eingeben.');
    if (!confirm(`„${nick}“ zum Admin machen? Admins können alle Inhalte ändern und löschen.`)) return;

    const btn = document.getElementById('new-admin-btn');
    btn.disabled = true; btn.textContent = '…';
    try {
      const sb = await datenClient();
      const { error } = await sb.rpc('add_admin', { p_nickname: nick });
      if (error) throw error;
      input.value = '';
      this.loadAdminList();
    } catch (e) {
      const m = e.message || '';
      fail(m.includes('not_found')     ? 'Es gibt kein Konto mit diesem Spitznamen.'
         : m.includes('already_admin') ? 'Dieses Konto ist schon Admin.'
         : m.includes('forbidden')     ? 'Das darf nur der Haupt-Admin.'
         : 'Fehler: ' + m);
    } finally { btn.disabled = false; btn.textContent = 'Admin hinzufügen'; }
  },

  // Admin-Rechte entziehen (das Konto selbst bleibt bestehen)
  async deleteAdmin(uid) {
    if (!confirm('Diesem Konto die Admin-Rechte entziehen?')) return;
    try {
      const sb = await datenClient();
      datenCheck(await sb.rpc('remove_admin', { p_user: uid }));
      this.loadAdminList();
    } catch (e) { alert('Fehler: ' + e.message); }
  }
};
