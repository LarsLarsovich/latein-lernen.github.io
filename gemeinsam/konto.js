'use strict';

// ── Konto: Anmeldung, Punkte, Rangliste, Admin-Erkennung (Supabase) ────
// Ohne Konto funktioniert die ganze Website wie bisher; mit Konto zählen die Punkte
// aus dem Vokabel-Quiz „Eingeben" und der Fortschritt wird gesichert.
//
// Admins nutzen denselben Login: steht das Konto in der Tabelle "admins", erscheinen die Admin-Knöpfe von selbst.
// Alles liegt in Supabase (Projekt "latein-lernen"); die Lerninhalte lädt gemeinsam/daten.js. Der Schlüssel unten ist ein öffentlicher "publishable key" – das ist
// so vorgesehen; geschützt wird über Row Level Security und die Funktionen in der Datenbank:
//   profiles       öffentlich lesbar: Spitzname + Punkte (Rangliste). Schreiben nur über Funktionen.
//   progress       privat: Quiz-Ergebnisse der Listenkarten
//   daily_awards   intern: Tageszähler pro Vokabel (Obergrenzen werden auf dem Server geprüft)
//   Funktionen     set_nickname, award_points, award_bonus, my_daily, my_role, remove_profile, delete_my_account,
//                  admin_list, add_admin, remove_admin (nur Haupt-Admin)
const Konto = {

  SUPABASE_URL: 'https://rcggqcaojqdgugfxbtjg.supabase.co',
  SUPABASE_KEY: 'sb_publishable_X0jjDYAk4SZqQ33qC2F9PQ_IaEGEGio',
  LIB_URL:      'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js',

  // Punkte pro richtig beantworteter Vokabel (beim ersten Treffer im Durchgang).
  // Die verbindlichen Werte stehen in der Datenbankfunktion award_points – hier nur für die Anzeige.
  POINTS: { 'lat-de': 1, 'de-lat': 3 },
  // Bonus für eine fehlerfreie einzelne Vokabelliste (alles beim 1. Versuch richtig), höchstens BONUS_CAP× je Liste und Richtung am Tag
  BONUS: { 'lat-de': 10, 'de-lat': 50 },
  BONUS_CAP: 3,
  DAILY_CAP: 3,          // dieselbe Vokabel zählt je Richtung höchstens so oft pro Tag
  FLUSH_MS: 6000,        // Punkte werden gesammelt und alle paar Sekunden gesendet

  sb: null,              // Supabase-Client (null = nicht geladen)
  user: null,            // angemeldetes Konto
  profile: null,         // { nickname, points } – null = kein Spitzname / nicht geladen
  results: {},           // Quiz-Ergebnisse je Vokabelliste – nur Cloud (nur gefüllt, wenn angemeldet)
  _resultsLoaded: false, // Ergebnisse wurden erfolgreich aus der Cloud geladen (erst dann darf geschrieben werden)
  _pendingResults: {},   // Ergebnisse, die vor dem Laden fertig wurden; werden danach gesendet
  ready: false,          // Anmeldestatus ist geklärt
  rank: null,
  _daily: {},            // heutige Treffer pro Vokabel (für die Anzeige)
  _queue: [],            // Punkte, die noch nicht gesendet sind: [{mode, key}]
  _timer: null,
  _sending: false,
  _view: 'login',
  _listeners: [],
  _clientPromise: null,

  // ── Start (von App.init aufgerufen) ───────────────────────
  init() {
    if (this._inited) return;
    this._inited = true;
    const right = document.querySelector('.topbar-right');
    if (right) {
      const btn = document.createElement('button');
      btn.className = 'topbar-reports-btn konto-btn';
      btn.id = 'konto-btn';
      btn.type = 'button';
      btn.onclick = () => this.open();
      right.prepend(btn);
    }
    const wrap = document.createElement('div');
    wrap.innerHTML = `
<div class="modal-overlay hidden" id="konto-overlay" onclick="Konto.close(event)">
  <div class="modal login-modal konto-modal">
    <button class="modal-close" onclick="Konto.close()">✕</button>

    <div id="konto-view-login">
      <div class="modal-title">Anmelden</div>
      <p class="konto-intro">Mit Konto sammelst du Punkte für die Rangliste und dein Fortschritt bleibt gesichert. Ohne Konto kannst du alles andere weiter nutzen.</p>
      <button class="outline-btn konto-google" id="konto-google-btn" onclick="Konto.loginGoogle()">
        <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
        Mit Google anmelden
      </button>
      <div class="konto-or"><span>oder mit E-Mail</span></div>
      <div class="field-group">
        <label>E-Mail</label>
        <input type="email" id="konto-email" class="modal-input" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" />
      </div>
      <div class="field-group">
        <label>Passwort <span class="label-note">(mindestens 6 Zeichen)</span></label>
        <input type="password" id="konto-pass" class="modal-input" placeholder="••••••••" autocomplete="current-password" />
      </div>
      <div class="login-error hidden" id="konto-error"></div>
      <div class="report-success hidden" id="konto-info"></div>
      <div class="konto-actions">
        <button class="start-btn" id="konto-login-btn" onclick="Konto.loginEmail()">Anmelden</button>
        <button class="outline-btn" id="konto-register-btn" onclick="Konto.registerEmail()">Neues Konto</button>
      </div>
      <button class="konto-link" onclick="Konto.resetPassword()">Passwort vergessen?</button>
      <p class="konto-intro konto-intro--small konto-legal">Mit einem neuen Konto stimmst du den <a href="${App.url('datenschutz/')}#regeln">Nutzungsregeln</a> zu. Was gespeichert wird, steht im <a href="${App.url('datenschutz/')}">Datenschutz</a>.</p>
    </div>

    <div id="konto-view-nick" class="hidden">
      <div class="modal-title">Dein Spitzname</div>
      <p class="konto-intro">So erscheinst du in der Rangliste. Alle können ihn sehen, deshalb bitte keinen echten Namen und nichts Unpassendes. 3–20 Zeichen: Buchstaben, Ziffern, Leerzeichen, <code>_</code> <code>-</code> <code>.</code></p>
      <div class="field-group">
        <label>Spitzname</label>
        <input type="text" id="konto-nick" class="modal-input" maxlength="20" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" />
      </div>
      <div class="login-error hidden" id="konto-nick-error"></div>
      <div class="konto-actions">
        <button class="start-btn" id="konto-nick-btn" onclick="Konto.saveNickname()">Speichern</button>
        <button class="outline-btn hidden" id="konto-nick-cancel" onclick="Konto.showView('account')">Abbrechen</button>
      </div>
      <button class="konto-link" id="konto-nick-logout" onclick="Konto.logout()">Abmelden</button>
    </div>

    <div id="konto-view-account" class="hidden">
      <div class="modal-title">Mein Konto</div>
      <div class="konto-card">
        <div class="konto-card-name" id="konto-acc-name"></div>
        <div class="konto-card-points"><span id="konto-acc-points">0</span> Punkte</div>
        <div class="konto-card-rank" id="konto-acc-rank"></div>
      </div>
      <p class="konto-intro konto-intro--small">Punkte gibt es im Vokabel-Quiz „Eingeben": ${this.POINTS['lat-de']} pro Vokabel für Latein → Deutsch, ${this.POINTS['de-lat']} für Deutsch → Latein. Eine Vokabelliste zählt pro Richtung höchstens ${this.DAILY_CAP}× am Tag. Alles beim 1. Versuch richtig: +${this.BONUS['lat-de']} Bonus (Latein → Deutsch) bzw. +${this.BONUS['de-lat']} (Deutsch → Latein), nur bei einer einzelnen Liste.</p>
      <div class="konto-actions konto-actions--col">
        <a class="start-btn konto-rank-link" href="${(typeof App !== 'undefined' ? App.topicUrl('rangliste') : '#')}">Rangliste anzeigen</a>
        <button class="outline-btn" onclick="Konto.editNickname()">Spitzname ändern</button>
        <button class="outline-btn" id="konto-pass-btn" onclick="Konto.openPassword()">Passwort ändern</button>
        <button class="outline-btn" onclick="Konto.logout()">Abmelden</button>
      </div>
    </div>

    <div id="konto-view-pass" class="hidden">
      <div class="modal-title">Neues Passwort</div>
      <div class="field-group">
        <label>Neues Passwort <span class="label-note">(mindestens 6 Zeichen)</span></label>
        <input type="password" id="konto-newpass" class="modal-input" placeholder="••••••••" autocomplete="new-password" />
      </div>
      <div class="login-error hidden" id="konto-pass-error"></div>
      <div class="report-success hidden" id="konto-pass-ok">✓ Gespeichert!</div>
      <div class="konto-actions">
        <button class="start-btn" id="konto-pass-save" onclick="Konto.savePassword()">Speichern</button>
        <button class="outline-btn" onclick="Konto.closePassword()">Abbrechen</button>
      </div>
    </div>

    <div id="konto-view-delete" class="hidden">
      <div class="modal-title">Konto löschen?</div>
      <p class="konto-intro">Dein Spitzname, deine Punkte und dein gesicherter Fortschritt werden endgültig gelöscht. Das lässt sich nicht rückgängig machen. Die Website kannst du danach wie immer ohne Konto nutzen.</p>
      <div class="login-error hidden" id="konto-del-error"></div>
      <div class="konto-actions konto-actions--col">
        <button class="danger-btn" id="konto-del-confirm" onclick="Konto.deleteAccount()">Ja, Konto endgültig löschen</button>
        <button class="outline-btn" onclick="Konto.cancelDelete()">Abbrechen</button>
      </div>
    </div>
  </div>
</div>`;
    document.body.append(...wrap.children);

    document.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || document.getElementById('konto-overlay').classList.contains('hidden')) return;
      if (this._view === 'login') this.loginEmail();
      else if (this._view === 'nick') this.saveNickname();
      else if (this._view === 'pass') this.savePassword();
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.flush(); });
    addEventListener('pagehide', () => this.flush());
    const footer = document.querySelector('.site-footer');
    if (footer) {
      const sep = document.createElement('span');
      sep.className = 'footer-sep hidden'; sep.id = 'konto-del-sep'; sep.textContent = '·';
      const del = document.createElement('button');
      del.className = 'footer-link footer-admin footer-konto-del hidden';
      del.id = 'konto-del-btn'; del.type = 'button'; del.textContent = 'Konto löschen';
      del.onclick = () => this.askDelete();
      footer.append(sep, del);
    }
    this._renderButton();
    this._connect();
  },

  onChange(fn) { this._listeners.push(fn); },
  // Anmeldestatus oder Ergebnisse haben sich geändert: Seite neu zeichnen (die Listenkarten zeigen den Fortschritt)
  _emitAuth() { this._emit(); try { if (typeof App !== 'undefined') App.config?.onData?.(); } catch (e) { console.error(e); } },
  _emit() { this._renderButton(); this._listeners.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); },

  // ── Verbindung zu Supabase ────────────────────────────────
  // Die Bibliothek wird beim Start nachgeladen. Schlägt das fehl (offline), läuft die Seite ohne Konto weiter.
  client() {
    if (!this._clientPromise) {
      this._clientPromise = new Promise(resolve => {
        const make = () => {
          try {
            this.sb = window.supabase.createClient(this.SUPABASE_URL, this.SUPABASE_KEY, {
              auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
            });
            resolve(this.sb);
          } catch (e) { console.error('Supabase:', e); resolve(null); }
        };
        if (window.supabase) return make();
        const s = document.createElement('script');
        s.src = this.LIB_URL;
        s.onload = make;
        s.onerror = () => { console.warn('Supabase konnte nicht geladen werden.'); resolve(null); };
        document.head.appendChild(s);
      });
    }
    return this._clientPromise;
  },

  async _connect() {
    const sb = await this.client();
    if (!sb) { this.ready = true; this._setAdmin(null); this._emitAuth(); return; }
    // INITIAL_SESSION kommt einmal beim Start (auch ohne Anmeldung), danach bei Login/Logout.
    sb.auth.onAuthStateChange((event, session) => {
      // Nicht direkt in diesem Callback auf Supabase warten (Supabase-Hinweis: Verklemmung) → kurz verschieben
      setTimeout(async () => {
        if (event === 'PASSWORD_RECOVERY') {       // Link aus „Passwort vergessen?"
          this._wantPass = true;
          if (this.ready && this.user) { this.openPassword(); return; }
        }
        this._onSession(session);
      }, 0);
    });
  },

  async _onSession(session) {
    const user = session?.user || null;
    if (!user) {
      this.user = null; this.profile = null; this.rank = null;
      this._daily = {}; this.results = {}; this._pendingResults = {}; this._resultsLoaded = false;
      this.ready = true; this._setAdmin(null); this._emitAuth();
      return;
    }
    if (this.user && this.user.id === user.id) { this.user = user; return; }   // gleiche Person, nur Token erneuert
    this._setAdmin(null);                    // anderes Konto: Rechte erst nach der Prüfung
    this.user = user; this.profile = null; this.uncounted = false; this.results = {}; this._resultsLoaded = false; this.ready = false; this._emitAuth();
    await this._load();
  },

  async _load() {
    const sb = this.sb, uid = this.user.id;
    try {
      // Die Rolle hängt nicht am Rest: Admin bleibt man auch, wenn z.B. der Fortschritt nicht lädt
      const [prof, prog, daily, role, uncounted] = await Promise.all([
        sb.from('profiles').select('nickname, points').eq('user_id', uid).maybeSingle(),
        sb.from('progress').select('results').eq('user_id', uid).maybeSingle(),
        sb.rpc('my_daily'),
        sb.rpc('my_role'),
        sb.rpc('is_uncounted')               // eigenes Konto des Betreibers: Besuche nicht zählen
      ]);
      if (this.user?.id !== uid) return;     // inzwischen abgemeldet oder anderes Konto
      this._setAdmin(role.data ? { uid, name: prof.data?.nickname || this.user.email || '', isSuperAdmin: role.data === 'super' } : null);
      this.uncounted = uncounted.data !== false;      // im Zweifel (Fehler) lieber nicht zählen
      if (prof.error) throw prof.error;
      if (prog.error) throw prog.error;
      this._daily = daily.data || {};
      this.profile = {
        nickname: prof.data?.nickname || null,
        points:   prof.data?.points || 0
      };
      this.results = prog.data?.results || {};     // angemeldet zählt nur die Cloud, nichts aus dem Browser
      this._resultsLoaded = true;
      const pend = this._pendingResults; this._pendingResults = {};
      if (Object.keys(pend).length) { Object.assign(this.results, pend); this._pushResults(); }
      this._queue = this._readQueue();
      this.ready = true;
      this._emitAuth();
      if (this._wantPass) this.openPassword();
      else if (!this.profile.nickname) { this.open(); }
      else { this._closeLogin(); this._loadRank(); if (this._queue.length) this._schedule(); }
    } catch (e) {
      console.error('Konto laden:', e);
      this.profile = null; this.ready = true; this._emitAuth();
      this._closeLogin();
    }
  },

  _setAdmin(admin) { if (typeof App !== 'undefined') App._setAdmin(admin); },

  // Nach erfolgreicher Anmeldung das Anmelde-Fenster schließen (andere Ansichten bleiben, wie sie sind)
  _closeLogin() {
    if (this._view === 'login') document.getElementById('konto-overlay')?.classList.add('hidden');
  },

  // ── Anmelden / Registrieren ───────────────────────────────
  _err(msg, id = 'konto-error') {
    const el = document.getElementById(id);
    el.textContent = msg; el.classList.toggle('hidden', !msg);
    document.getElementById('konto-info').classList.add('hidden');
  },

  _authMsg(e) {
    const t = ((e && (e.code || e.message)) || '').toLowerCase();
    if (t.includes('invalid login') || t.includes('invalid_credentials')) return 'E-Mail oder Passwort stimmt nicht.';
    if (t.includes('already registered') || t.includes('user_already_exists')) return 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.';
    if (t.includes('email not confirmed') || t.includes('email_not_confirmed')) return 'Bitte bestätige zuerst deine E-Mail (Link im Postfach, auch im Spam-Ordner nachsehen).';
    if (t.includes('password') && t.includes('characters')) return 'Das Passwort braucht mindestens 6 Zeichen.';
    if (t.includes('weak_password')) return 'Das Passwort ist zu schwach. Bitte ein längeres wählen.';
    if (t.includes('invalid') && t.includes('email')) return 'Das ist keine gültige E-Mail-Adresse.';
    if (t.includes('rate limit') || t.includes('over_email_send_rate_limit') || t.includes('too many')) return 'Zu viele Versuche. Bitte warte kurz.';
    if (t.includes('provider is not enabled') || t.includes('unsupported provider')) return 'Google-Login ist in Supabase noch nicht eingeschaltet (siehe SICHERHEIT.md).';
    if (t.includes('fetch') || t.includes('network')) return 'Keine Verbindung. Bitte später nochmal versuchen.';
    return 'Fehler: ' + ((e && e.message) || t);
  },

  _setBusy(on) {
    ['konto-google-btn', 'konto-login-btn', 'konto-register-btn'].forEach(id => { const b = document.getElementById(id); if (b) b.disabled = on; });
  },

  // Adresse, zu der man nach der Anmeldung zurückkommt (die aktuelle Seite)
  _back() { return location.origin + location.pathname; },

  async loginGoogle() {
    const sb = await this.client();
    if (!sb) { this._err('Die Anmeldung ist gerade nicht erreichbar.'); return; }
    this._err(''); this._setBusy(true);
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: this._back() } });
    if (error) { this._err(this._authMsg(error)); this._setBusy(false); }
    // Bei Erfolg wechselt der Browser zu Google und kommt danach zurück.
  },

  _creds() {
    const email = document.getElementById('konto-email').value.trim();
    const pass  = document.getElementById('konto-pass').value;
    if (!email || !pass) { this._err('Bitte E-Mail und Passwort eingeben.'); return null; }
    return { email, pass };
  },

  async loginEmail() {
    const c = this._creds(); if (!c) return;
    const sb = await this.client();
    if (!sb) { this._err('Die Anmeldung ist gerade nicht erreichbar.'); return; }
    this._err(''); this._setBusy(true);
    const { error } = await sb.auth.signInWithPassword({ email: c.email, password: c.pass });
    this._setBusy(false);
    if (error) this._err(this._authMsg(error));
    else document.getElementById('konto-pass').value = '';
  },

  async registerEmail() {
    const c = this._creds(); if (!c) return;
    if (c.pass.length < 6) { this._err('Das Passwort braucht mindestens 6 Zeichen.'); return; }
    const sb = await this.client();
    if (!sb) { this._err('Die Anmeldung ist gerade nicht erreichbar.'); return; }
    this._err(''); this._setBusy(true);
    const { data, error } = await sb.auth.signUp({ email: c.email, password: c.pass, options: { emailRedirectTo: this._back() } });
    this._setBusy(false);
    if (error) { this._err(this._authMsg(error)); return; }
    document.getElementById('konto-pass').value = '';
    // Mit eingeschalteter E-Mail-Bestätigung gibt es noch keine Sitzung
    if (!data.session) {
      const info = document.getElementById('konto-info');
      info.textContent = 'Fast fertig: Wir haben dir eine E-Mail geschickt. Klicke auf den Link darin (auch im Spam-Ordner nachsehen), dann bist du angemeldet.';
      info.classList.remove('hidden');
    }
  },

  async resetPassword() {
    const email = document.getElementById('konto-email').value.trim();
    if (!email) { this._err('Bitte zuerst deine E-Mail eintragen.'); return; }
    const sb = await this.client();
    if (!sb) return;
    this._err('');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: this._back() });
    if (error) { this._err(this._authMsg(error)); return; }
    const info = document.getElementById('konto-info');
    info.textContent = 'Wenn es ein Konto gibt, ist eine E-Mail zum Zurücksetzen unterwegs (auch im Spam-Ordner nachsehen).';
    info.classList.remove('hidden');
  },

  async logout() {
    await this.flush();
    this.close();
    await this.sb?.auth.signOut({ scope: 'local' });   // nur dieses Gerät; ohne scope wäre man überall abgemeldet
  },

  // ── Passwort ändern (auch nach „Passwort vergessen?") ─────
  openPassword() {
    this._wantPass = false;
    document.getElementById('konto-newpass').value = '';
    document.getElementById('konto-pass-ok').classList.add('hidden');
    this._err('', 'konto-pass-error');
    this.showView('pass');
    document.getElementById('konto-overlay').classList.remove('hidden');
    setTimeout(() => document.getElementById('konto-newpass').focus(), 80);
  },

  closePassword() { this.profile?.nickname ? this.showView('account') : this.open(); },

  async savePassword() {
    const pass = document.getElementById('konto-newpass').value;
    this._err('', 'konto-pass-error');
    if (pass.length < 6) { this._err('Das Passwort braucht mindestens 6 Zeichen.', 'konto-pass-error'); return; }
    const btn = document.getElementById('konto-pass-save');
    if (btn.disabled) return;
    btn.disabled = true;
    const { error } = await this.sb.auth.updateUser({ password: pass });
    btn.disabled = false;
    if (error) {
      this._err((error.code || '') === 'same_password' ? 'Das ist schon dein aktuelles Passwort.' : this._authMsg(error), 'konto-pass-error');
      return;
    }
    document.getElementById('konto-newpass').value = '';
    document.getElementById('konto-pass-ok').classList.remove('hidden');
    setTimeout(() => { if (this._view === 'pass') this.closePassword(); }, 1200);
  },

  // ── Konto löschen ─────────────────────────────────────────
  // Der Knopf steht in der Fußzeile (nur sichtbar, wenn man angemeldet ist). Gelöscht wird in der
  // Datenbankfunktion delete_my_account: Login, Spitzname, Punkte und Fortschritt verschwinden.
  askDelete() {
    if (!this.user) return;
    this._err('', 'konto-del-error');
    document.getElementById('konto-del-confirm').disabled = false;
    this.showView('delete');
    document.getElementById('konto-overlay').classList.remove('hidden');
  },

  cancelDelete() {
    if (this.profile?.nickname) this.showView('account'); else this.close();
  },

  async deleteAccount() {
    if (!this.user || !this.sb) return;
    const btn = document.getElementById('konto-del-confirm');
    btn.disabled = true;
    this._err('', 'konto-del-error');
    const uid = this.user.id;
    await this.flush();                       // offene Punkte noch senden, damit danach nichts mehr ankommt
    clearTimeout(this._timer); this._timer = null;
    const { error } = await this.sb.rpc('delete_my_account');
    if (error) {
      this._err('Das Konto konnte nicht gelöscht werden. Bitte versuche es später noch einmal.', 'konto-del-error');
      btn.disabled = false;
      return;
    }
    this._queue = [];
    try { localStorage.removeItem('konto_queue_' + uid); } catch (e) {}
    await this.sb.auth.signOut({ scope: 'local' });   // Konto gibt es nicht mehr: nur hier im Browser abmelden
    this.close();
  },

  // ── Spitzname ─────────────────────────────────────────────
  editNickname() {
    document.getElementById('konto-nick').value = this.profile?.nickname || '';
    document.getElementById('konto-nick-cancel').classList.remove('hidden');
    this.showView('nick');
  },

  async saveNickname() {
    if (!this.user || !this.sb) return;
    const raw  = document.getElementById('konto-nick').value.replace(/\s+/g, ' ').trim();
    const fail = msg => this._err(msg, 'konto-nick-error');
    this._err('', 'konto-nick-error');
    if (raw.length < 3 || raw.length > 20)       return fail('Der Spitzname braucht 3 bis 20 Zeichen.');
    if (!/^[A-Za-z0-9ÄÖÜäöüß _.\-]+$/.test(raw)) return fail('Erlaubt sind Buchstaben, Ziffern, Leerzeichen und _ - .');
    if (this.profile?.nickname === raw)          { this.showView('account'); return; }
    const btn = document.getElementById('konto-nick-btn');
    btn.disabled = true;
    try {
      const { error } = await this.sb.rpc('set_nickname', { p_nickname: raw });
      if (error) throw error;
      this.profile = { ...(this.profile || { points: 0 }), nickname: raw };
      // Zum ersten Mal einen Namen gewählt: Punkte und Rang vom Server holen
      const { data } = await this.sb.from('profiles').select('points').eq('user_id', this.user.id).maybeSingle();
      if (data) this.profile.points = data.points;
      this._emit(); this._loadRank();
      this.showView('account');
      if (this._queue.length) this._schedule();
    } catch (e) {
      const m = e.message || '';
      fail(m.includes('nickname_taken')   ? 'Diesen Spitznamen gibt es schon. Bitte einen anderen wählen.'
         : m.includes('nickname_invalid') ? 'Erlaubt sind 3–20 Buchstaben, Ziffern, Leerzeichen und _ - .'
         : 'Fehler: ' + m);
    } finally { btn.disabled = false; }
  },

  // ── Punkte ────────────────────────────────────────────────
  // Wird vom Quiz aufgerufen. Gibt die (voraussichtlichen) Punkte zurück, 0 = nichts.
  // Der Server prüft alles noch einmal und ist maßgeblich; die Anzeige gleicht sich beim Senden an.
  award(mode, key) {
    const p = this.profile;
    if (!this.user || !p || !p.nickname) return 0;
    const gain = this.POINTS[mode] || 0;
    if (!gain) return 0;
    const k = mode + ':' + String(key || '').toLowerCase().slice(0, 60);
    if ((this._daily[k] || 0) >= this.DAILY_CAP) return 0;
    this._daily[k] = (this._daily[k] || 0) + 1;
    p.points += gain;
    this._queue.push({ mode, key: String(key || '').slice(0, 60) });
    this._saveQueue();
    this._renderButton();
    this._schedule();
    return gain;
  },

  // Bonus nach einer fehlerfreien Vokabelliste. Zuerst werden die Punkte der Vokabeln gesendet, denn der Server
  // prüft sie. Antwort: { points, gained, reason? } – reason: 'limit' (heute schon 3×), 'cap', 'not_earned'. null = Fehler.
  async bonus(listId, mode, total) {
    if (!this.user || !this.profile?.nickname || !this.sb || !this.BONUS[mode]) return null;
    for (let i = 0; i < 8 && (this._sending || this._queue.length); i++) {
      if (this._sending) await new Promise(r => setTimeout(r, 300)); else await this.flush();
    }
    try {
      const { data, error } = await this.sb.rpc('award_bonus', { p_list: String(listId), p_mode: mode, p_total: total });
      if (error) throw error;
      if (data && typeof data.points === 'number') {
        this.profile.points = data.points + this._queue.reduce((sum, it) => sum + (this.POINTS[it.mode] || 0), 0);
      }
      this._emit(); this._loadRank();
      return data;
    } catch (e) { console.warn('Bonus:', e.message || e); return null; }
  },

  _qKey() { return 'konto_queue_' + (this.user ? this.user.id : ''); },
  _saveQueue() { try { localStorage.setItem(this._qKey(), JSON.stringify(this._queue)); } catch (e) {} },
  _readQueue() { try { return JSON.parse(localStorage.getItem(this._qKey()) || '[]') || []; } catch (e) { return []; } },

  _schedule() {
    if (this._timer || !this._queue.length) return;
    this._timer = setTimeout(() => { this._timer = null; this.flush(); }, this.FLUSH_MS);
  },

  // Gesammelte Punkte an den Server senden. Was nicht ankommt, bleibt in der Warteschlange
  // (auch nach dem Schließen der Seite) und wird beim nächsten Mal gesendet.
  async flush() {
    if (this._sending || !this.sb || !this.user || !this.profile?.nickname || !this._queue.length) return;
    this._sending = true;
    const batch = this._queue.slice(0, 60);
    try {
      const { data, error } = await this.sb.rpc('award_points', { p_items: batch });
      if (error) throw error;
      this._queue.splice(0, batch.length);
      this._saveQueue();
      // Serverstand + das, was noch nicht gesendet ist
      if (data && typeof data.points === 'number') {
        this.profile.points = data.points + this._queue.reduce((sum, it) => sum + (this.POINTS[it.mode] || 0), 0);
      }
      this._emit();
      this._loadRank();
      if (this._queue.length) this._schedule();
    } catch (e) {
      console.warn('Punkte senden:', e.message || e);
      if ((e.message || '').includes('no_profile')) { this._queue = []; this._saveQueue(); }
      else this._schedule();
    } finally { this._sending = false; }
  },

  async _loadRank() {
    if (!this.sb || !this.user || !this.profile?.nickname) return;
    if (state.adminLoggedIn) { this.rank = null; return; }      // Admins stehen nicht in der Rangliste
    try {
      const { count, error } = await this.sb.from('profiles').select('user_id', { count: 'exact', head: true }).gt('points', this.profile.points);
      if (error) throw error;
      this.rank = (count || 0) + 1;
      this._emit();
    } catch (e) { /* Rang ist nur Zugabe */ }
  },

  // ── Quiz-Ergebnisse (Mini-Diagramm auf den Listenkarten) ──
  // Angemeldet: gelesen und gespeichert wird nur in der Cloud. Der Browser wird nicht angefasst.
  // Abgemeldet: nur der Browser (localStorage 'quiz_result_<id>'). Beides wird nie gemischt oder kopiert.
  _hasStoredSession() {
    try {
      const key = 'sb-' + new URL(this.SUPABASE_URL).hostname.split('.')[0] + '-auth-token';
      return !!localStorage.getItem(key) || /access_token=|[?&]code=/.test(location.hash + location.search);
    } catch (e) { return false; }
  },

  // true = angemeldet oder die Anmeldung wird gerade geklärt (dann zeigen wir noch nichts aus dem Browser)
  loggedIn() { return !!this.user || (!this.ready && this._hasStoredSession()); },

  getResult(listId) {
    if (this.user && this.ready) return this.results[listId] || null;
    if (this.loggedIn()) return null;
    try { const raw = localStorage.getItem('quiz_result_' + listId); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  },

  saveResult(listId, result) {
    if (!this.loggedIn()) { try { localStorage.setItem('quiz_result_' + listId, JSON.stringify(result)); } catch (e) {} return; }
    if (!this.user || !this._resultsLoaded || !this.sb) { this._pendingResults[listId] = result; return; }   // wird gesendet, sobald die Cloud-Daten da sind
    this.results[listId] = result;
    this._pushResults();
  },

  _pushResults() {
    this.sb.from('progress').upsert({ user_id: this.user.id, results: this.results, updated_at: new Date().toISOString() })
      .then(r => { if (r && r.error) console.warn('Fortschritt speichern:', r.error.message); }, () => {});
  },

  // ── Fenster ───────────────────────────────────────────────
  open() {
    if (!document.getElementById('konto-overlay')) return;
    if (!this.user)                   { this._err(''); this.showView('login'); }
    else if (!this.profile?.nickname) { document.getElementById('konto-nick-cancel').classList.add('hidden'); this.showView('nick'); }
    else                              this.showView('account');
    document.getElementById('konto-overlay').classList.remove('hidden');
  },

  close(e) {
    if (e && e.target !== document.getElementById('konto-overlay')) return;
    document.getElementById('konto-overlay').classList.add('hidden');
  },

  showView(v) {
    this._view = v;
    ['login', 'nick', 'account', 'pass', 'delete'].forEach(n => document.getElementById('konto-view-' + n).classList.toggle('hidden', n !== v));
    if (v === 'account') this._fillAccount();
    if (v === 'nick') document.getElementById('konto-nick-logout').classList.toggle('hidden', !!this.profile?.nickname);
    if (v === 'nick') setTimeout(() => document.getElementById('konto-nick').focus(), 80);
    if (v === 'login') setTimeout(() => document.getElementById('konto-email').focus(), 80);
  },

  _fillAccount() {
    const p = this.profile; if (!p) return;
    // Wer sich nur mit Google anmeldet, hat hier kein Passwort
    const providers = this.user?.app_metadata?.providers || [];
    document.getElementById('konto-pass-btn').classList.toggle('hidden', !providers.includes('email'));
    document.getElementById('konto-acc-name').textContent   = p.nickname || '';
    document.getElementById('konto-acc-points').textContent = p.points;
    document.getElementById('konto-acc-rank').textContent   = this.rank ? 'Platz ' + this.rank : '';
  },

  _renderButton() {
    const btn = document.getElementById('konto-btn');
    if (!btn) return;
    const p = this.profile;
    ['konto-del-sep', 'konto-del-btn'].forEach(id => document.getElementById(id)?.classList.toggle('hidden', !this.user));
    btn.textContent = (this.user && p && p.nickname) ? `${p.nickname} · ${p.points}` : (this.user ? 'Konto' : 'Anmelden');
    if (this._view === 'account' && !document.getElementById('konto-overlay').classList.contains('hidden')) this._fillAccount();
  }
};

// Als window.Konto verfügbar machen (ein top-level const hängt nicht an window; shell.js und quiz-engine.js greifen so darauf zu)
window.Konto = Konto;
