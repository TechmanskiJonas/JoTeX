// Loads the vendored MathJax 3 (SVG, no font files) and returns a tex() adapter for render().
// Hardened: no \require / autoload (no network fetches), no HTML-injecting packages.
export function loadMathJax(url = new URL('../vendor/tex-svg.js', import.meta.url).href) {
  if (globalThis.__jxMJ) return globalThis.__jxMJ;
  globalThis.MathJax = {
    tex: { packages: { '[-]': ['require', 'autoload', 'noundefined'] }, processEscapes: false, formatError: (_, e) => { throw e; } },
    svg: { fontCache: 'none' },
    options: { enableMenu: false },
    startup: { typeset: false },
  };
  return globalThis.__jxMJ = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = url;
    s.onload = () => globalThis.MathJax.startup.promise.then(() => { document.head.appendChild(globalThis.MathJax.svgStylesheet()); res(Object.assign(makeTex(globalThis.MathJax), { with: pre => makeTex(globalThis.MathJax, pre) })); }, rej);
    s.onerror = () => rej(new Error('Could not load MathJax')); document.head.appendChild(s);
  });
}
const msg = e => String(e && e.message || e).replace(/^TeX parse error:\s*/i, '');
export function makeTex(MJ, preamble = '') {
  return function tex(src, display, errs) {
    let node;
    try { MJ.texReset(); node = MJ.tex2svg(preamble + src, { display }); }
    catch (e) { errs.push(msg(e)); return '<span class="bad">' + src.replace(/</g, '&lt;') + '</span>'; }
    const bad = node.querySelector('[data-mjx-error]');
    if (bad) { errs.push(bad.getAttribute('data-mjx-error')); return '<span class="bad">' + (display ? '$$' + src + '$$' : '$' + src + '$').replace(/</g, '&lt;') + '</span>'; }
    return node.outerHTML;
  };
}
