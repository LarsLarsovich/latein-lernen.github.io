# Latein-Lernplattform

## Projekt-Übersicht
Latein-Lernwebsite für Schüler. Vanilla JS, HTML, CSS, Supabase (Datenbank + Anmeldung). Deployed auf GitHub Pages.

- **Live-URL:** https://lateinlernen.at/ (die alte Adresse larslarsovich.github.io/latein-lernen.github.io/ leitet weiter)
- **GitHub Repo:** LarsLarsovich/latein-lernen.github.io
- **Supabase Projekt:** `latein-lernen` (Ref `rcggqcaojqdgugfxbtjg`)
- **Umstellung:** Branch `supabase-umstellung` = alles auf Supabase; `main` (live) lädt die Lerninhalte noch aus Firebase, bis der Branch übernommen ist. Bis dahin landen Änderungen auf der Live-Seite nur in Firebase und müssen vor dem Umschalten noch einmal kopiert werden.
- **Kontakt:** e.zinke@grg7.at

---

## Architektur

- Kein Build-Tool, kein Framework. Nur `supabase-js` (per CDN) und Google Fonts.
- **Jedes Thema hat einen eigenen Ordner** mit einer `index.html` und seinen JS-Dateien.
- Was mehrere Themen brauchen, liegt in `gemeinsam/`.
- Kopfzeile, Fußzeile, Login und „Melden" stehen in keiner HTML-Datei, sondern werden von `gemeinsam/shell.js` eingefügt.

### Dateistruktur
```
index.html                 Startseite: eine Karte pro Thema (aus App.TOPICS)
impressum/index.html

gemeinsam/                 von mehreren Seiten benutzt
  style.css                gesamtes Styling
  daten.js                 COL (Sammlungen) + Meldebox: Lerninhalte und Meldungen aus Supabase
  konto.js                 Konto: Anmeldung, Punkte, Rangliste, Admin-Erkennung
  constants.js             CASES, GENDERS, GENUS_OPTS, DEKL_OPTS, REPORT_CATEGORIES
  state.js                 globaler Zustand einer Seite
  utils.js                 escHtml, parseAnswers, isCorrect, diffHighlight
  shell.js                 App: Rahmen, Navigation, Admin-Knöpfe, Daten laden
  report.js                Report: „Fehler melden" (mit Kategorie)
  grammar.js               German + Latin: Formen per Regel bilden
  vok-forms.js             VokForms: Formentabellen (Vokabel-Detail, Formen-Editor, Suche, unregelm. Verben)
  quiz-engine.js           Quiz + VokabelQuiz (Abfrage-Logik)
  quiz-views.js            QuizViews: HTML für Einstellungen/Quiz/Ergebnis + Start-Logik
  tabellen.js              Tables: Karten-Übersicht, Tabellen-Ansicht, Entwürfe (Vokabeln + Pronomina)
  grammatik-tafeln.js      GrammarTables: Bausteine für Deklinationen/Konjugationen
  print.js                 Print: Druckansicht / PDF

vokabeln/        index.html, vokabeln.js (Editor, VokSearch, Lernmodi), vok-detail.js, flashcards.js, matching.js
pronomina/       index.html, pronomina.js
deklinationen/   index.html, deklinationen.js   (feste Tafeln + YouTube-Videos)
konjugationen/   index.html, konjugationen.js   (feste Tafeln, Aktiv | Passiv)
steigerung/      index.html, steigerung.js      (feste Tafeln: Komparativ, Superlativ, unregelmäßig)
unregelmaessige/ index.html, unregelmaessige.js (Irregular: jede Form von Hand)
kulturkunde/     index.html, goetter.js         (Goetter: Übersicht, Detail, Editor, Stammbaum)
meldungen/       index.html, meldungen.js       (nur Admins: Meldungen nach Kategorie)
rangliste/       index.html, rangliste.js       (öffentliche Rangliste, Top 100 live; keine Karte auf der Startseite, erreichbar nur über Konto-Fenster → „Rangliste anzeigen“)

supabase/inhalte.sql       Tabellen, Regeln und Funktionen in Supabase (zum Nachschlagen)
firestore.rules, gemeinsam/firebase.js   alt, nur noch für main nötig; nach dem Umschalten löschen
SICHERHEIT.md              Anleitung: Supabase einrichten, Admins, Umschalten
```

