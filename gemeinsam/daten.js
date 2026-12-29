'use strict';

// ── Lerninhalte und Meldungen (Supabase) ──────────────────────
// Alle Inhalte liegen in der Tabelle "content": ein Datensatz pro Dokument
//   (collection, id, data) – z.B. ('tables_vokabel', 'vt_123', { name, rows, … })
// Wer was darf, prüft die Datenbank (Row Level Security, siehe supabase/inhalte.sql):
//   • Lerninhalte darf jeder lesen, Entwürfe nur Admins
//   • schreiben und löschen dürfen nur Admins
//
// Verwendung:
//   COL.vokabel.doc(id).set({...})      ganzes Dokument speichern
//   COL.vokabel.doc(id).update({...})   nur einzelne Felder ändern
//   COL.vokabel.doc(id).delete()
//   COL.goetter.add({...})              neues Dokument, liefert { id }
//   COL.vokabel.listen(fn)              lädt und ruft fn(liste) bei jeder Änderung auf
class Sammlung {
  constructor(name, isPublic) {
    this.name = name;
    this.isPublic = isPublic;
    this._docs = null;        // Map id → Daten (null = noch nicht geladen)
    this._fns = new Set();
    this._version = 0;        // zählt eigene Änderungen, damit ein altes Laden sie nicht überschreibt
    this._loadedAt = 0;
  }

  // ── Lesen ──
  listen(fn, onError) {
    this._fns.add(fn);
    if (this._docs) fn(this._list());
    this._load(onError);
    return () => {
      this._fns.delete(fn);
      if (!this._fns.size) { this._docs = null; this._version++; clearTimeout(this._retry); }
    };
  }

  _list() { return [...this._docs].map(([id, data]) => ({ ...data, id })); }
  _emit() { this._fns.forEach(fn => fn(this._list())); }

  async _load(onError, attempt = 0) {
    const version = this._version;
    try {
      const rows = await this._fetch();
      if (!this._fns.size) return;
      if (version !== this._version) return this._load(onError, attempt);   // inzwischen selbst etwas geändert
      const docs  = new Map(rows.map(r => [r.id, r.data]));
      const same  = this._docs && JSON.stringify([...docs]) === JSON.stringify([...this._docs]);
      this._docs = docs;
      this._loadedAt = Date.now();
      if (!same) this._emit();
    } catch (e) {
      if (!this._fns.size) return;
      onError?.(e);
      // Kurze Aussetzer überbrücken: noch dreimal versuchen
      if (attempt < 3) this._retry = setTimeout(() => this._load(null, attempt + 1), 2000 * (attempt + 1));
    }
  }

  async _fetch() {
    if (this.isPublic) {
      // Ohne Bibliothek und ohne Anmeldung: so sind die Inhalte auch da, wenn mit dem Konto etwas hakt
      const res = await fetch(`${Konto.SUPABASE_URL}/rest/v1/content?select=id,data&collection=eq.${this.name}&order=id`,
                              { headers: { apikey: Konto.SUPABASE_KEY } });
      if (!res.ok) throw new Error('Laden fehlgeschlagen (' + res.status + ')');
      return res.json();
    }
    const sb = await datenClient();
    return datenCheck(await sb.from('content').select('id, data').eq('collection', this.name).order('id'));
  }

  // Beim Zurückkommen auf die Seite nachsehen, ob sich etwas geändert hat
  refresh() {
    if (this._fns.size && Date.now() - this._loadedAt > 60000) this._load();
  }

  // ── Schreiben (nur Admins) ──
  _changed(id, data) {
    this._version++;
    if (!this._docs) return;
    data ? this._docs.set(id, data) : this._docs.delete(id);
    this._emit();
  }

  doc(id) {
    return {
      set: async data => {
        const sb  = await datenClient();
        const row = datenCheck(await sb.from('content').upsert({ collection: this.name, id, data }).select('data').single());
        this._changed(id, row.data);
      },
      update: async patch => {
        const sb   = await datenClient();
        const data = datenCheck(await sb.rpc('content_patch', { p_collection: this.name, p_id: id, p_patch: patch }));
        this._changed(id, data);
      },
      delete: async () => {
        const sb   = await datenClient();
        const rows = datenCheck(await sb.from('content').delete().eq('collection', this.name).eq('id', id).select('id'));
        if (!rows.length) throw new Error('Nicht gelöscht: Eintrag nicht gefunden oder keine Admin-Rechte.');
        this._changed(id, null);
      }
    };
  }

  async add(data) {
    const id = [...crypto.getRandomValues(new Uint8Array(10))].map(b => b.toString(16).padStart(2, '0')).join('');
    await this.doc(id).set(data);
    return { id };
  }
}

async function datenClient() {
  const sb = await Konto.client();
  if (!sb) throw new Error('Keine Verbindung zur Datenbank.');
  return sb;
}

// Ergebnis einer Supabase-Abfrage: Daten zurückgeben oder verständlichen Fehler werfen
function datenCheck({ data, error }) {
  if (!error) return data;
  const m = error.message || '';
  if (error.code === '42501' || m.includes('row-level security')) throw new Error('Dafür brauchst du Admin-Rechte. Bitte melde dich neu an.');
  if (m.includes('not_found')) throw new Error('Eintrag nicht gefunden oder keine Admin-Rechte.');
  if (/fetch|network|load failed/i.test(m)) throw new Error('Keine Verbindung. Bitte später nochmal versuchen.');
  throw new Error(m || 'Unbekannter Fehler');
}

// Fehlermeldungen: schreiben darf jeder, alles andere nur Admins
const Meldebox = {
  async add({ message, category, context, encodedContext }) {
    const sb = await datenClient();       // Zeit und "ungelesen" setzt die Datenbank
    datenCheck(await sb.from('reports').insert({ message, category, context, encodedContext }));
  },
  async all() {
    const sb = await datenClient();
    return datenCheck(await sb.from('reports').select('*').order('timestamp', { ascending: false }).limit(500));
  },
  async unread() {
    const sb = await datenClient();
    const { count, error } = await sb.from('reports').select('id', { count: 'exact', head: true }).eq('read', false);
    if (error) throw new Error(error.message);
    return count || 0;
  },
  async setRead(id, read) {
    const sb = await datenClient();
    const rows = datenCheck(await sb.from('reports').update({ read }).eq('id', id).select('id'));
    if (!rows.length) throw new Error('Nicht gespeichert: Meldung nicht gefunden oder keine Admin-Rechte.');
  },
  async remove(id) {
    const sb = await datenClient();
    const rows = datenCheck(await sb.from('reports').delete().eq('id', id).select('id'));
    if (!rows.length) throw new Error('Nicht gelöscht: Meldung nicht gefunden oder keine Admin-Rechte.');
  }
};

const COL = {
  vokabel:         new Sammlung('tables_vokabel',  true),
  vokabelDrafts:   new Sammlung('drafts_vokabel',  false),
  pronomen:        new Sammlung('tables_pronomen', true),
  pronomenDrafts:  new Sammlung('drafts_pronomen', false),
  goetter:         new Sammlung('goetter',         true),
  unregelmaessige: new Sammlung('unregelmaessige', true)
};

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') Object.values(COL).forEach(c => c.refresh());
});
