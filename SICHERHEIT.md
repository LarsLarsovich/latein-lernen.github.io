# Anmeldung, Admins und Datenbank (Supabase)

Lerninhalte, Meldungen, Konten und Rangliste liegen in **Supabase**
(https://supabase.com/dashboard → Projekt `latein-lernen`). Tabellen und Regeln stehen zum
Nachschlagen in `supabase/inhalte.sql`; sie sind schon angelegt.

## 1. Einstellungen im Dashboard

1. **Authentication → URL Configuration**
   - Site URL: `https://lateinlernen.at/`
   - Redirect URLs: `https://lateinlernen.at/**` und für den lokalen Test `http://localhost:3000/**`
2. **Google-Login** (Authentication → Sign In / Providers → Google)
   - Google Cloud Console → Anmeldedaten → OAuth-Client → Autorisierte JavaScript-Quelle: `https://lateinlernen.at`
   - Autorisierter Weiterleitungs-URI: `https://rcggqcaojqdgugfxbtjg.supabase.co/auth/v1/callback`
3. **E-Mail-Bestätigung** („Confirm email") ist aus. Das ist für eine Klasse einfacher, heißt aber:
   Jeder kann sich mit jeder Adresse registrieren. Eine E-Mail-Adresse beweist deshalb nicht, wem ein Konto gehört.

## 2. Admins

- Admins melden sich ganz normal über **Anmelden** an. Die Admin-Knöpfe erscheinen von selbst.
- **Neuer Admin:** Die Person legt ein Konto an und nennt dir ihren Spitznamen. Dann ⚙️ → Spitzname eintragen → „Admin hinzufügen".
- **Admin entfernen:** ⚙️ → Entfernen. Das Konto bleibt, nur die Rechte sind weg.
- Der **Haupt-Admin** lässt sich nur in Supabase ändern (SQL Editor, Tabelle `public.admins`).
  Dabei immer die User-ID aus Authentication → Users nehmen, nicht nur nach der E-Mail suchen.
- **Achtung:** Löscht der Haupt-Admin sein Konto auf der Website, sind auch seine Rechte weg.

## 3. Umschalten von Firebase auf Supabase

Solange der Branch `supabase-umstellung` nicht in `main` ist, benutzt die Live-Seite noch Firebase.

1. Lokal testen.
2. Alles, was seit dem Kopieren (29.12.2026) auf der Live-Seite geändert wurde, noch einmal nach Supabase übertragen.
3. Branch in `main` übernehmen und pushen.
4. Firebase noch ein paar Wochen als Sicherung behalten. Danach können `gemeinsam/firebase.js` und `firestore.rules` weg.

In Firebase geblieben, weil die Website sie nicht mehr benutzt: `quizes`, `drafts`, `sommerferien_*`.

## Gut zu wissen

- Der „publishable key" in `gemeinsam/konto.js` ist öffentlich und darf im Code stehen. Den „secret key"/`service_role`-Schlüssel
  darfst du **nie** in den Code schreiben.
- Die Punkte-Regeln prüft der Server (Tagesgrenzen). Ob eine Antwort wirklich richtig war, weiß er nicht;
  ganz fälschungssicher ist die Rangliste deshalb nicht.
