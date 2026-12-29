'use strict';

// ── Rangliste ─────────────────────────────────────────────────
// Öffentlich für alle sichtbar (auch ohne Konto). Die Besten 100 kommen aus der
// Supabase-Tabelle "profiles"; Punkte gibt es im Vokabel-Quiz „Eingeben" (siehe gemeinsam/konto.js).
const Rangliste = {
  LIMIT: 100,
  REFRESH_MS: 30000,
  entries: [],
  loaded: false,
  error: '',

  async start() {
    await this.load();
    setInterval(() => { if (document.visibilityState === 'visible') this.load(); }, this.REFRESH_MS);
  },

  async load() {
    const sb = await Konto.client();
    if (!sb) { this.loaded = true; this.error = 'Die Rangliste kann gerade nicht geladen werden.'; this.render(); return; }
    const { data, error } = await sb.from('profiles').select('user_id, nickname, points')
      .order('points', { ascending: false }).order('created_at', { ascending: true }).limit(this.LIMIT);
    this.loaded = true;
    if (error) { console.warn('Rangliste:', error.message); this.error = 'Die Rangliste kann gerade nicht geladen werden.'; }
    else { this.entries = data || []; this.error = ''; }
    this.render();
  },

  render() {
    const list = document.getElementById('rl-list');
    if (!list) return;
    App.setTopicInfo('Wer hat am meisten Vokabeln geübt? Punkte gibt es im Vokabel-Quiz „Eingeben“.');
    this._renderMe();

    if (!this.loaded) { list.innerHTML = '<div class="rl-empty">Wird geladen…</div>'; return; }
    if (this.error)   { list.innerHTML = `<div class="rl-empty">${escHtml(this.error)}</div>`; return; }
    // Admins stehen nicht in der Rangliste: für andere filtert die Datenbank, das eigene Profil hier
    const myId = Konto.user?.id, mod = state.adminLoggedIn;
    const entries = mod ? this.entries.filter(e => e.user_id !== myId) : this.entries;
    if (!entries.length) { list.innerHTML = '<div class="rl-empty">Noch niemand in der Rangliste. Sei der Erste!</div>'; return; }

    let rank = 0, last = null, shown = 0;
    const rows = entries.map(e => {
      shown++;
      if (e.points !== last) { rank = shown; last = e.points; }   // gleiche Punkte = gleicher Platz
      const me = e.user_id === myId;
      return `<tr class="${me ? 'rl-me-row' : ''}">
        <td class="rl-rank rl-rank--${rank <= 3 ? rank : 'n'}">${rank}</td>
        <td class="rl-name">${escHtml(e.nickname || '–')}${me ? ' <span class="rl-you">du</span>' : ''}</td>
        <td class="rl-points">${Number(e.points) || 0}</td>
        ${mod ? `<td class="rl-admin"><button class="btn-danger-text" data-uid="${escHtml(e.user_id)}" onclick="Rangliste.remove(this.dataset.uid)">Entfernen</button></td>` : ''}
      </tr>`;
    }).join('');
    list.innerHTML = `<div class="rl-table-wrap"><table class="rl-table">
      <thead><tr><th>Platz</th><th>Name</th><th>Punkte</th>${mod ? '<th></th>' : ''}</tr></thead>
      <tbody>${rows}</tbody></table></div>`;
  },

  _renderMe() {
    const el = document.getElementById('rl-me');
    if (!el) return;
    const p = Konto.profile;
    if (Konto.user && p && p.nickname) {
      el.innerHTML = `<div class="rl-banner">
        <div><div class="rl-banner-name">${escHtml(p.nickname)}</div>
        <div class="rl-banner-sub">${state.adminLoggedIn ? 'Als Admin erscheinst du nicht in der Rangliste.' : `${p.points} Punkte${Konto.rank ? ' · Platz ' + Konto.rank : ''}`}</div></div>
        <button class="outline-btn btn--sm" onclick="Konto.open()">Mein Konto</button></div>`;
    } else if (Konto.ready && !Konto.user) {
      el.innerHTML = `<div class="rl-banner">
        <div><div class="rl-banner-name">Du bist nicht angemeldet</div>
        <div class="rl-banner-sub">Mit einem Konto zählen deine richtigen Antworten im Quiz als Punkte.</div></div>
        <button class="start-btn btn--sm-pad" onclick="Konto.open()">Anmelden</button></div>`;
    } else el.innerHTML = '';
  },

  // Nur für Admins: unpassenden Eintrag entfernen (die Person wählt danach einen neuen Spitznamen)
  async remove(uid) {
    const e = this.entries.find(x => x.user_id === uid);
    if (!confirm(`„${e ? e.nickname : uid}“ aus der Rangliste entfernen?`)) return;
    const { error } = await Konto.sb.rpc('remove_profile', { p_user: uid });
    if (error) { alert('Fehler: ' + error.message); return; }
    this.load();
  }
};
