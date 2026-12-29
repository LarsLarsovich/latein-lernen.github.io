'use strict';

// ── Konjugationen: Inhalt der Tafeln ──────────────────────────
Object.assign(GrammarTables, {

  renderKonjugationen() {
    const el = document.getElementById('gt-konj-content');
    if (!el) return;
    const persons = ['1. Sg. (ich)','2. Sg. (du)','3. Sg. (er/sie/es)','1. Pl. (wir)','2. Pl. (ihr)','3. Pl. (sie)'];
    const self = this;
    let html = '';

    // ── Aktiv ─────────────────────────────────────────────────
    const six  = (stem, ends) => ends.map((e, i) => [escHtml(persons[i]), self._hl(stem, e)]);
    const act  = (title, sub, stem, ends) => this.card(title, sub, ['Person', 'Form'], six(stem, ends));

    html += VoiceSwitch.html('GrammarTables.setVoice');
    html += '<div data-voice="act">';
    html += this.head('Präsens', 'alle vier Konjugationen');
    html += this.grid([
      act('1. Konjugation (a-Konjugation)', 'amare – amō',   'am',  ['o','as','at','amus','atis','ant']),
      act('2. Konjugation (e-Konjugation)', 'monēre – moneō', 'mon', ['eo','es','et','emus','etis','ent']),
      act('3. Konjugation (konsonantisch)', 'regere – regō',  'reg', ['o','is','it','imus','itis','unt']),
      act('4. Konjugation (i-Konjugation)', 'audire – audiō', 'aud', ['io','is','it','imus','itis','iunt'])
    ], 'gt-grid--4');

    // Die weiteren Zeiten (einmal, für alle Konjugationen), Reihenfolge wie in der Vokabel-Detailansicht.
    // Das Futur I gibt es in zwei Arten: mit -bo (1./2. Konjugation) und mit -am (3./4. Konjugation).
    html += this.head('Die weiteren Zeiten', 'am Beispiel amare');
    html += this.grid([
      act('Imperfekt', 'ich liebte (wiederholt / andauernd)', 'ama', ['bam','bas','bat','bamus','batis','bant']),
      act('Futur I – 1. und 2. Konjugation', 'ich werde lieben', 'ama', ['bo','bis','bit','bimus','bitis','bunt']),
      act('Futur I – 3. und 4. Konjugation', 'ich werde lenken (regere)', 'reg', ['am','es','et','emus','etis','ent']),
      act('Perfekt', 'ich habe geliebt / ich liebte', 'amav', ['i','isti','it','imus','istis','erunt']),
      act('Plusquamperfekt', 'ich hatte geliebt', 'amav', ['eram','eras','erat','eramus','eratis','erant'])
    ], 'gt-grid--5');
    html += '</div>';

    html += '<div data-voice="pas">' + this._passiv() + '</div>';

    // esse steht nicht mehr hier, sondern mit allen Formen bei den unregelmäßigen Verben
    html += '<p class="gt-note">esse, posse, ire und andere unregelmäßige Verben findest du unter ' +
      '<a href="' + App.topicUrl('unregelmaessige') + '">Unregelmäßige Verben</a>.</p>';

    el.innerHTML = html;
    this.setVoice(location.hash === '#passiv' ? 'pas' : 'act');
  },

  // Umschalter Aktiv | Passiv; steht auch in der Adresse (…/konjugationen/#passiv)
  setVoice(voice) {
    VoiceSwitch.set(document.getElementById('gt-konj-content'), voice);
    history.replaceState(null, '', location.pathname + location.search + (voice === 'pas' ? '#passiv' : ''));
  },

  // ── Passiv ────────────────────────────────────────────────
  // Gliederung: Präsensstamm (eigene Endungen) und Perfektstamm (PPP + esse).
  // Bei jeder Form ist die Personalendung orange: forms = ['am|or', 'ama|ris', …]
  _passiv() {
    const P   = ['1. Sg.', '2. Sg.', '3. Sg.', '1. Pl.', '2. Pl.', '3. Pl.'];
    const hl  = f => { const [stem, end] = f.split('|'); return this._hl(stem, end); };
    const DE  = {
      praes: p => ['ich werde ', 'du wirst ', 'er wird ', 'wir werden ', 'ihr werdet ', 'sie werden '].map(x => x + p),
      impf:  p => ['ich wurde ', 'du wurdest ', 'er wurde ', 'wir wurden ', 'ihr wurdet ', 'sie wurden '].map(x => x + p),
      fut:   p => DE.praes(p + ' werden'),
      perf:  p => ['ich bin ', 'du bist ', 'er ist ', 'wir sind ', 'ihr seid ', 'sie sind '].map(x => x + p + ' worden'),
      plqpf: p => ['ich war ', 'du warst ', 'er war ', 'wir waren ', 'ihr wart ', 'sie waren '].map(x => x + p + ' worden'),
      fut2:  p => DE.praes(p + ' worden sein')
    };
    const pas = (title, sub, forms, de) => this.card(title, sub, ['Person', 'Form', 'Deutsch'],
      forms.map((f, i) => [P[i], hl(f), '<span class="gt-de">' + de[i] + '</span>']));
    const ends = ['r', 'ris', 'tur', 'mur', 'mini', 'ntur'];
    const same = stem => ends.map(e => stem + '|' + e);
    const ppp  = esse => esse.map((e, i) => 'amat|' + (i < 3 ? 'us ' : 'i ') + e);

    return this.grid([
      this.note('Aktiv oder Passiv?', [
        '<b>Aktiv:</b> Das Subjekt tut etwas. <em>amo</em> – ich liebe',
        '<b>Passiv:</b> Mit dem Subjekt geschieht etwas. <em>amor</em> – ich werde geliebt']),
      this.note('Achtung beim Übersetzen', [
        '<b>werden + Partizip</b> ist Passiv: <em>audior</em> – ich werde gehört',
        '<b>werden + Infinitiv</b> ist Futur: <em>audiam</em> – ich werde hören',
        '<b>Beides zusammen</b> ist Futur Passiv: <em>audiar</em> – ich werde gehört werden']),
      this.note('Von wem? Wodurch?', [
        '<b>Urheber</b> (Person): <em>a/ab</em> + Ablativ. <em>Liber <b>ab Aemilio</b> legitur.</em> – Das Buch wird von Aemilius gelesen.',
        '<b>Ursache</b> (Sache): Ablativ ohne Präposition. <em>Pisces <b>navibus</b> feruntur.</em> – Die Fische werden mit Schiffen gebracht.'])
    ]) +

    this.head('Präsensstamm', 'Präsens, Imperfekt, Futur I: ein Wort mit eigenen Endungen') +
    this.grid([
      this.card('Die Endungen', 'Aktiv → Passiv', ['Person', 'Aktiv', 'Passiv'],
        [['-o / -m', '-(o)r'], ['-s', '-ris'], ['-t', '-tur'], ['-mus', '-mur'], ['-tis', '-mini'], ['-nt', '-ntur']]
          .map(([a, p], i) => [P[i], a, this._hl('', p)])),
      pas('Präsens – a-Konjugation', 'Infinitiv: amari', ['am|or', ...same('ama').slice(1, 5), 'ama|ntur'], DE.praes('geliebt')),
      pas('Präsens – e-Konjugation', 'Infinitiv: moneri', ['mone|or', ...same('mone').slice(1)], DE.praes('gemahnt')),
      pas('Präsens – konsonantische Konjugation', 'Infinitiv: mitti (!)', ['mitt|or', 'mitte|ris', 'mitti|tur', 'mitti|mur', 'mitti|mini', 'mittu|ntur'], DE.praes('geschickt')),
      pas('Präsens – Mischkonjugation', 'Infinitiv: capi (!)', ['capi|or', 'cape|ris', 'capi|tur', 'capi|mur', 'capi|mini', 'capiu|ntur'], DE.praes('gefangen')),
      pas('Präsens – i-Konjugation', 'Infinitiv: audiri', ['audi|or', ...same('audi').slice(1, 5), 'audiu|ntur'], DE.praes('gehört')),
      pas('Imperfekt', 'alle Konjugationen: -ba-', same('amaba'), DE.impf('geliebt')),
      pas('Futur I – a- und e-Konjugation', 'wie amabo, amabis …', ['amab|or', 'amabe|ris', 'amabi|tur', 'amabi|mur', 'amabi|mini', 'amabu|ntur'], DE.fut('geliebt')),
      pas('Futur I – übrige Konjugationen', 'wie mittam, mittes …', ['mitta|r', ...same('mitte').slice(1)], DE.fut('geschickt'))
    ]) +

    this.head('Perfektstamm', 'Perfekt, Plusquamperfekt, Futur exakt: zwei Wörter, PPP + esse') +
    this.grid([
      this.card('So entsteht das PPP', 'letzte Stammform, endet auf -um', ['Konjugation', 'Perfekt', 'PPP'], [
        ['a-Konj.', hl('laud|avi'), hl('laud|atum')],
        ['e-Konj.', hl('hab|ui'),   hl('hab|itum')],
        ['i-Konj.', hl('aud|ivi'),  hl('aud|itum')],
        ['kons. Konj.',  'misi', 'mis' + this._hl('', 'sum')],
        ['Mischkonj.', 'cepi', 'cap' + this._hl('', 'tum')]
      ]),
      this.note('Das PPP richtet sich nach dem Subjekt', [
        'Es wird wie <em>bonus/a/um</em> dekliniert: <em>amatus/a/um</em>, Plural <em>amati/ae/a</em>.',
        '<em>Caesar a Romanis amat<b>us</b> est.</em> – Caesar ist von den Römern geliebt worden.',
        '<em>Iulia a Caesare amat<b>a</b> est.</em> – Iulia ist von Caesar geliebt worden.',
        '<em>Quintus et Gaius a magistro laudat<b>i</b> sunt.</em> – Quintus und Gaius sind vom Lehrer gelobt worden.']),
      this.note('Gut zu wissen', [
        'Bei regelmäßigem Perfekt ist auch das PPP regelmäßig. Bei der konsonantischen und der Mischkonjugation musst du es auswendig lernen (‑tum, ‑sum, ‑ssum).',
        'In Erzählungen übersetzt man das Perfekt meist mit „wurde“: <em>amatus est</em> – er wurde geliebt.',
        'Alle Formen zum Üben: <a href="' + App.topicUrl('vokabeln') + '">Vokabeln → Passivstämme</a>'])
    ], 'gt-grid--neben') +
    this.grid([
      pas('Perfekt', 'PPP + sum', ppp(['sum', 'es', 'est', 'sumus', 'estis', 'sunt']), DE.perf('geliebt')),
      pas('Plusquamperfekt', 'PPP + eram', ppp(['eram', 'eras', 'erat', 'eramus', 'eratis', 'erant']), DE.plqpf('geliebt')),
      pas('Futur exakt (Futur II)', 'PPP + ero', ppp(['ero', 'eris', 'erit', 'erimus', 'eritis', 'erunt']), DE.fut2('geliebt'))
    ]);
  }
});