### Eine Seite aufbauen
Jede `index.html` enthält nur ihre Ansichten als `<main id="page-…" class="page">` und lädt am Ende:
1. `gemeinsam/daten.js, constants.js, state.js, utils.js, shell.js, report.js` und `konto.js`
2. weitere gemeinsame Skripte, dann die des Themas
3. `App.init({...})`

```js
App.init({
  title: 'Vokabeln',
  collections: ['vokabel'],        // für alle lesbar (Schlüssel aus COL)
  drafts: ['vokabelDrafts'],       // nur für Admins, werden erst nach Login geladen
  onData() { … },                  // Daten da/geändert, auch nach Login/Logout
  onAdd()  { … },                  // Plus-Knopf (nur Admins sichtbar); weglassen = kein Plus
  adminOnly: true                  // nur Meldungen-Seite
});
```

### Neues Thema hinzufügen
1. Ordner mit `index.html` (am besten eine bestehende kopieren) und eigener JS-Datei anlegen
2. In `gemeinsam/shell.js` bei `App.TOPICS` eine Zeile ergänzen → Karte erscheint auf der Startseite
3. Braucht es Daten: Sammlung in `gemeinsam/daten.js` (COL) und `gemeinsam/state.js` eintragen und in der Datenbank die Prüfung `content_collection_check` sowie (wenn öffentlich) die Policy „Lerninhalte lesen alle“ erweitern

### Navigation
- Zwischen Themen: normale Links (`App.topicUrl('vokabeln')`). `App.ROOT` ist die Adresse des Hauptordners.
- Innerhalb eines Themas: mehrere `<main class="page">`, sichtbar ist die mit `.active`.
  - `page-home` = Übersicht des Themas
  - `App.showPage(id, name)`, `App.goBack()` (ein Schritt zurück), `App.goHome()` (Übersicht des Themas)
- Themenseiten hängen eigene Funktionen mit `Object.assign(App, {...})` bzw. `Object.assign(Tables, {...})` an.
- Direktlinks: `vokabeln/index.html?vok=<Listen-ID>:<Zeile>`, `unregelmaessige/index.html?verb=<ID>`

### Cache
Alle lokalen CSS/JS-Dateien werden mit `?v=2.9.2` geladen. Nach Änderungen die Nummer in allen `index.html` erhöhen (Suchen & Ersetzen).

---

## Daten (Supabase, gemeinsam/daten.js)

### Sammlungen (`COL`)
Tabelle `content`: ein Datensatz pro Dokument `(collection, id, data jsonb)`.

| COL-Schlüssel | `collection` | Inhalt |
|---|---|---|
| `vokabel` | `tables_vokabel` | Vokabellisten |
| `vokabelDrafts` | `drafts_vokabel` | Entwürfe Vokabellisten (nur Admins) |
| `pronomen` | `tables_pronomen` | Pronomen-Tabellen (mit Quiz) |
| `pronomenDrafts` | `drafts_pronomen` | Entwürfe Pronomen-Tabellen (nur Admins) |
| `goetter` | `goetter` | Götter |
| `unregelmaessige` | `unregelmaessige` | unregelmäßige Verben |

- Benutzung: `COL.x.doc(id).set/update/delete`, `COL.x.add`, `COL.x.listen(fn)`. Nach eigenem Speichern wird die Anzeige sofort aktualisiert; Änderungen anderer kommen beim Neuladen oder beim Zurückkehren in den Tab (nach > 60 s).
- Öffentliche Inhalte werden mit einfachem `fetch` geladen, unabhängig von Bibliothek und Anmeldung.
- Fehlermeldungen: Tabelle `reports`, Zugriff über `Meldebox` (add, all, unread, setRead, remove). Zeit und „ungelesen“ setzt die Datenbank.
- In Firebase geblieben (nicht mehr benutzt): `quizes`, `drafts` (alte Einzel-Quize), `sommerferien_*`.

