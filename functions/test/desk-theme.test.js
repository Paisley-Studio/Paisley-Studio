/* Dark mode colours (js/admin/desk-theme.js): what each fixed colour is swapped for. */
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const css = [], rule = (o) => ({ style: { setProperty: (k, v) => { o[k] = v; } } }), night = {}, paper = {};
const el = () => ({ setAttribute() {}, sheet: { cssRules: [{ cssRules: [rule(night), rule(paper)] }] } });
const doc = { documentElement: { setAttribute() {}, removeAttribute() {}, classList: { add() {}, remove() {} } }, head: { appendChild: (e) => css.push(e.textContent) }, createElement: el, querySelector: () => null, addEventListener() {}, readyState: "complete" };
const box = { document: doc, localStorage: { getItem: () => null, setItem() {} }, MutationObserver: class { observe() {} }, addEventListener() {}, setTimeout, clearTimeout, location: { origin: "x" } }; box.window = box;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../js/admin/desk-theme.js"), "utf8"), box);
const T = box.DeskTheme._, dark = (s) => T.decls(s).replace(/var\((--dk-[\w-]+),(?:[^()]|\([^()]*\))*\)/g, (m, k) => night[k] || m);
test("the page is light until someone chooses dark", () => { assert.equal(box.DeskTheme.get(), "light"); assert.equal(box.DeskTheme.dark(), false); });
test("light fills go dark, ink goes light, lines go faint", () => {
  assert.equal(dark("background:#fff"), "background:#14211E"); assert.match(dark("color:#263331"), /228,241,238/); assert.match(dark("border:1px solid #D5E4E0"), /1px solid rgba\(228,241,238/);
});
test("the light colour is always kept as the fallback", () => assert.equal(T.decls("background:#fff"), "background:var(--dk-b-_fff,#fff)"));
test("white words and strong fills stay", () => assert.equal(T.decls("background:#245F5A;color:#fff"), "background:#245F5A;color:#fff"));
test("dark words on gold stay dark", () => { assert.equal(T.decls("background:#F5C842;color:#263331"), "background:#F5C842;color:#263331"); assert.equal(T.decls("background:var(--gold);color:var(--ink)"), "background:var(--gold);color:#263331"); });
test("deep green as a fill stays deep", () => assert.equal(T.decls("background:var(--brand-deep,#245F5A)"), "background:var(--dk-fill,var(--brand-deep,#245F5A))"));
test("running twice changes nothing, and the code lab and pictures are left alone", () => {
  const a = ".a{background:#fff;color:#5A6E6A}@media print{.b{color:#000}}", b = T.sheet(a); assert.equal(T.sheet(b), b);
  assert.equal(T.sheet(".cl-x{background:#fff}"), ".cl-x{background:#fff}"); assert.equal(T.decls("background:url(x.png) #fff"), "background:url(x.png) #fff");
});
