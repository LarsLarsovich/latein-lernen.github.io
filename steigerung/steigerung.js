'use strict';

// ── Steigerung der Adjektive: Inhalt der Tafeln ───────────────
Object.assign(GrammarTables, {

  renderSteigerung() {
    const el = document.getElementById('gt-steig-content');
    if (!el) return;
    const hl  = f => { const [stem, end] = f.split('|'); return this._hl(stem, end); };
    const aum = '<span class="gt-de">/a/um</span>';
    const lat = (word, de) => word + '<br><span class="gt-de">' + de + '</span>';

    let html = this.grid([
      this.note('Grundstufe',             ['<em>altus/a/um</em>', 'hoch']),
      this.note('Komparativ (1. Stufe)',  ['<em>alt<b>ior</b>, alt<b>ius</b></em>', 'höher']),
      this.note('Superlativ (2. Stufe)',  ['<em>alt<b>issimus/a/um</b></em>', 'der höchste, am höchsten'])
    ], 'gt-grid--stufen');

    // ── Komparativ ──
    html += this.head('Komparativ', 'Stamm + -ior (m./f.), -ius (n.)');
    html += this.grid([
      this.card('Bildung', 'bei allen Adjektiven gleich', ['Grundstufe', 'm. / f.', 'n.'], [
        ['altus/a/um',            hl('alt|ior'),      hl('alt|ius')],
        ['pulcher/ra/rum',        hl('pulchr|ior'),   hl('pulchr|ius')],
        ['nobilis/e',             hl('nobil|ior'),    hl('nobil|ius')],
        ['celer/celeris/celere',  hl('celer|ior'),    hl('celer|ius')],
        ['audax, audacis',        hl('audac|ior'),    hl('audac|ius')],
        ['prudens, prudentis',    hl('prudent|ior'),  hl('prudent|ius')]
      ], 'gt-card--lat'),
      this.card('Deklination', 'wie die Konsonantenstämme der 3. Deklination', ['Kasus', 'Sg. m./f.', 'Sg. n.', 'Pl. m./f.', 'Pl. n.'], [
        ['Nom.', 'alt|ior',    'alt|ius',   'alt|iores',   'alt|iora'],
        ['Gen.', 'alt|ioris',  'alt|ioris', 'alt|iorum',   'alt|iorum'],
        ['Dat.', 'alt|iori',   'alt|iori',  'alt|ioribus', 'alt|ioribus'],
        ['Akk.', 'alt|iorem',  'alt|ius',   'alt|iores',   'alt|iora'],
        ['Vok.', 'alt|ior',    'alt|ius',   'alt|iores',   'alt|iora'],
        ['Abl.', 'alt|iore',   'alt|iore',  'alt|ioribus', 'alt|ioribus']
      ].map(r => [r[0], ...r.slice(1).map(hl)]), 'gt-card--wide'),
      this.note('Den Stamm finden', [
        'Genitiv Singular ohne <em>-i</em> oder <em>-is</em>: <em>pulchr-i</em>, <em>prudent-is</em>.',
        'Männlich und weiblich sind gleich: <em>mons altior</em> – ein höherer Berg, <em>femina pulchrior</em> – eine schönere Frau.',
        'Nur das Neutrum hat <em>-ius</em>: <em>mare altius</em> – ein tieferes Meer.']),
      this.note('Vergleichen: „als“', [
        '<b>Mit quam:</b> <em>Hic mons altior <b>quam ille</b> est.</em>',
        '<b>Mit Ablativ</b> (Ablativ des Vergleichs): <em>Hic mons altior <b>illo</b> est.</em>',
        'Beides heißt: Dieser Berg ist höher als jener.']),
      this.note('Komparativ ohne Vergleich', [
        'Steht weder <em>quam</em> noch ein Ablativ des Vergleichs dabei, übersetzt man anders:',
        '<b>ziemlich, ein bisschen:</b> <em>mons altior</em> – ein ziemlich hoher Berg',
        '<b>zu, allzu:</b> <em>mons altior</em> – ein (all)zu hoher Berg'])
    ]);

    // ── Superlativ ──
    html += this.head('Superlativ', 'wird wie bonus/a/um dekliniert');
    html += this.grid([
      this.card('Bildung', '', ['Grundstufe', 'Superlativ', 'Regel'], [
        ['altus/a/um',          hl('alt|issimus') + aum,     'meistens ‑issimus'],
        ['nobilis/e',           hl('nobil|issimus') + aum,   'meistens ‑issimus'],
        ['prudens, prudentis',  hl('prudent|issimus') + aum, 'meistens ‑issimus'],
        ['pulcher/ra/rum',      hl('pulch|errimus') + aum,   '‑er → ‑errimus'],
        ['celer/celeris/celere', hl('cel|errimus') + aum,    '‑er → ‑errimus'],
        ['facilis/e',           hl('fac|illimus') + aum,     '‑ilis → ‑illimus'],
        ['difficilis/e',        hl('diffic|illimus') + aum,  '‑ilis → ‑illimus']
      ].map(r => [r[0], r[1], '<span class="gt-de">' + r[2] + '</span>']), 'gt-card--lat gt-card--wide'),
      this.note('Achtung bei -ilis', [
        '<em>-illimus</em> haben nur wenige: <em>facilis, difficilis, similis, dissimilis</em>.',
        'Andere bilden ihn normal: <em>nobilis</em> → <em>nobil<b>issimus</b></em>.']),
      this.note('Übersetzung', [
        '<b>Echter Superlativ:</b> <em>Paris pulcherrimam dearum deligere debebat.</em> – Paris musste die schönste der Göttinnen auswählen.',
        '<b>Ohne Vergleich mit „sehr“:</b> <em>Iulia puella prudentissima est.</em> – Iulia ist ein sehr kluges Mädchen.'])
    ], 'gt-grid--neben gt-grid--neben4');

    // ── Unregelmäßig ──
    html += this.head('Unregelmäßige Steigerung', 'auswendig lernen');
    html += this.grid([
      this.card('Die wichtigsten Adjektive', '', ['Grundstufe', 'Komparativ', 'Superlativ', 'Merkhilfe'], [
        [lat('magnus/a/um', 'groß'),     lat('maior, maius', 'größer'),       lat('maximus/a/um', 'der größte'),       'Maximum'],
        [lat('parvus/a/um', 'klein'),    lat('minor, minus', 'kleiner'),      lat('minimus/a/um', 'der kleinste'),     'Minimum'],
        [lat('bonus/a/um', 'gut'),       lat('melior, melius', 'besser'),     lat('optimus/a/um', 'der beste'),        'Optimum'],
        [lat('malus/a/um', 'schlecht'),  lat('peior, peius', 'schlechter'),   lat('pessimus/a/um', 'der schlechteste'), 'Pessimist'],
        [lat('multi/ae/a', 'viele'),     lat('plures, plura', 'mehr'),        lat('plurimi/ae/a', 'die meisten'),      'Plural'],
        [lat('multum', 'viel'),          lat('plus (Gen. pluris)', 'mehr'),   lat('plurimum', 'am meisten'),            'Plus']
      ].map(r => [...r.slice(0, 3), '<span class="gt-de">' + r[3] + '</span>']), 'gt-card--lat gt-card--full')
    ]);

    el.innerHTML = html;
  }
});
