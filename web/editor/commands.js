// Command catalogue for autocomplete: [name, snippet, label]. `#` marks the caret; omitted snippet = "\name".
const G = 'alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega'.split(' ');
const REL = 'leq geq neq approx equiv sim simeq cong propto ll gg subset supset subseteq supseteq in notin ni perp parallel mid nmid'.split(' ');
const OP = 'pm mp times div cdot cdots ldots dots vdots ddots circ bullet ast star oplus otimes cup cap setminus wedge vee neg forall exists nexists emptyset infty partial nabla angle triangle degree prime hbar ell Re Im aleph'.split(' ');
const ARR = 'to rightarrow leftarrow leftrightarrow Rightarrow Leftarrow Leftrightarrow implies impliedby iff mapsto longrightarrow longleftarrow uparrow downarrow'.split(' ');
const FN = 'sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh log ln exp lim sup inf max min det gcd deg dim ker arg'.split(' ');
const BIG = ['sum_{#}^{}', 'prod_{#}^{}', 'int_{#}^{}', 'iint', 'oint', 'bigcup', 'bigcap', 'lim_{# \\to }'];
const S = (name, snip, label) => [name, snip || '\\' + name, label || ''];
export const COMMANDS = [
  ...G.map(n => S(n, '', 'greek')), ...REL.map(n => S(n, '', 'relation')), ...OP.map(n => S(n, '', 'symbol')), ...ARR.map(n => S(n, '', 'arrow')),
  ...FN.map(n => S(n, '\\' + n + ' ', 'function')),
  S('frac', '\\frac{#}{}', 'fraction'), S('dfrac', '\\dfrac{#}{}', 'display fraction'), S('tfrac', '\\tfrac{#}{}'), S('binom', '\\binom{#}{}', 'binomial'),
  S('sqrt', '\\sqrt{#}', 'square root'), S('sum', '\\sum_{#}^{}', 'sum'), S('prod', '\\prod_{#}^{}', 'product'), S('int', '\\int_{#}^{}', 'integral'),
  S('iint'), S('oint'), S('bigcup'), S('bigcap'), S('lim', '\\lim_{# \\to }', 'limit'),
  S('left(', '\\left(#\\right)', 'auto-size parens'), S('left[', '\\left[#\\right]'), S('left|', '\\left|#\\right|'), S('left\\{', '\\left\\{#\\right\\}'),
  S('text', '\\text{#}'), S('textbf', '\\textbf{#}'), S('textit', '\\textit{#}'), S('mathbb', '\\mathbb{#}', 'blackboard (R, N, Z)'), S('mathcal', '\\mathcal{#}'),
  S('mathbf', '\\mathbf{#}'), S('mathrm', '\\mathrm{#}'), S('boldsymbol', '\\boldsymbol{#}'), S('operatorname', '\\operatorname{#}'),
  S('hat', '\\hat{#}'), S('bar', '\\bar{#}'), S('vec', '\\vec{#}'), S('tilde', '\\tilde{#}'), S('dot', '\\dot{#}'), S('ddot', '\\ddot{#}'),
  S('overline', '\\overline{#}'), S('underline', '\\underline{#}'), S('widehat', '\\widehat{#}'), S('overbrace', '\\overbrace{#}^{}'), S('underbrace', '\\underbrace{#}_{}'),
  S('quad', '\\quad '), S('qquad', '\\qquad '), S('newcommand', '\\newcommand{\\#}{}', 'macro'),
  S('begin{aligned}', '\\begin{aligned}\n  #\n\\end{aligned}', 'aligned equations'), S('begin{align*}', '\\begin{align*}\n  #\n\\end{align*}'),
  S('begin{cases}', '\\begin{cases}\n  # & \\text{if } \\\\\n   & \\text{otherwise}\n\\end{cases}', 'piecewise'),
  S('begin{pmatrix}', '\\begin{pmatrix}\n  # & \\\\\n   & \n\\end{pmatrix}', '2x2 matrix'), S('begin{bmatrix}', '\\begin{bmatrix}\n  # & \\\\\n   & \n\\end{bmatrix}'),
  S('begin{array}', '\\begin{array}{cc}\n  # & \\\\\n   & \n\\end{array}'),
  S('cancel', '\\cancel{#}'),
];
// Rendered by MathJax in the popup. Commands with required arguments get a sample.
export const SAMPLE = { frac: '\\frac{a}{b}', dfrac: '\\dfrac{a}{b}', tfrac: '\\tfrac{a}{b}', binom: '\\binom{n}{k}', sqrt: '\\sqrt{x}', sum: '\\sum_{i}^{n}', prod: '\\prod_{i}^{n}', int: '\\int_a^b', lim: '\\lim_{x\\to 0}',
  text: '\\text{ab}', textbf: '\\textbf{ab}', textit: '\\textit{ab}', mathbb: '\\mathbb{R}', mathcal: '\\mathcal{L}', mathbf: '\\mathbf{v}', mathrm: '\\mathrm{d}', boldsymbol: '\\boldsymbol{\\alpha}', operatorname: '\\operatorname{rank}',
  hat: '\\hat{x}', bar: '\\bar{x}', vec: '\\vec{v}', tilde: '\\tilde{x}', dot: '\\dot{x}', ddot: '\\ddot{x}', overline: '\\overline{AB}', underline: '\\underline{AB}', widehat: '\\widehat{AB}', overbrace: '\\overbrace{a+b}^{n}', underbrace: '\\underbrace{a+b}_{n}',
  'left(': '\\left(\\frac12\\right)', 'left[': '\\left[\\frac12\\right]', 'left|': '\\left|x\\right|', 'left\\{': '\\left\\{x\\right\\}', cancel: '\\cancel{x}' };
