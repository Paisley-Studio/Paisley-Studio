/* Paisley iBoard: calculators that show every step. Load it after the other science files.
     LIST            [{ id, tab, name, fields: [[key, label, start]], blank, run(values) -> lines }]
     command(text)   lines of working for something typed, or null when it is not a calculation
   A "blank" calculator works out whichever box is left empty. */
var IBoardFormulas = (function () {
  'use strict';
  var S = IBoardScience, K = S.kit, low = K.low, X = ' \u00d7 ', D = ' \u00f7 ', AV = 6.02e23;
  function up(n) { return String(n).replace(/[-\d]/g, function (d) { return d === '-' ? '\u207b' : '\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079'[d]; }); }
  /* Up to four figures, and standard form for the very large and very small. */
  function num(n) {
    if (!isFinite(n)) throw new Error('That cannot be worked out. Check for a zero.');
    if (n === 0) return '0'; var a = Math.abs(n); if (a >= 1e7 || a < 1e-3) { var p = n.toExponential(3).split('e'); return Number(p[0]) + X + '10' + up(Number(p[1])); }
    var r = a >= 1000 ? Math.round(n * 100) / 100 : Number(n.toPrecision(5)); return String(r).replace('-', '\u2212');
  }
  function eq(n) { var r = Math.abs(n) >= 1000 ? Math.round(n * 100) / 100 : Number(n.toPrecision(5)); return (Math.abs(n - r) <= Math.abs(n) * 1e-9 || Math.abs(n) >= 1e7 || Math.abs(n) < 1e-3 ? '= ' : '\u2248 ') + num(n); }
  function read(t, what) { t = String(t == null ? '' : t).trim().replace(/\u2212/g, '-').replace(/,(?=\d{3}\b)/g, ''); var m = t.match(/^(-?\d*\.?\d+)(?:\s*(?:e|[x\u00d7*]\s*10\s*\^?)\s*(-?\d+))?(?:\s*[^\d\s].*)?$/i); if (!m) throw new Error('Type a number for ' + what + '.'); return Number(m[1]) * Math.pow(10, Number(m[2] || 0)); }
  function many(t) { return (String(t).replace(/\u2212/g, '-').match(/-?\d*\.?\d+/g) || []).map(Number); }

  /* ---------- formulas of the kind A = k × B × C². Any one letter can be worked out. ----------
     id | subject | name | letter=k*letter^power*... (a power below 0 divides) | letter: label, unit; ... | other names */
  var RULES = [
    'ohm|Physics|Ohm\u2019s law|V=I*R|V:Voltage,V;I:Current,A;R:Resistance,\u03a9|ohms law',
    'power|Physics|Electrical power|P=V*I|P:Power,W;V:Voltage,V;I:Current,A|',
    'heatw|Physics|Power and resistance|P=I^2*R|P:Power,W;I:Current,A;R:Resistance,\u03a9|',
    'charge|Physics|Charge|Q=I*t|Q:Charge,C;I:Current,A;t:Time,s|',
    'evq|Physics|Energy and charge|E=Q*V|E:Energy,J;Q:Charge,C;V:Voltage,V|',
    'ept|Physics|Energy and power|E=P*t|E:Energy,J;P:Power,W;t:Time,s|',
    'newton|Physics|Force and acceleration|F=m*a|F:Force,N;m:Mass,kg;a:Acceleration,m/s\u00b2|newtons second law',
    'weight|Physics|Weight|W=m*g|W:Weight,N;m:Mass,kg;g:Gravity,N/kg,9.8|',
    'speed|Physics|Speed|s=v*t|s:Distance,m;v:Speed,m/s;t:Time,s|distance speed time',
    'accel|Physics|Acceleration|\u0394v=a*t|\u0394v:Change in speed,m/s;a:Acceleration,m/s\u00b2;t:Time,s|',
    'momentum|Physics|Momentum|p=m*v|p:Momentum,kg m/s;m:Mass,kg;v:Speed,m/s|',
    'work|Physics|Work done|W=F*s|W:Work,J;F:Force,N;s:Distance,m|',
    'kinetic|Physics|Kinetic energy|E=0.5*m*v^2|E:Kinetic energy,J;m:Mass,kg;v:Speed,m/s|ke',
    'gravity|Physics|Gravitational energy|E=m*g*h|E:Energy,J;m:Mass,kg;g:Gravity,N/kg,9.8;h:Height,m|gpe',
    'elastic|Physics|Energy in a spring|E=0.5*k*e^2|E:Energy,J;k:Spring constant,N/m;e:Extension,m|',
    'hooke|Physics|Spring force|F=k*e|F:Force,N;k:Spring constant,N/m;e:Extension,m|',
    'moment|Physics|Moment of a force|M=F*d|M:Moment,N m;F:Force,N;d:Distance,m|',
    'density|Physics|Density|m=\u03c1*V|m:Mass,kg;\u03c1:Density,kg/m\u00b3;V:Volume,m\u00b3|',
    'pressure|Physics|Pressure|F=p*A|F:Force,N;p:Pressure,Pa;A:Area,m\u00b2|',
    'depth|Physics|Pressure in a liquid|p=h*\u03c1*g|p:Pressure,Pa;h:Depth,m;\u03c1:Density,kg/m\u00b3;g:Gravity,N/kg,9.8|',
    'waves|Physics|Wave speed|v=f*\u03bb|v:Wave speed,m/s;f:Frequency,Hz;\u03bb:Wavelength,m|wave equation',
    'heat|Physics|Heat energy|Q=m*c*\u0394T|Q:Energy,J;m:Mass,kg;c:Specific heat capacity,J/kg \u00b0C,4200;\u0394T:Temperature change,\u00b0C|specific heat capacity',
    'latent|Physics|Latent heat|Q=m*L|Q:Energy,J;m:Mass,kg;L:Specific latent heat,J/kg|',
    'einstein|Physics|Mass and energy|E=m*c^2|E:Energy,J;m:Mass,kg;c:Speed of light,m/s,3e8|',
    'vit|Physics|Electrical energy|E=V*I*t|E:Energy,J;V:Voltage,V;I:Current,A;t:Time,s|',
    'pv2|Physics|Power from voltage|P=V^2*R^-1|P:Power,W;V:Voltage,V;R:Resistance,\u03a9|',
    'resist|Physics|Resistance of a wire|R=\u03c1*L*A^-1|R:Resistance,\u03a9;\u03c1:Resistivity,\u03a9 m;L:Length,m;A:Area,m\u00b2|resistivity',
    'pfv|Physics|Power of something moving|P=F*v|P:Power,W;F:Force,N;v:Speed,m/s|',
    'eff|Physics|Efficiency, energy|U=0.01*e*T|U:Useful energy,J;e:Efficiency,%;T:Total energy,J|efficiency',
    'effp|Physics|Efficiency, power|U=0.01*e*T|U:Useful power,W;e:Efficiency,%;T:Total power,W|',
    'impulse|Physics|Impulse|J=F*t|J:Impulse,N s;F:Force,N;t:Time,s|',
    'centri|Physics|Centripetal force|F=m*v^2*r^-1|F:Force,N;m:Mass,kg;v:Speed,m/s;r:Radius,m|',
    'freq|Physics|Frequency and period|f=T^-1|f:Frequency,Hz;T:Period,s|',
    'wire|Physics|Force on a wire in a magnetic field|F=B*I*L|F:Force,N;B:Field,T;I:Current,A;L:Length,m|',
    'transf|Physics|Transformer|Vs=Vp*Ns*Np^-1|Vs:Secondary voltage,V;Vp:Primary voltage,V;Ns:Secondary turns,turns;Np:Primary turns,turns|transformer',
    'boyle|Physics|Boyle\u2019s law|p2=p1*V1*V2^-1|p2:New pressure,kPa;p1:First pressure,kPa;V1:First volume,cm\u00b3;V2:New volume,cm\u00b3|boyles law',
    'charles|Physics|Charles\u2019s law|V2=V1*T2*T1^-1|V2:New volume,cm\u00b3;V1:First volume,cm\u00b3;T2:New temperature,K;T1:First temperature,K|charless law,charles law',
    'gaylus|Physics|Pressure law|p2=p1*T2*T1^-1|p2:New pressure,kPa;p1:First pressure,kPa;T2:New temperature,K;T1:First temperature,K|',
    'gravforce|Physics|Law of gravitation|F=6.67e-11*M*m*r^-2|F:Force,N;M:First mass,kg;m:Second mass,kg;r:Distance apart,m|',
    'photon|Physics|Energy of a photon|E=6.63e-34*f|E:Energy,J;f:Frequency,Hz|',
    'gasv|Chemistry|Volume of a gas|V=24*n|V:Volume,dm\u00b3;n:Amount,mol|gas volume,molar volume',
    'conc|Chemistry|Concentration|n=0.001*c*V|n:Amount,mol;c:Concentration,mol/dm\u00b3;V:Volume,cm\u00b3|',
    'concg|Chemistry|Concentration in g/dm\u00b3|m=0.001*c*V|m:Mass,g;c:Concentration,g/dm\u00b3;V:Volume,cm\u00b3|',
    'yield|Chemistry|Percentage yield|A=0.01*Y*T|A:Mass made,g;Y:Yield,%;T:Greatest possible mass,g|',
    'calor|Chemistry|Energy from burning|q=m*c*\u0394T|q:Energy,J;m:Mass of water,g;c:Heat capacity of water,J/g \u00b0C,4.18;\u0394T:Temperature rise,\u00b0C|calorimetry',
    'rate|Chemistry|Rate of reaction|V=r*t|V:Gas made or used,cm\u00b3;r:Rate,cm\u00b3/s;t:Time,s|',
    'rf|Chemistry|Rf value|d=Rf*s|d:Distance moved by the dye,cm;Rf:Rf value,;s:Distance moved by the solvent,cm|',
    'avogadro|Chemistry|Number of particles|N=6.02e23*n|N:Particles,;n:Amount,mol|avogadro',
    'magnify|Biology|Magnification|I=M*A|I:Image size,mm;M:Magnification,;A:Actual size,mm|',
    'cardiac|Biology|Cardiac output|C=H*S|C:Cardiac output,cm\u00b3/min;H:Heart rate,beats/min;S:Stroke volume,cm\u00b3|',
    'lungsv|Biology|Air breathed each minute|M=T*B|M:Minute volume,dm\u00b3;T:Tidal volume,dm\u00b3;B:Breaths each minute,|minute ventilation',
    'bmi|Biology|Body mass index|m=B*h^2|m:Mass,kg;B:BMI,;h:Height,m|',
    'transfer|Biology|Energy passed on|U=0.01*P*T|U:Energy passed on,kJ;P:Efficiency,%;T:Energy taken in,kJ|',
    'percent|Maths|Percentage of an amount|A=0.01*P*W|A:Part,;P:Percentage,%;W:Whole,|percentage',
    'circ|Maths|Circumference|C=2*\u03c0*r|C:Circumference,cm;r:Radius,cm|',
    'carea|Maths|Area of a circle|A=\u03c0*r^2|A:Area,cm\u00b2;r:Radius,cm|',
    'cylv|Maths|Volume of a cylinder|V=\u03c0*r^2*h|V:Volume,cm\u00b3;r:Radius,cm;h:Height,cm|',
    'conev|Maths|Volume of a cone|V=(1/3)*\u03c0*r^2*h|V:Volume,cm\u00b3;r:Radius,cm;h:Height,cm|',
    'sphv|Maths|Volume of a sphere|V=(4/3)*\u03c0*r^3|V:Volume,cm\u00b3;r:Radius,cm|',
    'trir|Maths|Area of a triangle|A=0.5*b*h|A:Area,cm\u00b2;b:Base,cm;h:Height,cm|',
    'para|Maths|Area of a parallelogram|A=b*h|A:Area,cm\u00b2;b:Base,cm;h:Height,cm|',
    'arc|Maths|Arc length|L=(1/360)*\u03b8*2*\u03c0*r|L:Arc length,cm;\u03b8:Angle,\u00b0;r:Radius,cm|',
    'sector|Maths|Area of a sector|A=(1/360)*\u03b8*\u03c0*r^2|A:Area,cm\u00b2;\u03b8:Angle,\u00b0;r:Radius,cm|',
    'cylc|Maths|Curved surface of a cylinder|A=2*\u03c0*r*h|A:Area,cm\u00b2;r:Radius,cm;h:Height,cm|',
    'conec|Maths|Curved surface of a cone|A=\u03c0*r*l|A:Area,cm\u00b2;r:Radius,cm;l:Slant height,cm|',
    'spha|Maths|Surface area of a sphere|A=4*\u03c0*r^2|A:Area,cm\u00b2;r:Radius,cm|',
    'prism|Maths|Volume of a prism|V=A*L|V:Volume,cm\u00b3;A:Area of the end,cm\u00b2;L:Length,cm|',
    'pyramid|Maths|Volume of a pyramid|V=(1/3)*A*h|V:Volume,cm\u00b3;A:Area of the base,cm\u00b2;h:Height,cm|',
    'simple|Maths|Simple interest|I=0.01*P*r*t|I:Interest,;P:Amount saved,;r:Rate,%;t:Time,years|'
  ].map(function (row) {
    var a = row.split('|'), side = a[3].split('='), k = [], v = [], w = {};
    side[1].split('*').forEach(function (p) { var m = p.split('^'); if (/^(\d|\(|\u03c0)/.test(p)) k.push(p); else v.push([m[0], Number(m[1] || 1)]); });
    a[4].split(';').forEach(function (p) { var i = p.indexOf(':'), r = p.slice(i + 1).split(','); w[p.slice(0, i)] = { label: r[0], unit: r[1] || '', start: r[2] || '' }; });
    var c = k.reduce(function (t, p) { return t * (p === '\u03c0' ? Math.PI : p === '(1/360)' ? 1 / 360 : p === '(1/3)' ? 1 / 3 : p === '(4/3)' ? 4 / 3 : Number(p)); }, 1);
    return { id: a[0], tab: a[1], name: a[2], top: side[0], v: v, k: k, c: c, w: w, say: a[5].split(',').filter(Boolean) };
  });
  function pow(l, n) { return l + (n > 1 ? up(n) : ''); }
  var SHOW = { '0.001': '', '0.01': '', '(1/360)': '', '6.02e23': '6.02' + X + '10' + up(23), '6.67e-11': '6.67' + X + '10' + up(-11), '6.63e-34': '6.63' + X + '10' + up(-34), '0.5': '\u00bd' };
  function tail(r) { return r.k.indexOf('0.001') >= 0 ? D + '1000' : r.k.indexOf('0.01') >= 0 ? D + '100' : r.k.indexOf('(1/360)') >= 0 ? D + '360' : ''; }
  function front(r) { return r.k.map(function (k) { return SHOW[k] !== undefined ? SHOW[k] : k; }).filter(Boolean); }
  function above(v) { return v[1] > 0; } function below(v) { return v[1] < 0; }
  function over(n, t, d) { return (n.join(X) || '1') + t + (d.length ? D + (d.length > 1 || (d[0].indexOf(X) > 0 && d[0][0] !== '(') ? '(' + d.join(X) + ')' : d[0]) : ''); }
  function letter(v) { return pow(v[0], Math.abs(v[1])); }
  function law(r) { return r.top + ' = ' + over(front(r).concat(r.v.filter(above).map(letter)), tail(r), r.v.filter(below).map(letter)); }
  /* val: letter -> number, with exactly one letter missing. */
  function solve(r, val) {
    var L = [r.top].concat(r.v.map(function (v) { return v[0]; })), gone = L.filter(function (l) { return val[l] === undefined; });
    if (gone.length !== 1) throw new Error(gone.length ? 'Fill in every box but one. The empty one is worked out.' : 'Leave one box empty. That is the one to work out.');
    var g = gone[0], known = L.filter(function (l) { return l !== g; }).map(function (l) { return r.w[l].label + ' ' + l + ' = ' + num(val[l]) + (r.w[l].unit ? ' ' + r.w[l].unit : ''); }), out = [r.name, known.join(',  '), law(r)], a;
    var rest = r.v.filter(function (v) { return v[0] !== g; }), hi = rest.filter(above), lo = rest.filter(below), k = r.c * rest.reduce(function (t, v) { return t * Math.pow(val[v[0]], v[1]); }, 1), ZERO = 'That would mean dividing by zero. Check the numbers.'; if (!isFinite(k)) throw new Error(ZERO);
    function put(v) { var n = val[v[0]], e = Math.abs(v[1]); return e > 1 ? (n < 0 || num(n).indexOf(X) > 0 ? '(' + num(n) + ')' : num(n)) + up(e) : num(n); }
    if (g === r.top) { a = k; out.push(g + ' = ' + over(front(r).concat(hi.map(put)), tail(r), lo.map(put))); }
    else {
      var me = r.v.filter(function (v) { return v[0] === g; })[0], e = Math.abs(me[1]), top = [r.top, 1], way = me[1] > 0, root = e === 2 ? '\u221a' : e === 3 ? '\u221b' : ''; if (!(way ? k : val[r.top])) throw new Error(ZERO);
      var say = function (f) { var t = way ? over([f(top)].concat(lo.map(f)), tail(r) ? X + tail(r).slice(3) : '', front(r).concat(hi.map(f))) : over(front(r).concat(hi.map(f)), '', [f(top)].concat(lo.map(f))); return root ? root + '(' + t + ')' : t; };
      a = way ? val[r.top] / k : k / val[r.top]; if (e === 2 && a < 0) throw new Error('There is no real answer. Check the numbers.'); a = e === 1 ? a : e === 2 ? Math.sqrt(a) : Math.cbrt(a);
      out.push('So ' + g + ' = ' + say(letter), g + ' = ' + say(put));
    }
    out.push(g + ' ' + eq(a) + (r.w[g].unit ? ' ' + r.w[g].unit : '')); out.value = a; return out;
  }

  /* ---------- chemistry with formulae ---------- */
  function sub(t) { t = String(t || '').trim().replace(/[\u2080-\u2089]/g, function (d) { return d.charCodeAt(0) - 0x2080; }); var f = S.formula(t); if (!f) throw new Error('Type a formula, such as H2O or CaCO3.'); return { t: t, f: f, m: Object.keys(f).reduce(function (a, e) { return a + K.MASS[e] * f[e]; }, 0) }; }
  function moles(v) {
    var s = sub(v.s), n = v.n, m = v.m; if ((n === undefined) === (m === undefined)) throw new Error('Fill in the mass or the moles, and leave the other empty.');
    var L = ['Moles and mass of ' + low(s.t)].concat(K.massLines(s.t).slice(1)); L[1] = 'Mr ' + L[1];
    L.push('moles = mass' + D + 'Mr'); if (n === undefined) { n = m / s.m; L.push('= ' + num(m) + D + num(s.m) + ' ' + eq(n) + ' mol'); } else { m = n * s.m; L.push('mass = moles' + X + 'Mr', '= ' + num(n) + X + num(s.m) + ' ' + eq(m) + ' g'); }
    return L.concat(['Particles = ' + num(n) + X + '6.02' + X + '10' + up(23) + ' ' + eq(n * AV)]);
  }
  function ram(v) {
    var n = many(v.l); if (n.length < 4 || n.length % 2) throw new Error('Type each isotope as mass then percentage, such as 35 75, 37 25.'); var P = [], i; for (i = 0; i < n.length; i += 2) P.push([n[i], n[i + 1]]);
    var t = P.reduce(function (a, p) { return a + p[1]; }, 0), s = P.reduce(function (a, p) { return a + p[0] * p[1]; }, 0); if (Math.abs(t - 100) > 0.5) throw new Error('The percentages should add up to 100. These add up to ' + num(t) + '.');
    return ['Relative atomic mass', 'RAM = total of (mass' + X + '%)' + D + '100', '= (' + P.map(function (p) { return num(p[0]) + X + num(p[1]); }).join(' + ') + ')' + D + num(t), '= ' + num(s) + D + num(t), eq(s / t)];
  }
  function percentages(v) { var s = sub(v.s); return ['Percentage by mass in ' + low(s.t), 'Mr = ' + num(s.m), '% = (atoms' + X + 'Ar)' + D + 'Mr' + X + '100'].concat(Object.keys(s.f).map(function (e) { return e + ':  (' + s.f[e] + X + num(K.MASS[e]) + ')' + D + num(s.m) + X + '100 ' + eq(Number((s.f[e] * K.MASS[e] / s.m * 100).toFixed(2))) + '%'; })); }
  function empirical(v) {
    var P = [], m, re = /([A-Z][a-z]?)[\s:=]*(\d*\.?\d+)/g; while ((m = re.exec(String(v.l)))) { if (!K.MASS[m[1]]) throw new Error(m[1] + ' is not an element.'); P.push([m[1], Number(m[2])]); } if (P.length < 2) throw new Error('Type each element with its mass or percentage, such as C 40, H 6.7, O 53.3.');
    var n = P.map(function (p) { return p[1] / K.MASS[p[0]]; }), s = Math.min.apply(null, n), r = n.map(function (a) { return a / s; }), k = 1; if (!(s > 0)) throw new Error('Each amount must be more than zero.'); while (k < 7 && r.some(function (a) { return Math.abs(a * k - Math.round(a * k)) > 0.08 * Math.sqrt(k); })) k++; if (k === 7) throw new Error('These do not make a simple ratio. Check the numbers.');
    var f = P.map(function (p, i) { var c = Math.round(r[i] * k); return p[0] + (c > 1 ? c : ''); }).join('');
    return ['Empirical formula', 'Divide each by its Ar:'].concat(P.map(function (p, i) { return p[0] + ':  ' + num(p[1]) + D + num(K.MASS[p[0]]) + ' ' + eq(n[i]); }), ['Divide by the smallest, ' + num(s) + ':', P.map(function (p, i) { return p[0] + ' ' + Number(r[i].toFixed(2)); }).join('  :  ')], k > 1 ? ['Multiply by ' + k + ' for whole numbers'] : [], ['Empirical formula: ' + low(f)]);
  }
  function reaction(t) { if (!S.isReaction(t)) throw new Error('Type a reaction, such as Mg + O2 -> MgO.'); var s = S.sides(t), b = S.balance(t); return { l: s[0], r: s[1], all: s[0].concat(s[1]), k: b.k, text: s.map(function (q, i) { return q.map(function (c, j) { var n = b.k[i ? s[0].length + j : j]; return (n > 1 ? n : '') + low(c); }).join(' + '); }).join(' \u2192 ') }; }
  function pickOf(R, t, among) { t = String(t || '').trim(); var i = R.all.indexOf(t); if (i < 0) i = R.all.map(function (c) { return c.toLowerCase(); }).indexOf(t.toLowerCase()); if (i < 0 || (among && among(i))) throw new Error((t || 'That') + ' is not in the right place in the reaction.'); return i; }
  function reacting(v) {
    var R = reaction(v.r), a = pickOf(R, v.a), b = pickOf(R, v.b), A = sub(R.all[a]), B = sub(R.all[b]), n = v.m / A.m, q = n * R.k[b] / R.k[a];
    return ['Reacting masses', R.text, 'Mr of ' + low(A.t) + ' = ' + num(A.m) + ',  Mr of ' + low(B.t) + ' = ' + num(B.m), 'Moles of ' + low(A.t) + ' = ' + num(v.m) + D + num(A.m) + ' ' + eq(n), 'Ratio ' + low(A.t) + ' : ' + low(B.t) + ' = ' + R.k[a] + ' : ' + R.k[b], R.k[b] === R.k[a] ? 'So moles of ' + low(B.t) + ' = ' + num(q) : 'Moles of ' + low(B.t) + ' = ' + num(n) + X + R.k[b] + D + R.k[a] + ' ' + eq(q), 'Mass of ' + low(B.t) + ' = ' + num(q) + X + num(B.m) + ' ' + eq(q * B.m) + ' g'];
  }
  function limiting(v) {
    var R = reaction(v.r), M = many(v.m); if (R.l.length < 2) throw new Error('This needs at least two reactants.'); if (M.length !== R.l.length || M.some(function (m) { return m <= 0; })) throw new Error('Type a mass for each reactant, in order: ' + R.l.map(low).join(', ') + '.');
    var n = R.l.map(function (c, i) { return M[i] / sub(c).m; }), s = n.map(function (a, i) { return a / R.k[i]; }), i = s.indexOf(Math.min.apply(null, s)); if (s.every(function (q) { return Math.abs(q - s[0]) < 1e-3 * s[0]; })) i = -1;
    return ['Limiting reactant', R.text].concat(R.l.map(function (c, j) { return low(c) + ':  ' + num(M[j]) + D + num(sub(c).m) + ' ' + eq(n[j]) + ' mol' + (R.k[j] > 1 ? ',  ' + D.trim() + ' ' + R.k[j] + ' ' + eq(s[j]) : ''); }), i < 0 ? ['Equal, so both are used up exactly'] : ['Smallest: ' + low(R.l[i]) + ' runs out first, so it is the limiting reactant', 'The rest is in excess'], R.r.map(function (c, j) { var q = Math.min.apply(null, s) * R.k[R.l.length + j]; return 'Makes ' + num(q) + X + num(sub(c).m) + ' ' + eq(q * sub(c).m) + ' g of ' + low(c); }));
  }
  function atomEc(v) { var R = reaction(v.r), w = pickOf(R, v.w, function (i) { return i < R.l.length; }), tot = 0, parts = R.r.map(function (c, j) { var k = R.k[R.l.length + j], m = sub(c).m; tot += k * m; return (k > 1 ? k + X : '') + num(m); }), k = R.k[w], m = sub(R.all[w]).m * k; return ['Atom economy', R.text, 'Useful product: ' + low(R.all[w]) + ' = ' + (k > 1 ? k + X + num(m / k) + ' = ' : '') + num(m), 'All products: ' + parts.join(' + ') + ' = ' + num(tot), 'Atom economy = ' + num(m) + D + num(tot) + X + '100 ' + eq(Number((m / tot * 100).toFixed(2))) + '%']; }
  function titration(v) { var k = String(v.k || '1:1').match(/^\s*(\d+)\s*[:\/]\s*(\d+)\s*$/); if (!k || !+k[1] || !+k[2]) throw new Error('Type the ratio of acid to alkali, such as 1:2.'); var a = +k[1], b = +k[2], n = v.c * v.v / 1000, q = n * b / a; return ['Titration', 'Moles of acid = ' + num(v.c) + X + num(v.v) + D + '1000 ' + eq(n), 'Ratio acid : alkali = ' + a + ' : ' + b, 'Moles of alkali = ' + num(q), 'Concentration = moles' + X + '1000' + D + 'volume', '= ' + num(q) + X + '1000' + D + num(v.w) + ' ' + eq(q * 1000 / v.w) + ' mol/dm\u00b3']; }
  function dilution(v) { var L = ['a', 'b', 'c', 'd'], g = L.filter(function (l) { return v[l] === undefined; }); if (g.length !== 1) throw new Error('Leave one box empty. That is the one to work out.'); var n = { a: ['C\u2081', 'b', 'c', 'd'], b: ['V\u2081', 'a', 'c', 'd'], c: ['C\u2082', 'd', 'a', 'b'], d: ['V\u2082', 'c', 'a', 'b'] }, q = n[g[0]], r = v[q[2]] * v[q[3]] / v[q[1]]; return ['Dilution', 'C\u2081' + X + 'V\u2081 = C\u2082' + X + 'V\u2082', q[0] + ' = ' + n[q[2]][0] + X + n[q[3]][0] + D + n[q[1]][0], '= ' + num(v[q[2]]) + X + num(v[q[3]]) + D + num(v[q[1]]), q[0] + ' ' + eq(r) + (/a|c/.test(g[0]) ? ' mol/dm\u00b3' : ' cm\u00b3')]; }

  /* ---------- motion with steady acceleration: give any three ---------- */
  function motion(v) {
    var U = { s: 'm', u: 'm/s', v: 'm/s', a: 'm/s\u00b2', t: 's' }, L = 's u v a t'.split(' '), k = L.filter(function (l) { return v[l] !== undefined; }), o = Object.assign({}, v), out = ['Motion: ' + k.map(function (l) { return l + ' = ' + num(v[l]) + ' ' + U[l]; }).join(',  ')], i; if (k.length !== 3) throw new Error('Fill in exactly three boxes. The other two are worked out.');
    function has(q) { return q.split('').every(function (l) { return o[l] !== undefined; }); } function P(n) { return n < 0 ? '(' + num(n) + ')' : num(n); }
    var W = [['v', 'uat', 'v = u + a' + X + 't', function () { return [o.u + o.a * o.t, P(o.u) + ' + ' + P(o.a) + X + P(o.t)]; }], ['u', 'vat', 'u = v \u2212 a' + X + 't', function () { return [o.v - o.a * o.t, P(o.v) + ' \u2212 ' + P(o.a) + X + P(o.t)]; }], ['a', 'uvt', 'a = (v \u2212 u)' + D + 't', function () { return [(o.v - o.u) / o.t, '(' + P(o.v) + ' \u2212 ' + P(o.u) + ')' + D + P(o.t)]; }], ['s', 'uvt', 's = \u00bd(u + v)' + X + 't', function () { return [(o.u + o.v) / 2 * o.t, '\u00bd(' + P(o.u) + ' + ' + P(o.v) + ')' + X + P(o.t)]; }], ['t', 'suv', 't = 2s' + D + '(u + v)', function () { return [2 * o.s / (o.u + o.v), '2' + X + P(o.s) + D + '(' + P(o.u) + ' + ' + P(o.v) + ')']; }], ['v', 'sut', 'v = 2s' + D + 't \u2212 u', function () { return [2 * o.s / o.t - o.u, '2' + X + P(o.s) + D + P(o.t) + ' \u2212 ' + P(o.u)]; }], ['u', 'svt', 'u = 2s' + D + 't \u2212 v', function () { return [2 * o.s / o.t - o.v, '2' + X + P(o.s) + D + P(o.t) + ' \u2212 ' + P(o.v)]; }],
      ['v', 'sua', 'v\u00b2 = u\u00b2 + 2as', function () { var q = o.u * o.u + 2 * o.a * o.s; if (q < 0) throw new Error('It stops before it goes that far. Check the numbers.'); return [Math.sqrt(q), '\u221a(' + P(o.u) + '\u00b2 + 2' + X + P(o.a) + X + P(o.s) + ')']; }], ['u', 'sva', 'u\u00b2 = v\u00b2 \u2212 2as', function () { var q = o.v * o.v - 2 * o.a * o.s; if (q < 0) throw new Error('That is not possible. Check the numbers.'); return [Math.sqrt(q), '\u221a(' + P(o.v) + '\u00b2 \u2212 2' + X + P(o.a) + X + P(o.s) + ')']; }], ['u', 'sat', 'u = s' + D + 't \u2212 \u00bdat', function () { return [o.s / o.t - o.a * o.t / 2, P(o.s) + D + P(o.t) + ' \u2212 \u00bd' + X + P(o.a) + X + P(o.t)]; }], ['t', 'uva', 't = (v \u2212 u)' + D + 'a', function () { return [(o.v - o.u) / o.a, '(' + P(o.v) + ' \u2212 ' + P(o.u) + ')' + D + P(o.a)]; }]];
    for (i = 0; i < 3 && L.some(function (l) { return o[l] === undefined; }); i++) W.some(function (w) { if (o[w[0]] !== undefined || !has(w[1])) return false; var r = w[3](); if (!isFinite(r[0])) return false; o[w[0]] = r[0]; out.push(w[2], w[0] + ' = ' + r[1] + ' ' + eq(r[0]) + ' ' + U[w[0]]); return true; });
    if (L.some(function (l) { return o[l] === undefined; })) throw new Error('These numbers do not give one answer. Check them.'); if (o.t < 0) throw new Error('The time comes out negative. Check the signs.'); out.value = o; return out;
  }

  /* ---------- maths ---------- */
  function stats(v) {
    var n = many(v.l); if (n.length < 2 || n.length > 60) throw new Error('Type two or more numbers, such as 3, 5, 7, 7, 9.'); var o = n.slice().sort(function (a, b) { return a - b; }), t = n.reduce(function (a, b) { return a + b; }, 0), m = t / n.length, h = o.length, c = {}, q = Math.floor(h / 2), sd = Math.sqrt(n.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / h); function mid(a) { var k = a.length / 2; return a.length % 2 ? a[Math.floor(k)] : (a[k - 1] + a[k]) / 2; }
    n.forEach(function (a) { c[a] = (c[a] || 0) + 1; }); var top = Math.max.apply(null, Object.keys(c).map(function (k) { return c[k]; })), mode = Object.keys(c).filter(function (k) { return c[k] === top; }).map(Number).sort(function (a, b) { return a - b; });
    return ['In order: ' + o.map(num).join(', ')].concat([n.length > 14 ? 'Mean = ' + num(t) + D + h + ' ' + eq(m) : 'Mean = (' + n.map(num).join(' + ') + ')' + D + h, n.length > 14 ? '' : '= ' + num(t) + D + h + ' ' + eq(m), 'Median (the middle) = ' + num(mid(o)), 'Mode (most often) ' + (top === 1 ? '= none' : '= ' + mode.map(num).join(', ')), 'Range = ' + num(o[h - 1]) + ' \u2212 ' + num(o[0]) + ' = ' + num(o[h - 1] - o[0])], h > 3 ? ['Quartiles: ' + num(mid(o.slice(0, q))) + ' and ' + num(mid(o.slice(h - q))) + ',  IQR = ' + num(mid(o.slice(h - q)) - mid(o.slice(0, q)))] : [], ['Standard deviation ' + eq(sd)]).filter(Boolean);
  }
  function factors(n) { var o = [], p = 2; while (n > 1) { if (n % p) { p++; if (p * p > n) p = n; } else { o.push(p); n /= p; } } return o; }
  function hcf(v) { var n = many(v.l); if (n.length < 2 || n.length > 5 || n.some(function (a) { return a < 2 || a % 1 || a > 1e6; })) throw new Error('Type two to five whole numbers, such as 24, 36.'); function g(a, b) { return b ? g(b, a % b) : a; } var h = n.reduce(g), l = n.reduce(function (a, b) { return a * b / g(a, b); }); return ['HCF and LCM of ' + n.join(' and ')].concat(n.map(function (a) { return a + ' = ' + factors(a).join(X); }), ['HCF: multiply the prime factors they share = ' + h, 'LCM: every prime factor, the most times it appears = ' + l]); }
  function nth(v) {
    var n = many(v.l); if (n.length < 3) throw new Error('Type at least three terms, such as 5, 8, 11, 14.'); var d = n.slice(1).map(function (a, i) { return a - n[i]; }), e = d.slice(1).map(function (a, i) { return a - d[i]; }), same = function (a) { return a.every(function (b) { return Math.abs(b - a[0]) < 1e-9; }); }; function t(a, l) { return a === 0 ? '' : (a < 0 ? ' \u2212 ' : ' + ') + (Math.abs(a) === 1 && l ? '' : num(Math.abs(a))) + l; } function lead(a, l) { return (a === 1 ? '' : a === -1 ? '\u2212' : num(a)) + l; }
    if (same(d) && d[0]) { var f = function (k) { return d[0] * k + n[0] - d[0]; }; return ['Sequence: ' + n.map(num).join(', '), 'It goes up by ' + num(d[0]) + ' each time, so it starts with ' + lead(d[0], 'n'), 'When n = 1, ' + num(d[0]) + 'n is ' + num(d[0]) + ', and the term is ' + num(n[0]), 'nth term = ' + lead(d[0], 'n') + t(n[0] - d[0], ''), 'Next: ' + num(f(n.length + 1)) + ', ' + num(f(n.length + 2)), '100th term = ' + num(f(100))]; }
    if (n.length > 3 && same(e) && e[0]) { var a = e[0] / 2, b = d[0] - 3 * a, c = n[0] - a - b, q = function (k) { return a * k * k + b * k + c; }; return ['Sequence: ' + n.map(num).join(', '), 'First differences: ' + d.map(num).join(', '), 'Second difference: ' + num(e[0]) + ', so it starts with ' + lead(a, 'n\u00b2'), 'nth term = ' + lead(a, 'n\u00b2') + t(b, 'n') + t(c, ''), 'Next: ' + num(q(n.length + 1)) + ', ' + num(q(n.length + 2))]; }
    var r = n[1] / n[0]; if (n[0] && n.every(function (a, i) { return !i || Math.abs(a / n[i - 1] - r) < 1e-9; })) return ['Sequence: ' + n.map(num).join(', '), 'It is multiplied by ' + num(r) + ' each time', 'nth term = ' + num(n[0]) + X + num(r) + '\u207f\u207b\u00b9', 'Next: ' + num(n[n.length - 1] * r) + ', ' + num(n[n.length - 1] * r * r)]; throw new Error('I cannot see a rule for these. Add more terms, or check them.');
  }
  function compound(v) { var m = 1 + v.r / 100, a = v.p * Math.pow(m, v.t); return ['Compound interest', 'Multiplier = 1 ' + (v.r < 0 ? '\u2212 ' : '+ ') + num(Math.abs(v.r)) + D + '100 = ' + num(m), 'Amount = start' + X + 'multiplier to the power of years', '= ' + num(v.p) + X + num(m) + (v.t % 1 ? '^' + num(v.t) : up(v.t)), eq(Number(a.toFixed(2))), 'Interest = ' + num(Number(a.toFixed(2))) + ' \u2212 ' + num(v.p) + ' = ' + num(Number((a - v.p).toFixed(2)))]; }
  function change(v) { if (!v.a) throw new Error('The starting amount cannot be zero.'); return ['Percentage change', '= change' + D + 'starting amount' + X + '100', '= (' + num(v.b) + ' \u2212 ' + num(v.a) + ')' + D + num(v.a) + X + '100', eq((v.b - v.a) / v.a * 100) + '%' + (v.b > v.a ? ', an increase' : v.b < v.a ? ', a decrease' : '')]; }
  function deg(r) { return r * 180 / Math.PI; }
  function cosine(v) { var q = v.b * v.b + v.c * v.c - 2 * v.b * v.c * Math.cos(v.A * Math.PI / 180), a = Math.sqrt(q); if (!(v.A > 0 && v.A < 180) || v.b <= 0 || v.c <= 0) throw new Error('The sides must be more than zero and the angle between 0 and 180.'); return ['Cosine rule', 'a\u00b2 = b\u00b2 + c\u00b2 \u2212 2bc cos A', '= ' + num(v.b) + '\u00b2 + ' + num(v.c) + '\u00b2 \u2212 2' + X + num(v.b) + X + num(v.c) + X + 'cos ' + num(v.A) + '\u00b0', eq(q), 'a ' + eq(a), 'Area = \u00bdbc sin A ' + eq(0.5 * v.b * v.c * Math.sin(v.A * Math.PI / 180))]; }
  function sine(v) { var s = v.b * Math.sin(v.A * Math.PI / 180) / v.a; if (!(v.A > 0 && v.A < 180) || v.a <= 0 || v.b <= 0) throw new Error('The sides must be more than zero and the angle between 0 and 180.'); if (s > 1) throw new Error('No triangle has those sides and that angle.'); var B = deg(Math.asin(s)), o = 180 - B; return ['Sine rule', 'a' + D + 'sin A = b' + D + 'sin B', 'sin B = b' + X + 'sin A' + D + 'a', '= ' + num(v.b) + X + 'sin ' + num(v.A) + '\u00b0' + D + num(v.a) + ' ' + eq(s), 'B ' + eq(Number(B.toFixed(2))) + '\u00b0' + (o + v.A < 180 && B < 89.99 ? ' or ' + num(Number(o.toFixed(2))) + '\u00b0' : '')]; }
  function pythag(v) { if (v.c !== undefined && (v.a === undefined) !== (v.b === undefined)) { var k = v.a === undefined ? v.b : v.a, q = v.c * v.c - k * k; if (q <= 0) throw new Error('The longest side must be longer than the others.'); return ['Pythagoras', 'side\u00b2 = ' + num(v.c) + '\u00b2 \u2212 ' + num(k) + '\u00b2 = ' + num(q), 'side = \u221a' + num(q) + ' ' + eq(Math.sqrt(q))]; } if (v.c === undefined && v.a && v.b) { q = v.a * v.a + v.b * v.b; return ['Pythagoras', 'c\u00b2 = ' + num(v.a) + '\u00b2 + ' + num(v.b) + '\u00b2 = ' + num(q), 'c = \u221a' + num(q) + ' ' + eq(Math.sqrt(q))]; } throw new Error('Fill in two sides and leave one empty.'); }
  function quadrat(v) { var n = many(v.l); if (!n.length || !v.q || !v.f) throw new Error('Type the counts, the size of one quadrat and the size of the field.'); var t = n.reduce(function (a, b) { return a + b; }, 0), m = t / n.length; return ['Estimating a population', 'Mean in one quadrat = ' + num(t) + D + n.length + ' ' + eq(m), 'Population = mean' + X + 'field area' + D + 'quadrat area', '= ' + num(m) + X + num(v.f) + D + num(v.q) + ' ' + eq(m * v.f / v.q)]; }

  /* fields: [key, label, start, 'text' when it is not one number, 'maybe' when it may be empty] */
  var MORE = [
    ['moles', 'Chemistry', 'Moles and mass', [['s', 'Formula', 'H2O', 'text'], ['m', 'Mass, g', '36', '', 'maybe'], ['n', 'Moles', '', '', 'maybe']], moles, ['mole calculation']],
    ['ram', 'Chemistry', 'Relative atomic mass from isotopes', [['l', 'Mass then %, for each isotope', '35 75, 37 25', 'text']], ram, ['ram', 'relative atomic mass']],
    ['mr', 'Chemistry', 'Relative formula mass', [['s', 'Formula', 'Ca(OH)2', 'text']], function (v) { return K.massLines(sub(v.s).t); }, ['mr', 'rfm', 'relative formula mass']],
    ['comp', 'Chemistry', 'Percentage by mass', [['s', 'Formula', 'NH4NO3', 'text']], percentages, ['percentage composition', 'percentage by mass']],
    ['empirical', 'Chemistry', 'Empirical formula', [['l', 'Elements with mass or %', 'C 40, H 6.7, O 53.3', 'text']], empirical, ['empirical formula']],
    ['reacting', 'Chemistry', 'Reacting masses', [['r', 'Reaction', 'Mg + O2 -> MgO', 'text'], ['a', 'You have', 'Mg', 'text'], ['m', 'Mass, g', '12'], ['b', 'Find the mass of', 'MgO', 'text']], reacting, []],
    ['limiting', 'Chemistry', 'Limiting reactant', [['r', 'Reaction', 'H2 + O2 -> H2O', 'text'], ['m', 'Mass of each reactant, g', '4, 16', 'text']], limiting, []],
    ['atomec', 'Chemistry', 'Atom economy', [['r', 'Reaction', 'CaCO3 -> CaO + CO2', 'text'], ['w', 'Useful product', 'CaO', 'text']], atomEc, []],
    ['titre', 'Chemistry', 'Titration', [['c', 'Acid concentration, mol/dm\u00b3', '0.1'], ['v', 'Acid volume, cm\u00b3', '25'], ['k', 'Ratio acid : alkali', '1:1', 'text'], ['w', 'Alkali volume, cm\u00b3', '20']], titration, []],
    ['dilute', 'Chemistry', 'Dilution', [['a', 'First concentration', '2', '', 'maybe'], ['b', 'First volume', '50', '', 'maybe'], ['c', 'New concentration', '', '', 'maybe'], ['d', 'New volume', '250', '', 'maybe']], dilution, []],
    ['suvat', 'Physics', 'Motion: s, u, v, a, t', [['s', 'Distance s, m', '', '', 'maybe'], ['u', 'Starting speed u, m/s', '0', '', 'maybe'], ['v', 'Final speed v, m/s', '', '', 'maybe'], ['a', 'Acceleration a, m/s\u00b2', '3', '', 'maybe'], ['t', 'Time t, s', '5', '', 'maybe']], motion, ['suvat']],
    ['quadrat', 'Biology', 'Quadrats', [['l', 'Counts', '4, 6, 3, 7, 5', 'text'], ['q', 'One quadrat, m\u00b2', '1'], ['f', 'Whole field, m\u00b2', '500']], quadrat, []],
    ['change', 'Biology', 'Percentage change', [['a', 'Start', '5'], ['b', 'End', '6.2']], change, []],
    ['stats', 'Maths', 'Mean, median, mode, range', [['l', 'Numbers', '3, 5, 7, 7, 9', 'text']], stats, ['mean', 'median', 'mode', 'average', 'averages', 'statistics', 'standard deviation']],
    ['hcf', 'Maths', 'HCF and LCM', [['l', 'Whole numbers', '24, 36', 'text']], hcf, ['hcf', 'lcm', 'prime factors']],
    ['nth', 'Maths', 'nth term', [['l', 'Sequence', '5, 8, 11, 14', 'text']], nth, ['nth term', 'sequence', 'nth term of']],
    ['pyth', 'Maths', 'Pythagoras', [['a', 'Short side a', '3', '', 'maybe'], ['b', 'Short side b', '4', '', 'maybe'], ['c', 'Longest side c', '', '', 'maybe']], pythag, []],
    ['sine', 'Maths', 'Sine rule', [['a', 'Side a', '10'], ['A', 'Angle A, \u00b0', '40'], ['b', 'Side b', '7']], sine, []],
    ['cosine', 'Maths', 'Cosine rule', [['b', 'Side b', '5'], ['c', 'Side c', '7'], ['A', 'Angle A, \u00b0', '60']], cosine, []],
    ['compound', 'Maths', 'Compound interest', [['p', 'Starting amount', '1000'], ['r', 'Rate, % a year', '5'], ['t', 'Years', '3']], compound, []]
  ];
  var LIST = MORE.map(function (m) { return { id: m[0], tab: m[1], name: m[2], fields: m[3], say: m[5], work: m[4] }; }).concat(RULES.map(function (r) {
    var L = [r.top].concat(r.v.map(function (v) { return v[0]; }));
    return { id: r.id, tab: r.tab, name: r.name, law: law(r), blank: true, rule: r, say: r.say, fields: L.map(function (l) { return [l, r.w[l].label + ' ' + l + (r.w[l].unit ? ', ' + r.w[l].unit : ''), r.w[l].start, '', 'maybe']; }), work: function (v) { return solve(r, v); } };
  }));
  /* What was typed in the boxes, checked, then worked out. */
  LIST.forEach(function (c) { c.run = function (raw) { var v = {}; c.fields.forEach(function (f) { var t = String(raw[f[0]] == null ? '' : raw[f[0]]).trim(); if (!t) { if (f[4]) return; throw new Error('Fill in ' + f[1] + '.'); } if (t.length > 200) throw new Error('That is too long.'); v[f[0]] = f[3] ? t : read(t, f[1]); }); return c.work(v).filter(Boolean); }; });
  function by(id) { return LIST.filter(function (c) { return c.id === id; })[0]; }

  function plain(t) { return t.toLowerCase().replace(/['\u2019]/g, ''); }
  function command(text) {
    var t = String(text).trim().replace(/\s+/g, ' '), s = plain(t), m;
    if ((m = t.match(/^(?:how many )?(?:moles|mol)\s*(?:are\s*)?(?:in|of)?\s*(\d*\.?\d+)\s*g(?:rams)?\s*(?:of\s*)?([A-Z][\w()]*)\s*\??$/i))) return by('moles').run({ s: m[2], m: m[1] });
    if ((m = t.match(/^mass\s*(?:of\s*)?(\d*\.?\d+)\s*(?:mol|moles)\s*(?:of\s*)?([A-Z][\w()]*)$/i))) return by('moles').run({ s: m[2], n: m[1] });
    if ((m = t.match(/^(-?\d*\.?\d+)\s*%\s*of\s*(\d*\.?\d+)$/i))) return by('percent').run({ P: m[1], W: m[2] });
    var hit = null; LIST.forEach(function (c) { [plain(c.name)].concat(c.say).forEach(function (n) { if (n && (s === n || s.indexOf(n + ' ') === 0) && (!hit || n.length > hit[1])) hit = [c, n.length]; }); }); if (!hit) return null;
    var c = hit[0], rest = t.slice(hit[1] + (/['\u2019]/.test(t.slice(0, hit[1] + 1)) ? 1 : 0)).trim().replace(/^(of|for|:)\s*/i, ''), v = {}; if (!rest) { c.fields.forEach(function (f) { v[f[0]] = f[2]; }); if (c.blank) throw new Error('Type the numbers too, such as ' + plain(c.name) + ' ' + c.fields.slice(1).map(function (f) { return f[0] + '=2'; }).join(' ') + '. Or open Diagrams, then Calculators.'); return c.run(v); }
    if (c.fields.length === 1) { v[c.fields[0][0]] = rest; return c.run(v); }
    c.fields.forEach(function (f) { var q = rest.match(new RegExp('(?:^|[\\s,;])' + f[0].replace(/[^A-Za-z]/g, '\\$&') + '\\s*=\\s*([^\\s,;]+)')); if (q) v[f[0]] = q[1]; }); if (!Object.keys(v).length) throw new Error('Type it like this: ' + plain(c.name) + ' ' + c.fields.slice(-2).map(function (f) { return f[0] + '=2'; }).join(' ') + '.'); return c.run(v);
  }

  /* ---------- a formula triangle: cover the one you want ---------- */
  var TRI = RULES.filter(function (r) { return r.v.length === 2 && !r.k.length && r.v.every(function (v) { return v[1] === 1; }); });
  function tri(t) { var s = plain(String(t).trim()), r = TRI.filter(function (r) { return plain(r.name) === s || r.say.indexOf(s) >= 0 || law(r).toLowerCase().replace(/\s/g, '') === s.replace(/\s/g, '').replace(/\*/g, '\u00d7'); })[0]; if (!r) throw new Error('Choose one of these: ' + TRI.map(function (r) { return r.name; }).join(', ')); return r; }
  S.add([K.item('Physics', 'triangle', 'Formula triangle', 760, 440, { o: 'Ohm\u2019s law', hint: 'Such as density or wave speed', check: function (t) { return tri(t).name; }, title: function (f) { return f.o; }, more: function (f) { var r = tri(f.o), a = r.v[0][0], b = r.v[1][0]; return [law(r), a + ' = ' + r.top + D + b, b + ' = ' + r.top + D + a].concat([r.top, a, b].map(function (l) { return l + ': ' + r.w[l].label.toLowerCase() + (r.w[l].unit ? ', in ' + r.w[l].unit : ''); })); } })], {
    triangle: function (x, f, h) { var r = tri(f.o), a = r.v[0][0], b = r.v[1][0], c = [[r.top, '#ffe3a8', 'M 220 30 L 317 200 L 123 200 Z', 220, 144], [a, '#cfe3f7', 'M 123 200 L 220 200 L 220 380 L 20 380 Z', 144, 296], [b, '#c9f0c4', 'M 220 200 L 317 200 L 420 380 L 220 380 Z', 296, 296]]; c.forEach(function (p) { K.trace(x, p[2], p[1], K.DARK, 6); h.label(x, p[0], p[3], p[4], 62, K.DARK); }); h.label(x, law(r), 590, 110, 32, K.DARK); h.label(x, a + ' = ' + r.top + D + b, 590, 190, 32, K.DARK); h.label(x, b + ' = ' + r.top + D + a, 590, 270, 32, K.DARK); h.label(x, r.name, 220, 416, 24, K.SOFT); }
  });
  return { LIST: LIST, command: command, num: num, eq: eq, by: by };
})();
if (typeof module !== 'undefined') module.exports = IBoardFormulas;