### Admins
- Admin und Moderator sind **eine Rolle**: Zeile in `public.admins` (`user_id`, `role`: `super` | `admin`). Es gibt keinen eigenen Admin-Login; `Konto._load` fragt nach dem normalen Anmelden `my_role()` ab und ruft `App._setAdmin` auf.
- Admins bearbeiten Inhalte, sehen Meldungen und dürfen auf der Rangliste „Entfernen“. Der Haupt-Admin (`super`) ernennt und entfernt Admins über ⚙️ (Funktionen `admin_list`, `add_admin(spitzname)`, `remove_admin(uuid)`).
- Admins stehen **nicht in der Rangliste**: `profiles.hidden` setzt die Datenbank per Trigger, sobald jemand Admin wird (und nimmt es beim Entfernen zurück).
- Rechte **nie** nur über die E-Mail-Adresse vergeben: Adressen werden nicht bestätigt, jeder kann sich mit jeder Adresse registrieren. Immer an ein bestimmtes Konto (User-ID/Spitzname) binden.
- Die Anzeige im Browser ist nur Komfort, die Sicherheit kommt aus den Regeln in der Datenbank (`supabase/inhalte.sql`).
- Plus-Knopf oben: legt direkt das an, was zur Seite gehört (`onAdd`).
- Knöpfe, die nur Admins sehen sollen, bekommen im HTML das Attribut `data-admin`; `App._setAdmin` blendet sie bei Login/Logout ein und aus (auch wenn die Ansicht schon offen ist)
- **Niemals** Passwörter, Hashes oder geheime Schlüssel (`service_role`/secret key) in der Datenbank oder im Code ablegen.

---

## Konto, Punkte, Rangliste (gemeinsam/konto.js, rangliste/) – Supabase
- Alles rund um Konten liegt in **Supabase** (Projekt `latein-lernen`, Region Frankfurt, Ref `rcggqcaojqdgugfxbtjg`). Admins benutzen denselben Login.
- `konto.js` lädt `supabase-js` selbst per CDN (jsDelivr) und hat URL + publishable key als Konstanten (öffentlich, das ist so vorgesehen). Geschützt wird über Row Level Security und Datenbankfunktionen.
- Anmeldung: E-Mail/Passwort und Google (Weiterleitung, kommt zur selben Seite zurück). Microsoft und Apple sind noch nicht eingebaut. Ohne Konto bleibt alles nutzbar, nur Punkte und Cloud-Sicherung fehlen.
- Tabellen (public): `profiles` (öffentlich lesbar: `user_id, nickname, points`), `progress` (privat: `results` = Quiz-Ergebnisse `quiz_result_*`), `daily_awards` (intern, Tageszähler), `admins`. Clients dürfen `profiles` nicht schreiben.
- Funktionen (nur für angemeldete Personen): `set_nickname(text)`, `award_points(jsonb)`, `award_bonus(text,text,int)`, `my_daily()`, `my_role()`, `remove_profile(uuid)` (nur Admins), `delete_my_account()`. Die Punkte-Regeln gelten **auf dem Server**: Latein → Deutsch 1 Punkt, Deutsch → Latein 3 Punkte pro Vokabel; dieselbe Vokabel je Richtung höchstens 3× pro Tag (= eine Liste zählt pro Richtung 3× am Tag); höchstens 5000 Punkte pro Tag (inkl. Bonus); höchstens 60 Einträge pro Aufruf. **Bonus** (`award_bonus`, nur bei einer einzelnen Vokabelliste = `_quizOrigin 'table'`, alles beim 1. Versuch richtig): Latein → Deutsch +10, Deutsch → Latein +50, höchstens 3× pro Liste und Richtung am Tag (Tabelle `daily_bonus`); „Alle Vokabeln", eigene Listen und Passivstämme geben Punkte pro Vokabel (nach den Tageslimits der Vokabeln), aber keinen Bonus. `Konto.POINTS`/`BONUS`/`DAILY_CAP` im Browser sind nur für die Anzeige.
- Konto löschen: Knopf „Konto löschen“ in der Fußzeile, nur sichtbar wenn angemeldet; nach Rückfrage ruft `Konto.deleteAccount()` die Funktion `delete_my_account` auf (löscht `auth.users`, Profil/Fortschritt/Tageszähler/Admin-Rechte hängen per `ON DELETE CASCADE` daran).
- Spitzname Pflicht (3–20 Zeichen, `^[A-Za-z0-9ÄÖÜäöüß _.-]+$`), öffentlich, jeder Name nur einmal (ohne Groß-/Kleinschreibung). Echter Name und E-Mail landen nie in der Rangliste.
- Haken im Quiz: `Quiz.check()` in `quiz-engine.js` → `Konto.award(mode, key)`; `showResult()` → `Konto.saveResult`. Punkte werden gesammelt (alle ~6 s) und gesendet; was nicht ankommt, bleibt in `localStorage` (`konto_queue_<uid>`) und wird später gesendet.
- Passwort ändern: „Mein Konto“ → „Passwort ändern“ (nur bei Anmeldung mit E-Mail); dasselbe Fenster öffnet sich nach dem Link aus „Passwort vergessen?“.
- „Entfernen“ auf der Rangliste (nur Admins) löscht das Profil; die Person wählt danach einen neuen Spitznamen.

