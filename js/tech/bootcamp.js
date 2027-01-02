/* =========================================================
   Paisley Tech Studio: the bootcamp on the public page (/tech)
   ---------------------------------------------------------
   Admin > Paisley Tech Studio > Bootcamp writes siteStatus/techBootcamp:
     { on, name, about, start, end, dates: [{ day, what }], usd, kes, button, updatedAt, updatedBy }
   (days are 'YYYY-MM-DD'). tech.html itself speaks about Tech Studio in general; this file fills the
   bootcamp in, and leaves the page general when it is off, missing, or the end day has passed (Nairobi time).
   Elements are marked data-bc="name" (text), data-bc-on (only with a bootcamp), data-bc-off (only without).

   TechBootcamp.stateOf(doc) -> 'off' | 'finished' | 'on'     range(doc), price(doc): the words used
   The admin's Preview opens /tech?preview=1 with the unsaved copy from localStorage.
========================================================= */
(function (g) {
  'use strict';
  var URL_ = 'https://firestore.googleapis.com/v1/projects/paisley-89c77/databases/(default)/documents/siteStatus/techBootcamp';
  var KEEP = 'pz-tech-bootcamp', PREVIEW = 'pz-tech-bootcamp-preview';
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function parts(day) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day || ''); return m && MONTHS[+m[2] - 1] ? { y: +m[1], m: MONTHS[+m[2] - 1], d: +m[3] } : null; }
  function dayText(day, full) { var p = parts(day); return p ? p.d + ' ' + (full ? p.m + ' ' + p.y : p.m.slice(0, 3)) : ''; }
  function range(b) {
    var s = parts(b.start), e = parts(b.end); if (!s || !e) return '';
    return s.d + ' ' + s.m.slice(0, 3) + (s.y !== e.y ? ' ' + s.y : '') + ' to ' + e.d + ' ' + e.m.slice(0, 3) + ' ' + e.y;
  }
  function price(b) {
    var k = b.kes ? 'KES ' + Number(b.kes).toLocaleString('en-US') : '', u = b.usd ? 'USD ' + Number(b.usd).toLocaleString('en-US') : '';
    return { main: k || u, also: k && u ? 'about ' + u : '' };
  }
  function stateOf(b, now) {
    if (!b || b.on !== true || !b.name || !parts(b.start) || !parts(b.end)) return 'off';
    return (now || Date.now()) > Date.parse(b.end + 'T23:59:59+03:00') ? 'finished' : 'on';
  }
  g.TechBootcamp = { stateOf: stateOf, range: range, price: price, dayText: dayText, PREVIEW: PREVIEW };

  if (!document.querySelector('[data-bc]')) return;      // the admin only needs the words above

  function val(f) {
    if (!f) return null;
    if ('integerValue' in f || 'doubleValue' in f) return Number(f.integerValue || f.doubleValue);
    if ('arrayValue' in f) return (f.arrayValue.values || []).map(val);
    if ('mapValue' in f) { var o = {}, m = f.mapValue.fields || {}; Object.keys(m).forEach(function (k) { o[k] = val(m[k]); }); return o; }
    return 'booleanValue' in f ? f.booleanValue : 'stringValue' in f ? f.stringValue : null;
  }
  var all = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var ld = document.querySelector('script[type="application/ld+json"]'), first = {
    title: document.title, metas: all('meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"]').map(function (m) { return [m, m.content]; }),
    text: all('[data-bc]').map(function (e) { return [e, e.textContent]; }), ld: ld && ld.textContent
  };

  function paint(b) {
    var on = stateOf(b) === 'on', box = document.getElementById('bcDates');
    if (box) { box.textContent = ''; box.hidden = true; }
    document.title = first.title; first.metas.forEach(function (m) { m[0].content = m[1]; });
    first.text.forEach(function (t) { t[0].textContent = t[1]; }); if (ld) ld.textContent = first.ld;
    var p = on ? price(b) : {};
    all('[data-bc-on]').forEach(function (e) { e.hidden = !on || (e.getAttribute('data-bc-on') === 'price' && !p.main); });
    all('[data-bc-off]').forEach(function (e) { e.hidden = on; });
    if (!on) return;
    var when = range(b), cost = p.main + (p.also ? ' (' + p.also + ')' : '');
    var days = (b.dates || []).filter(function (d) { return d && parts(d.day) && d.what; }).sort(function (x, y) { return x.day < y.day ? -1 : 1; });
    var answer = b.name + ' runs from ' + dayText(b.start, true) + ' to ' + dayText(b.end, true) + '.' + days.map(function (d) { return ' ' + dayText(d.day) + ': ' + d.what.replace(/\.$/, '') + '.'; }).join('');
    var words = {
      tag: b.name + ' · ' + when, nav: 'Bootcamp', see: 'See the bootcamp', name: b.name, main: p.main || '', also: p.also || '', button: b.button || 'Reserve a place',
      whenQ: 'When does ' + b.name + ' start and end?', whenA: answer
    };
    if (b.about) words.about = b.about;
    if (p.main) words.costA = b.name + ' costs ' + cost + '. Places are limited.';
    all('[data-bc]').forEach(function (e) { var w = words[e.getAttribute('data-bc')]; if (w !== undefined) e.textContent = w; });
    if (box) { days.forEach(function (d) { var s = document.createElement('span'), t = document.createElement('b'); t.textContent = dayText(d.day); s.appendChild(t); s.appendChild(document.createTextNode(' · ' + d.what)); box.appendChild(s); }); box.hidden = !days.length; }

    /* The words Google reads. */
    var year = parts(b.end).y, title = b.name + (b.name.indexOf(year) > -1 ? '' : ' ' + year) + ' | AI & Tech for Kids in Kenya | Paisley Tech Studio';
    var desc = b.name + ', ' + when + ', online for ages 9–17.' + (p.main ? ' ' + p.main + '.' : '') + ' Build websites, games and designs with AI and a real coach. No coding needed.';
    document.title = title;
    first.metas.forEach(function (m) { m[0].content = /title/.test(m[0].getAttribute('property') || m[0].name) ? title : desc; });
    try {
      var j = JSON.parse(first.ld), by = function (id) { return j['@graph'].filter(function (x) { return String(x['@id']).slice(-id.length) === id; })[0]; };
      var page = by('#webpage'), course = by('#course'), faq = by('#faq'), url = page.url;
      page.name = title; page.description = desc;
      course.name = b.name + ' (' + when + ')'; if (b.about) course.description = b.about;
      course.hasCourseInstance = { '@type': 'CourseInstance', courseMode: 'online', startDate: b.start, endDate: b.end, inLanguage: 'en' };
      var offers = [['KES', b.kes], ['USD', b.usd]].filter(function (x) { return x[1]; }).map(function (x) { return { '@type': 'Offer', priceCurrency: x[0], price: String(x[1]), category: 'Paid', availability: 'https://schema.org/InStock', url: url }; });
      if (offers.length) course.offers = offers;
      faq.mainEntity.unshift({ '@type': 'Question', name: words.whenQ, acceptedAnswer: { '@type': 'Answer', text: answer } });
      if (words.costA) faq.mainEntity.forEach(function (q) { if (/cost\?$/.test(q.name)) q.acceptedAnswer.text = words.costA; });
      ld.textContent = JSON.stringify(j);
    } catch (e) { console.warn('bootcamp details for search:', e); }
  }

  if (/[?&]preview=1/.test(location.search)) {
    var draft = null; try { draft = JSON.parse(localStorage.getItem(PREVIEW)); } catch (e) { }
    if (draft) {
      paint(draft);
      var bar = document.createElement('div');
      bar.textContent = 'Preview: only you can see this. Save it in the admin to put it on the page.';
      bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:999;background:#1B4B47;color:#fff;font-weight:700;font-size:.9rem;text-align:center;padding:.8rem 1rem';
      document.body.appendChild(bar);
      return;
    }
  }
  /* The last copy paints at once, then the fresh one replaces it. */
  try { var old = JSON.parse(localStorage.getItem(KEEP)); if (old) paint(old); } catch (e) { }
  fetch(URL_, { cache: 'no-store', credentials: 'omit' }).then(function (r) {
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('status ' + r.status);
    return r.json().then(function (d) { return val({ mapValue: d }); });
  }).then(function (b) {
    paint(b);
    try { if (b) localStorage.setItem(KEEP, JSON.stringify(b)); else localStorage.removeItem(KEEP); } catch (e) { }
  }).catch(function (e) { console.warn('bootcamp:', e); });
})(window);
