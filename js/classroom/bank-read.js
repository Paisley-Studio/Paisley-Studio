/* =========================================================
   LEARNING RESOURCES BANK: reading a PDF of questions
   ---------------------------------------------------------
   No page in it, so node can test it (functions/test/bank-read.test.js).
     find(pages, answers)   pages: [{ w, h, items: [{ s, x, y, w, h }] }] in points, y down from the top of the page.
                            -> { qs: [{ n, marks, text, parts: [{ page, y0, y1 }], hide: [{ page, x, y, w, h }] }], turn }
                            answers: true for a marking scheme, where "1(a)", "1(b)" and "2" start the rows.
                            turn: { page, y } where a marking scheme starts in the same file, or null.
     topic(subjectId, text) the topic its words point to, or ''
     terms(query)           the words to look for: "human body" also finds heart, lungs and kidneys
     match(text, query)     how well a question fits a search, 0 when it does not
   A question starts at a number in the left margin that carries on counting: 1, 2, 3. Numbers inside
   tables and sums are ignored because they stand somewhere else or break the count.
========================================================= */
var BankRead = (function () {
  'use strict';

  /* ---------- pieces of text into lines ---------- */
  function lines(page, p) {
    var L = [];
    page.items.filter(function (i) { return i.s && i.s.trim(); }).sort(function (a, b) { return a.y - b.y || a.x - b.x; }).forEach(function (i) {
      var mid = i.y + i.h / 2, l = L.filter(function (k) { return Math.abs(k.mid - mid) < Math.max(3, 0.45 * Math.min(k.h, i.h)); })[0];
      if (!l) { l = { page: p, mid: mid, y: i.y, h: i.h, it: [] }; L.push(l); } l.it.push(i); l.y = Math.min(l.y, i.y); l.h = Math.max(l.h, i.h);
    });
    L.forEach(function (l) {
      l.it.sort(function (a, b) { return a.x - b.x; }); l.x = l.it[0].x; l.end = l.y + l.h; var end = null;
      l.s = l.it.map(function (i) { var gap = end !== null && i.x - end > 0.18 * i.h; end = i.x + i.w; return (gap ? ' ' : '') + i.s; }).join('').replace(/\s+/g, ' ').trim();
    });
    return L.sort(function (a, b) { return a.y - b.y; });
  }
  /* The same words at the top or bottom of many pages, page numbers and copyright lines are not part of a question. */
  function furniture(all, pages) {
    var seen = {}; function key(l) { return l.s.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' '); } function edge(l) { var h = pages[l.page].h; return l.y < 0.12 * h || l.end > 0.9 * h; }
    all.forEach(function (l) { if (edge(l)) { var k = key(l); (seen[k] = seen[k] || {})[l.page] = 1; } });
    all.forEach(function (l) {
      var k = key(l), n = Object.keys(seen[k] || {}).length;
      l.off = edge(l) && (n >= 2 && n >= 0.3 * pages.length && k.length > 1 && !/^#[.)]?$/.test(k) || (l.end > 0.9 * pages[l.page].h || l.y < 0.07 * pages[l.page].h) && /^(page )?#( (of|\/) #)?$/.test(k)) || edge(l) && /\bpage \d+\b/i.test(l.s) || /^(\u00a9|copyright)|all rights reserved|turn over|blank page/i.test(l.s) && l.s.length < 160;
    });
  }

  /* ---------- the numbers questions start with ---------- */
  function starter(l, answers) {
    var m = l.s.match(/^(?:question|ques|q)\s*\.?\s*(\d{1,3})\b\s*[.):]?/i); if (m) return { n: +m[1], sure: 2, len: m[0].length };
    m = l.s.match(answers ? /^(\d{1,3})\s*[.)]?\s*(?=$|\s|\(?[a-h]\)|\(|[a-h]\b)/ : /^(\d{1,3})\s*([.)])(?!\d)/); if (m) return { n: +m[1], sure: answers ? 1 : 2, len: m[0].length };
    m = l.s.match(/^(\d{1,3})(?=\s|$)/); if (!m) return null;
    /* a bare number only counts when it stands apart from what follows, or alone */
    var a = l.it[0], b = l.it[1]; if (/^\d{1,3}$/.test(a.s.trim()) && (!b || b.x - (a.x + a.w) > 0.5 * a.h)) return { n: +m[1], sure: 1, len: m[0].length };
    return null;
  }
  /* The longest count that goes up by one, standing in one column at the left. A marking scheme may repeat a number (1(a), 1(b)) and miss one. */
  function chain(L, pages, answers) {
    var C = L.filter(function (l) { return !l.off; }).map(function (l) { var s = starter(l, answers); return s && s.n > 0 && s.n < 400 && l.x < 0.42 * pages[l.page].w ? { l: l, n: s.n, sure: s.sure, len: s.len } : null; }).filter(Boolean), best = [];
    C.forEach(function (c0) {
      if (best.some(function (k) { return k === c0; })) return; var col = C.filter(function (c) { return Math.abs(c.l.x - c0.l.x) < 14 || Math.abs(c.l.x + width(c) - c0.l.x - width(c0)) < 6; }), out = [], cur = null;
      col.slice(col.indexOf(c0)).forEach(function (c) { if (cur === null || c.n === cur + 1 || (answers && c.n > cur && c.n <= cur + 3)) { out.push(c); cur = c.n; } });
      var score = out.length + 0.1 * out.reduce(function (a, c) { return a + c.sure; }, 0) - (c0.n > 1 ? 0.5 : 0); if (out.length && score > (best.score || 0)) { best = out; best.score = score; }
    });
    return best;
  }
  /* Where the old number stands on the page, so the new paper can count for itself. */
  function hidden(l, len, out) {
    var left = l.s.slice(0, len).replace(/\s/g, '').length; l.it.some(function (i) { var s = i.s.replace(/\s/g, '').length; if (left <= 0) return true; var part = Math.min(1, left / Math.max(1, s)); out.push({ page: l.page, x: i.x - 1.5, y: i.y - 1, w: i.w * part + (part === 1 ? 3 : 1.5), h: i.h + 2 }); left -= s; return false; });
  }
  /* The words inside part of a page, after a cut by hand. */
  function textIn(pages, parts) { return [].concat.apply([], parts.map(function (p) { return lines(pages[p.page], p.page).filter(function (l) { return l.mid >= p.y0 && l.mid <= p.y1; }).map(function (l) { return l.s; }); })).join('\n').replace(/[._\u2026]{4,}/g, ' ').replace(/[ \t]+/g, ' ').trim(); }
  function width(c) { return c.l.it[0].w; }
  function marksOf(t, answers) {
    if (answers) return 0; var m = t.match(/total(?: for question \d+)?(?: is)?[\s:]*\[?\(?(\d{1,3})\s*(?:marks?)?/i); if (m && +m[1] < 100) return +m[1];
    var sum = 0; (t.match(/\[\s*\d{1,2}\s*(?:marks?)?\s*\]|\(\s*\d{1,2}\s*marks?\s*\)/gi) || []).forEach(function (k) { sum += Number(k.match(/\d+/)[0]); });
    if (!sum) (t.match(/\((\d{1,2})\)(?=\s*(\n|$))/g) || []).forEach(function (k) { sum += Number(k.match(/\d+/)[0]); }); return sum > 100 ? 0 : sum;
  }
  var ANSWERS = /^(?:\W*)(?:mark(?:ing|s)?\s*schemes?|answers?|answer key|model answers|solutions|worked solutions|suggested answers)\b/i;

  function find(pages, answers) {
    var all = [].concat.apply([], pages.map(lines)); furniture(all, pages); var L = all.filter(function (l) { return !l.off; }), turn = null;
    /* a marking scheme further on in the same file: a heading, and then the count starts again */
    if (!answers) L.some(function (l, i) { if (!i || l.s.length > 70 || !ANSWERS.test(l.s)) return false; var after = chain(L.slice(i + 1), pages, true), before = chain(L.slice(0, i), pages, false); if (after.length < 1 || before.length < 1 || after[0].n > before[0].n + 1) return false; turn = { page: l.page, y: l.y }; L = L.slice(0, i); return true; });
    var K = chain(L, pages, answers), qs = K.map(function (c, k) {
      var next = K[k + 1], from = L.indexOf(c.l), to = next ? L.indexOf(next.l) : L.length, mine = L.slice(from, to), parts = [], last = next ? next.l.page : turn ? turn.page : pages.length - 1;
      for (var p = c.l.page; p <= last; p++) {
        /* a page that starts with the next question gives nothing to this one */
        var here = all.filter(function (l) { return l.page === p; }), top = here.filter(function (l) { return l.off && l.end < 0.2 * pages[p].h; }).reduce(function (a, l) { return Math.max(a, l.end + 3); }, 0), foot = here.filter(function (l) { return l.off && l.y > 0.8 * pages[p].h; }).reduce(function (a, l) { return Math.min(a, l.y - 3); }, pages[p].h);
        var y0 = p === c.l.page ? Math.max(0, c.l.y - 5) : top, y1 = next && p === next.l.page ? next.l.y - 5 : turn && !next && p === turn.page ? turn.y - 5 : foot; if (y1 - y0 < 8) continue;
        if (p > c.l.page && next && p === next.l.page && !mine.some(function (l) { return l.page === p; }) && next.l.y < 0.22 * pages[p].h) continue; parts.push({ page: p, y0: y0, y1: y1 });
      }
      var text = mine.map(function (l, i) { return i ? l.s : l.s.slice(c.len).trim(); }).filter(Boolean).join('\n'), hide = [];
      hidden(c.l, c.len, hide); if (answers) mine.slice(1).forEach(function (l) { var st = starter(l, true); if (st && st.n === c.n && Math.abs(l.x - c.l.x) < 14) hidden(l, st.len, hide); });
      return { n: c.n, marks: marksOf(text, answers), text: text.replace(/[._\u2026]{4,}/g, ' ').replace(/[ \t]+/g, ' ').trim(), parts: parts, hide: hide };
    });
    return { qs: qs, turn: turn };
  }

  /* ---------- what a question is about ---------- */
  var TOPICS = {
    biology: { 'Cells': 'cell membrane nucleus cytoplasm mitochondria chloroplast ribosome vacuole organelle microscope magnification', 'Movement into and out of cells': 'diffusion osmosis active transport water potential concentration gradient plasmolysed turgid', 'Enzymes': 'enzyme substrate active site amylase protease lipase denature optimum', 'Plant nutrition': 'photosynthesis chlorophyll stomata palisade mesophyll guard leaf glucose starch', 'Human nutrition and digestion': 'digestion digestive stomach intestine villi pancreas liver bile teeth diet vitamin oesophagus saliva', 'Transport in plants': 'xylem phloem transpiration potometer translocation root hair', 'Circulation and blood': 'heart blood artery arteries vein capillary ventricle atrium valve plasma platelets haemoglobin coronary circulatory pulse', 'Breathing and respiration': 'lungs lung alveoli trachea bronchi diaphragm ribs breathing respiration aerobic anaerobic lactic ventilation', 'Excretion': 'kidney urine urea ureter bladder nephron glomerulus excretion dialysis', 'Coordination and response': 'neurone nerve reflex synapse brain spinal eye retina iris hormone adrenaline insulin auxin tropism receptor', 'Homeostasis': 'homeostasis sweat vasodilation vasoconstriction glucagon temperature skin', 'Reproduction': 'reproduction pollen ovule ovary uterus sperm fertilisation placenta menstrual testosterone oestrogen embryo flower pollination', 'Inheritance': 'gene allele dominant recessive genotype phenotype heterozygous homozygous chromosome mitosis meiosis dna punnett', 'Evolution and variation': 'variation mutation natural selection evolution adaptation species', 'Disease and immunity': 'pathogen antibody vaccine immunity bacteria virus infection lymphocyte phagocyte antibiotic', 'Ecology': 'ecosystem food chain web producer consumer decomposer habitat population biomass trophic nitrogen carbon deforestation pollution', 'Skeleton and muscles': 'skeleton bone muscle joint tendon ligament biceps triceps cartilage', 'Classification': 'classification kingdom vertebrate arthropod dichotomous binomial mammal fungi' },
    chemistry: { 'States of matter': 'solid liquid gas melting boiling evaporation condensation sublimation particles kinetic', 'Atomic structure': 'proton neutron electron isotope nucleon shell atomic electronic', 'Bonding': 'ionic covalent metallic bond lattice giant molecule dot-and-cross graphite diamond', 'Moles and equations': 'mole moles relative formula mass empirical balanced concentration yield stoichiometry', 'Electrolysis': 'electrolysis electrode anode cathode electrolyte electroplating', 'Energy changes': 'exothermic endothermic enthalpy activation bond energy', 'Rates of reaction': 'rate catalyst collision surface area reaction faster', 'Reversible reactions': 'equilibrium reversible haber contact process', 'Acids, bases and salts': 'acid alkali base salt neutralisation ph indicator titration hydroxide', 'Periodic Table': 'periodic group period halogen alkali noble transition', 'Metals': 'metal reactivity extraction rust alloy blast furnace displacement aluminium iron zinc', 'Air and water': 'atmosphere pollutant greenhouse nitrogen oxides chlorination', 'Organic chemistry': 'alkane alkene hydrocarbon polymer ethanol carboxylic ester cracking fractional petroleum homologous', 'Separation and analysis': 'chromatography filtration distillation crystallisation flame test precipitate cation anion' },
    physics: { 'Motion': 'speed velocity acceleration distance time graph', 'Forces': 'force weight friction resultant newton moment pivot spring extension', 'Momentum': 'momentum impulse collision', 'Energy and power': 'energy work power efficiency kinetic potential joules renewable', 'Pressure and density': 'pressure density pascal depth volume mass', 'Thermal physics': 'heat temperature conduction convection radiation thermal evaporation specific capacity latent', 'Waves': 'wave wavelength frequency amplitude reflection refraction diffraction', 'Light': 'light lens mirror ray critical angle spectrum prism optical', 'Sound': 'sound echo ultrasound loudness pitch', 'Electricity': 'current voltage resistance circuit ammeter voltmeter ohm charge fuse diode potential', 'Magnetism': 'magnet magnetic electromagnet motor generator transformer coil induced', 'Nuclear physics': 'radioactive alpha beta gamma half-life nucleus decay isotope fission fusion', 'Space physics': 'orbit planet star galaxy solar moon universe redshift' },
    mathematics: { 'Number': 'prime factor multiple hcf lcm standard form fraction percentage ratio rounding bounds interest', 'Algebra': 'solve factorise expand simplify equation inequality sequence nth formula quadratic simultaneous function', 'Coordinate geometry': 'gradient midpoint coordinates perpendicular parallel y-intercept', 'Geometry': 'angle polygon circle tangent similar congruent bearing symmetry', 'Mensuration': 'area perimeter volume cylinder cone sphere surface prism sector arc', 'Trigonometry': 'sin cos tan trigonometry sine cosine pythagoras elevation', 'Transformations and vectors': 'vector translation rotation reflection enlargement transformation', 'Probability': 'probability random venn tree bag dice', 'Statistics': 'mean median mode histogram frequency scatter cumulative quartile', 'Calculus': 'differentiate integrate derivative dy/dx integral stationary' },
    geography: { 'Rivers': 'river waterfall meander delta floodplain discharge erosion', 'Coasts': 'coast longshore spit beach cliff wave-cut coral', 'Earthquakes and volcanoes': 'earthquake volcano plate tectonic magma epicentre', 'Weather and climate': 'climate weather rainfall temperature tropical rainforest desert', 'Population': 'population birth death migration density pyramid', 'Settlement': 'settlement urban city rural slum megacity', 'Industry and energy': 'industry factory energy renewable tourism', 'Farming and food': 'farming agriculture crop irrigation food' },
    'computer-science': { 'Data representation': 'binary hexadecimal denary ascii bit byte compression pixel', 'Hardware': 'cpu ram rom register processor storage sensor embedded', 'Networks': 'network router ip mac packet internet protocol', 'Security': 'malware phishing encryption firewall password', 'Algorithms': 'algorithm flowchart pseudocode trace sort search loop', 'Programming': 'variable array procedure function iteration selection string', 'Databases': 'database sql record field primary', 'Logic': 'logic gate truth nand nor xor' },
    economics: { 'Demand and supply': 'demand supply price equilibrium elasticity market', 'Money and banking': 'money bank interest central', 'Government policy': 'tax fiscal monetary budget government subsidy', 'Trade': 'trade export import tariff exchange', 'Growth and employment': 'gdp inflation unemployment growth' },
    'business-studies': { 'Business activity': 'stakeholder entrepreneur objective partnership sole trader limited', 'People': 'motivation recruitment training leadership wage', 'Marketing': 'marketing price promotion segment brand', 'Operations': 'production quality lean break-even stock', 'Finance': 'cash flow profit loan balance ratio' }
  };
  TOPICS['cbc-biology'] = TOPICS.biology; TOPICS['cbc-chemistry'] = TOPICS.chemistry; TOPICS['cbc-physics'] = TOPICS.physics; TOPICS['cbc-mathematics'] = TOPICS.mathematics; TOPICS['cbc-geography'] = TOPICS.geography; TOPICS['cbc-computer-science'] = TOPICS['computer-science']; TOPICS['further-mathematics'] = TOPICS.mathematics;
  TOPICS.science = TOPICS['cbc-integrated-science'] = Object.assign({}, TOPICS.biology, TOPICS.chemistry, TOPICS.physics);
  /* Wide ideas that a question may never name */
  var IDEAS = { 'human body': 'heart blood lung kidney liver stomach intestine brain bone muscle skin digest breath nerve hormone skeleton artery alveoli organ', 'body systems': 'heart blood lung kidney digest breath nerve hormone skeleton', 'plants': 'leaf root stem xylem phloem photosynthesis flower pollen stomata chlorophyll', 'electricity': 'current voltage resistance circuit ammeter voltmeter ohm potential difference charge', 'forces': 'force newton weight friction moment spring acceleration', 'shapes': 'triangle circle rectangle polygon quadrilateral cylinder cone sphere', 'space': 'orbit planet star galaxy moon solar', 'environment': 'pollution ecosystem deforestation habitat greenhouse climate', 'genetics': 'gene allele chromosome genotype phenotype dna inherit', 'breathing': 'lung alveoli trachea diaphragm bronch', 'digestion': 'digest stomach intestine enzyme villi bile', 'chemical bonding': 'ionic covalent metallic bond lattice', 'triangles': 'triangle pythagoras sine cosine hypotenuse' };

  function norm(t) { return ' ' + String(t || '').toLowerCase().replace(/[^a-z0-9\-\/]+/g, ' ').trim() + ' '; }
  /* A word also stands for its plain endings: lung and lungs, digest and digestion. */
  function count(text, word) { var i = -1, n = 0; while ((i = text.indexOf(' ' + word, i + 1)) >= 0) n++; return n; }
  function stem(w) { return w.length > 4 ? w.replace(/(?:ies)$/, 'y').replace(/([^s])s$/, '$1') : w; }
  function topic(subjectId, text) {
    var T = TOPICS[subjectId], t = norm(text), best = ''; if (!T) return ''; var top = 0;
    Object.keys(T).forEach(function (k) { var s = T[k].split(' ').reduce(function (a, w) { var c = count(t, stem(w)); return a + (c ? 1 + Math.min(2, c - 1) * 0.3 : 0); }, 0); if (s > top) { top = s; best = k; } }); return best;
  }
  function terms(q) {
    q = norm(q).trim(); if (!q) return []; var out = [q].concat(q.split(' ').length > 1 ? q.split(' ').filter(function (w) { return w.length > 2 && !/^(the|and|for|with|from|about)$/.test(w); }).map(stem) : [stem(q)]);
    Object.keys(IDEAS).forEach(function (k) { if (q === k || stem(q) === stem(k)) out = out.concat(IDEAS[k].split(' ').map(function (w) { return '~' + w; })); }); return out.filter(function (w, i) { return out.indexOf(w) === i; });
  }
  /* The whole phrase counts most, then every word of it, then the ideas it stands for. */
  function match(text, q) {
    var t = norm(text), W = terms(q); if (!W.length) return 1; var phrase = W[0], words = W.slice(1).filter(function (w) { return w[0] !== '~'; }), near = W.filter(function (w) { return w[0] === '~'; });
    if (count(t, phrase)) return 100 + count(t, phrase); if (words.length && words.every(function (w) { return count(t, w); })) return 50; var n = near.filter(function (w) { return count(t, w.slice(1)); }).length; return n ? 10 + n : 0;
  }
  return { find: find, lines: lines, textIn: textIn, marksOf: marksOf, topic: topic, topicsOf: function (id) { return Object.keys(TOPICS[id] || {}); }, terms: terms, match: match };
})();
if (typeof module !== 'undefined') module.exports = BankRead;