---

## Quiz-System (gemeinsam/quiz-engine.js, quiz-views.js)
- **Spaced Repetition:** falsche Antworten kommen nach 5 anderen wieder
- **Prüfungsmodus:** keine Wiederholung
- Kreisdiagramm am Ende; Ergebnis pro Vokabelliste für das Mini-Diagramm auf der Karte: **angemeldet nur in der Cloud** (`progress.results`), **abgemeldet nur im Browser** (`localStorage` `quiz_result_<id>`) – nie gemischt oder kopiert; Zugriff immer über `Konto.getResult/saveResult`

### Vokabel-Quiz (`VokabelQuiz`)
- Richtung ist eine Einzelauswahl: Latein → Deutsch ODER Deutsch → Latein, standardmäßig nichts gewählt
- Zusatz-Checkboxen (2. Fall/1. Person Präsens, Geschlecht, 1. Person Perfekt) nur bei Deutsch → Latein
- Angabe Latein immer vollständig (`formatLatin`): `femina, feminae f.` · `amare, amo, amavi` · `bonus/a/um`
- Angabe Deutsch: alle Bedeutungen (`formatGerman`)
- `VokabelQuiz.analyse(input, r, require)` prüft Wort / 2. Fall / Geschlecht / Perfekt einzeln
  - Trennzeichen egal (Komma, Strichpunkt, Punkt, Leerzeichen); Punkt nach m/f/n optional
  - Kurzformen erlaubt: `femina, ae f.`; die Endung muss den abweichenden Teil abdecken (`inis` für `fluminis`)
  - Adjektive: erste Form reicht, weitere dürfen als Endung oder ausgeschrieben dabei sein
- Ergebnis: richtig / „fast richtig" (verlangte Angabe vergessen – zählt als nicht richtig) / falsch
- `feedbackHtml` markiert falsche (`diff-wrong`) und vergessene Teile (`diff-missing`) einzeln

### Antwort-Parsing Deutsch (utils.js)
- Alles in Klammern ist freiwillig, in beiden Richtungen: `wieder(um)` → `wieder`/`wiederum` · `streben (nach)` → `streben`/`streben nach` · `heiraten (vom Mann aus)`, `durch (+Akk.)`, `in (+Abl.)` → das Wort allein reicht
- `acceptedAnswers(raw)` liefert alles, was gilt (jede Klammer mit und ohne Inhalt); `parseAnswers(raw)` nur die Formen ohne Klammern für die Anzeige · `%` trennt mehrere gültige Antworten

---

## Vokabeln

### Vokabelzeile (ein Eintrag in `rows`)
- `lat`, `fall2` (bei Verben: 1. Person Präsens), `genus`, `dekl`, `de`, `perf` (1. Person Perfekt), `ppp` (Passivstamm = 4. Stammform, z. B. `amatum`; nur Verben)
- `deGenus` (optional): Geschlecht des deutschen Wortes, wenn es vom lateinischen abweicht (annus m. → das Jahr: `n.`). Bestimmt die deutschen Artikel in der Formentabelle.
- `type` (optional): vom Admin festgelegte Wortart `noun|verb|adj|indecl`; sonst `Latin.detectType`
- `forms` (optional): vom Admin eingetragene Formen, siehe unten
- Adjektive stehen mit allen Geschlechtern in `lat`: `bonus/a/um`, `pulcher/ra/rum`, `nobilis/e`
- Mehrere Bedeutungen in `de` mit `%`

