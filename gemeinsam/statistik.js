'use strict';

// ── Anonyme Besucherzählung ───────────────────────────────────
// Zählt Besuche, Seitenaufrufe und Quiz-Starts als Stundensummen in Supabase (supabase/statistik.sql).
// Ohne Cookies und ohne etwas im Browser zu speichern; einzelne Personen sind nicht erkennbar.
// Nicht gezählt werden: lokale Tests, Suchmaschinen und angemeldete Admins und Konten in der Tabelle uncounted.
const Statistik = {
  HOST: 'lateinlernen.at',
  PAGES: ['vokabeln', 'pronomina', 'deklinationen', 'konjugationen', 'steigerung', 'unregelmaessige', 'kulturkunde', 'rangliste', 'impressum', 'datenschutz'],

  async init() {
    if (!this._active()) return;
    const source = this._source();
    if (!await this._ready()) return;             // Konto nicht geklärt: lieber nicht zählen
    this.count('view');
    if (source) this.count('visit', source);      // nur wer von außen kommt, ist ein neuer Besuch
  },

  count(event, source = '-') {
    if (!this._active() || state.adminLoggedIn || Konto.uncounted) return;
    fetch(`${Konto.SUPABASE_URL}/rest/v1/rpc/track`, {
      method: 'POST', keepalive: true,
      headers: { apikey: Konto.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_event: event, p_page: this._page(), p_source: source, p_device: this._device() })
    }).catch(() => {});                           // die Seite funktioniert auch ohne Zählung
  },

  _active() {
    return location.hostname === this.HOST && !navigator.webdriver && !/bot|crawl|spider|lighthouse/i.test(navigator.userAgent);
  },

  // Warten, bis klar ist, ob ein Admin angemeldet ist (höchstens 8 Sekunden)
  async _ready() {
    for (let i = 0; i < 40 && Konto.loggedIn() && !Konto.ready; i++) await new Promise(r => setTimeout(r, 200));
    return !Konto.loggedIn() || Konto.ready;
  },

  _page() {
    const dir = location.pathname.split('/').filter(p => p && p !== 'index.html')[0];
    return !dir ? 'start' : this.PAGES.includes(dir) ? dir : 'andere';
  },

  _device() {
    const small = Math.min(screen.width, screen.height), touch = matchMedia('(pointer: coarse)').matches;
    return !touch ? 'computer' : small < 600 ? 'handy' : 'tablet';
  },

  // Woher kommt der Besuch? null = von der eigenen Seite oder zurück von der Anmeldung
  _source() {
    if (!document.referrer) return performance.getEntriesByType('navigation')[0]?.type === 'reload' ? null : 'direkt';
    let host = '';
    try { host = new URL(document.referrer).hostname; } catch (e) { return 'andere'; }
    if (host === location.hostname || /^accounts\.google\.|\.supabase\.co$/.test(host)) return null;
    if (/^(www\.)?google\./.test(host)) return 'google';
    if (/(^|\.)(bing|duckduckgo|ecosia|startpage|qwant|yahoo)\./.test(host)) return 'suche';
    return 'andere';
  }
};
window.Statistik = Statistik;