### Text-Import (Listen-Editor → Texteditor)
- Eine Zeile pro Vokabel, 8 Felder: `Latein-2.Fall-Genus-Deklination-Deutsch-Perfekt-GenusDeutsch-Passivstamm`, leere Felder `#`
- Feld 6, 7 und 8 sind optional (alte Zeilen mit 5, 6 oder 7 Feldern funktionieren weiter)
- Der AI-Prompt (`Tables.copyAiPrompt`) liefert genau dieses Format

### Listenansicht (`VokSearch` in vokabeln/vokabeln.js)
- Spalten: Latein | 2. Fall / 1. Pers. Präsens | Genus / Perfekt, Passivstamm | Dekl. / Konj. | Übersetzung; leere Zellen „–"
- Filter: Wortart, Genus, Deklination ODER Konjugation (`d:3. Dekl.` / `k:a|e|kons|misch|i|irr`)
- Konjugation wird nicht gespeichert, sondern bestimmt (`Latin.verbClass`)
- Suche findet auch jede gebeugte Form

### Formentabellen (gemeinsam/vok-forms.js)
- `VokForms.build(r, legacy)` liefert alle Tabellen einer Vokabel
- Verben: Präsens, Imperfekt, Futur I, Perfekt, Plusquamperfekt, Imperativ, dazu Passiv (`Latin.passive`, Felder `pas_praes_…` bis `pas_plqpf_…`; Perfekt/Plusquamperfekt nur mit `ppp`; Verben ohne Akkusativobjekt stehen in `Latin.NO_PASSIVE`) · Nomen: 6 Fälle Sg./Pl. · Adjektive: 6 Fälle × m/f/n × Sg./Pl.
- Quelle der Formen, in dieser Reihenfolge:
  1. `r.forms` – vom Admin bei der Vokabel eingetragen (dann KEIN Algorithmus mehr)
  2. Eintrag auf der Seite „Unregelmäßige Verben" mit gleichem Infinitiv
  3. alte Teil-Überschreibung `t.overrides[index]`
  4. Regeln aus `grammar.js`
- Feldnamen: `praes_p1sg`, `impf_…`, `fut_…`, `perf_…`, `plqpf_…`, `imp_sg`, `inf_praes`, `sg_nom`, `pl_abl`, `m_sg_gen`; deutsche Spalten mit `de_` davor
- Formen-Editor (`VokDetail.openForms`): alle Felder vorbelegt; Speichern schreibt alle als `r.forms`; „Wieder automatisch bilden" löscht `r.forms`
- Beim Speichern einer ganzen Liste bleiben `forms`/`type` erhalten (`Tables._carryOver`, Zuordnung über `lat`)

### Unregelmäßige Verben (unregelmaessige/)
- Dokument: `{ id, inf, de, stamm, order, forms }` – jede Form von Hand, kein Algorithmus
- Tabellen: wie Verben plus Infinitive (`VokForms.layoutIrregular`)

### Fehlermeldungen
- Kategorie ist Pflicht (`REPORT_CATEGORIES`), gespeichert als `category`; ohne Kategorie (alt) = `sonstiges`
- `encodedContext` `VOK:<Liste>:<Zeile>` bzw. `QUIZ:<Liste>:<Zeile>:<Wort>` → Link von der Meldungen-Seite zur Vokabel

---

## Kulturkunde
- Sammlung `goetter`: `nameRom`, `nameGre`, `symbol`, `bereiche[]`, `symbole[]`, `beschreibung`, `fakten[]`, `eltern`, `kinder`, `fotoUrl`, `fotoQuelle`
- `page-home` ist eine Auswahl: Götter (`page-goetter`, mit Stammbaum als Miro-Embed) oder Die Argonauten (`page-argonauten`, eingebettetes YouTube-Video)
- Weiteres Kulturkunde-Thema: eine Karte in `page-home` und eine eigene `<main id="page-…">` in `kulturkunde/index.html` ergänzen

## Grammatik-Tafeln
- Feste Inhalte in `deklinationen/deklinationen.js`, `konjugationen/konjugationen.js` und `steigerung/steigerung.js`
- Bausteine in `gemeinsam/grammatik-tafeln.js`: `grid(karten)`, `card(titel, untertitel, spalten, zeilen)`, `note(titel, zeilen)` (Merkkasten), `head(titel)`; Karten stehen per CSS Grid nebeneinander (`.gt-grid`)
- Konjugationen haben den Umschalter Aktiv | Passiv (`VoiceSwitch` in `utils.js`, Direktlink `konjugationen/#passiv`). Passiv gegliedert in Präsensstamm (eigene Endungen) und Perfektstamm (PPP + esse, inkl. Futur exakt)
- Endungen orange (`.gt-ending`), Stamm normal (`.gt-stem`)

---

## Wichtige Patterns
- Karten in Übersichten (`.list-card`, gebaut in `Tables._cardBody` bzw. `Irregular.renderHome`) zeigen Name, eine Zeile dazu und eine Kostprobe aus dem Inhalt; Listen namens „… <Zahl>" bekommen die Zahl als römische Ziffer
- Jede Themen-Übersicht beginnt mit `.topic-head` (große Überschrift + `#topic-info`, gesetzt mit `App.setTopicInfo`)
- Alle Latein-Eingaben: `autocorrect="off" autocapitalize="off" spellcheck="false"`
- Alles, was aus der Datenbank in HTML landet, durch `escHtml()` schicken
- Mäanderband am Seitenrand (ab 1100 px, `body::before/::after`): bewegt sich beim Scrollen leicht mit (`App._initOrnament` setzt `--sy`/`--sp`), absichtlich unauffällig; dort ist die Scroll-Leiste des Browsers ausgeblendet
- Design nicht ändern: dunkel, Akzent Orange (`--accent`), Schriften Cinzel + Outfit

## Hinweis „Neu" (shell.js)
- `App._initNews()` zeigt einmal pro Browser ein Fenster mit Neuerungen (`.news-overlay`); gemerkt in `localStorage` unter `App.NEWS_KEY`. Neuer Hinweis: Schlüssel ändern und Text in `_initNews` anpassen. Angemeldete sehen ihn nicht; „Jetzt anmelden" öffnet `Konto.open()`.

## Icon / Web-App
- Tempel-Icon: `favicon.svg` (immer schwarz mit orangem Tempel, kein Hell-Modus), `favicon.ico`, `favicon-32x32.png`, `apple-touch-icon.png` (180 px, schwarz/orange, ohne Rundung; iOS rundet selbst), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `site.webmanifest` (Web-App „Latein", dunkel). Verlinkt im `<head>` jeder `index.html`. Die Icon-Links haben absichtlich **keine** Cache-Nummer (`?v=`), weil Google für das Icon in den Suchergebnissen eine gleichbleibende Adresse braucht.

## Google-Suche
- Jede `index.html` hat im `<head>` Titel, Beschreibung, `canonical` und `og:`-Angaben (Link-Vorschau); sichtbar ist davon nur der Titel im Browser-Tab. `rangliste/` und `meldungen/` stehen auf `noindex`.
- `sitemap.xml` und `robots.txt` im Hauptordner. Neues Thema: Zeile in `sitemap.xml` ergänzen und die Angaben im `<head>` anpassen.
- Interne Links ohne `index.html` (`App.topicUrl('vokabeln')` → `/vokabeln/`). Bestätigt ist die Domain über einen TXT-Eintrag bei Hostinger (nicht löschen).

## Besucherzählung (gemeinsam/statistik.js)
- Eigene, anonyme Zählung in Supabase: Tabelle `visits` (Stundensummen), Funktion `track` zum Zählen, `visit_stats` mit Gesamtsummen fürs iPhone-Widget (öffentlich lesbar) (`supabase/statistik.sql`). Keine Cookies, keine IP, nichts im Browser gespeichert. **Kein Google Analytics mehr.**
- Ereignisse: `visit` (kommt von außen, mit Quelle), `view`, `quiz_start`, `quiz_done`. Neue Seite oder neues Ereignis: Liste in `track` **und** `Statistik.PAGES` ergänzen.
- Nicht gezählt: alles außer `lateinlernen.at`, Suchmaschinen, angemeldete Admins, Konten in der Tabelle `uncounted` (Betreiber; geprüft mit `is_uncounted`).

## Datenschutz (datenschutz/)
- Datenschutzerklärung und Nutzungsregeln (`#regeln`). Kommt ein neuer Anbieter, Dienst oder gespeichertes Datum dazu, dort ergänzen und den Stand ändern.

## Lokal testen
```bash
browser-sync start --server --files "**/*"
```

## Deployment
```bash
git add .
git commit -m "Beschreibung"
git push origin main
```
Danach `Cmd+Shift+R` im Browser.
