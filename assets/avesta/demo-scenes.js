/* The drawings, built from a handful of reusable scenes.
 *
 * Fourteen hand-drawn SVGs would be fourteen things to keep consistent and
 * fourteen things to get subtly wrong. Instead each demo in demos.json names
 * a scene type and a few numbers, and these builders draw it — so a service
 * walkthrough is data, and every one of them looks like it came from the
 * same hand.
 *
 * Deliberately plain: flat shapes, two colours from the site's own palette,
 * no gradients per scene and no text inside the artwork beyond a figure or
 * two. The caption carries the meaning; the drawing is there so the caption
 * has something to sit beside. Anything cleverer would be weight on a phone
 * for no gain in understanding.
 *
 * Every builder returns the inside of an SVG <g>. The caller wraps it.
 */
(() => {
  'use strict';

  const GOLD = 'url(#avd-g)';
  const FAINT = 'rgba(255,255,255,.16)';
  const SOFT = 'rgba(255,255,255,.34)';
  const INK = '#14382d';

  const r = (x, y, w, h, rad, fill) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rad}" fill="${fill}"/>`;
  const c = (x, y, rad, fill) => `<circle cx="${x}" cy="${y}" r="${rad}" fill="${fill}"/>`;
  const line = (d, stroke, width) =>
    `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/>`;

  /* A building and its cameras. cameras: how many are up. survey: the
     walk-round, drawn as a dashed path with no cameras on it yet. */
  function site(o) {
    const n = Math.max(0, Math.min(4, o.cameras | 0));
    const wall = r(196, 150, 248, 132, 8, FAINT) + r(196, 150, 248, 10, 5, SOFT);
    const door = r(296, 222, 48, 60, 4, 'rgba(0,0,0,.25)');
    const windows = [228, 268, 372, 412].map((x) => r(x, 182, 26, 26, 3, 'rgba(0,0,0,.2)')).join('');
    const mounts = [214, 320, 426].slice(0, n).map((x) =>
      `<g><rect x="${x - 10}" y="130" width="20" height="12" rx="3" fill="${GOLD}"/>`
      + line(`M${x} 142 L${x} 150`, GOLD, 2)
      + `<path d="M${x} 142 L${x - 34} 196 L${x + 34} 196 Z" fill="${GOLD}" opacity=".16"/></g>`).join('');
    const walk = o.survey
      ? `<path d="M206 300 H434" fill="none" stroke="${GOLD}" stroke-width="2.5"
           stroke-dasharray="10 9" stroke-linecap="round"/>`
        + c(206, 300, 5, GOLD) + c(434, 300, 5, GOLD)
      : '';
    return wall + windows + door + mounts + walk;
  }

  /* Nodes and the links between them. weak: how many of them are struggling,
     drawn hollow with a broken link. */
  function network(o) {
    const n = Math.max(2, Math.min(5, o.nodes | 0));
    const weak = Math.max(0, Math.min(n, o.weak | 0));
    const span = 300;
    const left = 320 - span / 2;
    const step = n > 1 ? span / (n - 1) : 0;
    let out = '';
    for (let i = 0; i < n - 1; i++) {
      const x1 = left + step * i;
      const x2 = left + step * (i + 1);
      const broken = i >= n - 1 - weak;
      out += broken
        ? `<path d="M${x1 + 18} 200 H${x2 - 18}" fill="none" stroke="${SOFT}"
             stroke-width="2" stroke-dasharray="6 10"/>`
        : line(`M${x1 + 18} 200 H${x2 - 18}`, GOLD, 3);
    }
    for (let i = 0; i < n; i++) {
      const x = left + step * i;
      const isWeak = i >= n - weak;
      out += isWeak
        ? `<circle cx="${x}" cy="200" r="15" fill="none" stroke="${SOFT}" stroke-width="2.5"/>`
        : c(x, 200, 15, GOLD);
    }
    return out;
  }

  /* One machine, and whether it is complaining. */
  function device(o) {
    const body = r(216, 132, 208, 132, 10, FAINT) + r(230, 146, 180, 104, 4, 'rgba(0,0,0,.26)');
    const stand = r(286, 264, 68, 12, 4, SOFT) + r(246, 276, 148, 10, 5, SOFT);
    if (o.state === 'fixed') {
      return body + stand
        + line('M286 196 l22 24 46 -52', GOLD, 7);
    }
    return body + stand
      + line('M320 168 v44', GOLD, 7) + c(320, 230, 5.5, GOLD);
  }

  /* Bars, for anything being measured. alert: the last one has gone bad. */
  function chart(o) {
    const n = Math.max(2, Math.min(5, o.bars | 0));
    const heights = [54, 86, 68, 104, 74];
    let out = line('M210 258 H436', SOFT, 2);
    for (let i = 0; i < n; i++) {
      const h = heights[i % heights.length];
      const x = 224 + i * 46;
      const bad = o.alert && i === n - 1;
      out += r(x, 252 - h, 30, h, 4, bad ? 'rgba(255,255,255,.9)' : GOLD);
      if (bad) {
        out += line(`M${x + 15} 150 v26`, 'rgba(255,255,255,.9)', 5)
             + c(x + 15, 188, 4, 'rgba(255,255,255,.9)');
      }
    }
    return out;
  }

  /* Stacked layers, for anything protective. restore: a file coming back. */
  function shield(o) {
    const n = Math.max(1, Math.min(3, o.layers | 0));
    let out = '';
    for (let i = n - 1; i >= 0; i--) {
      const inset = i * 16;
      out += `<path d="M320 ${124 + inset} L${420 - inset} ${158 + inset}
        v${56 - inset} q0 ${44 - inset} -${100 - inset * 2} ${72 - inset}
        q-${100 - inset * 2} -${28 - inset} -${100 - inset * 2} -${72 - inset}
        v-${56 - inset} Z" fill="${i === 0 ? GOLD : FAINT}"/>`;
    }
    if (o.restore) {
      out += line('M320 300 v-34', 'rgba(255,255,255,.9)', 4)
           + line('M308 278 l12 -14 12 14', 'rgba(255,255,255,.9)', 4);
    }
    return out;
  }

  /* A phone. feed: a camera view on it. bars: signal strength. */
  function phone(o) {
    const body = r(264, 96, 112, 198, 16, FAINT) + r(274, 112, 92, 158, 6, 'rgba(0,0,0,.3)');
    const home = r(300, 278, 40, 5, 3, SOFT);
    let inner = '';
    if (o.feed) {
      inner = r(282, 122, 76, 54, 3, GOLD)
            + [186, 206, 226].map((y) => r(282, y, 76, 8, 4, SOFT)).join('');
    } else {
      const bars = Math.max(0, Math.min(4, o.bars === undefined ? 4 : o.bars | 0));
      inner = [0, 1, 2, 3].map((i) =>
        r(286 + i * 18, 150 - i * 8, 12, 28 + i * 8, 2, i < bars ? GOLD : 'rgba(255,255,255,.2)')).join('');
    }
    return body + inner + home;
  }

  /* A phone and a laptop, for anything that has to work on both. */
  function screens(o) {
    const laptop = r(196, 140, 164, 104, 8, FAINT) + r(208, 152, 140, 80, 3, 'rgba(0,0,0,.26)')
      + r(184, 244, 188, 10, 5, SOFT);
    const handset = r(384, 150, 72, 128, 10, FAINT) + r(392, 162, 56, 96, 4, 'rgba(0,0,0,.3)');
    const textOnly = [162, 176, 190].map((y) => r(216, y, 100, 7, 3, GOLD)).join('')
      + [172, 186].map((y) => r(398, y, 40, 6, 3, GOLD)).join('');
    const full = textOnly + r(216, 202, 124, 22, 3, SOFT) + r(398, 202, 40, 20, 3, SOFT);
    return laptop + handset + (o.stage === 'text' ? textOnly : full);
  }

  /* A written figure. For the moment somebody is told the cost. */
  function quote(o) {
    const n = Math.max(1, Math.min(4, o.lines | 0));
    let out = r(222, 120, 196, 150, 10, 'rgba(255,255,255,.9)');
    for (let i = 0; i < n; i++) {
      const y = 146 + i * 30;
      out += r(242, y, i === 0 ? 120 : 96, 9, 4, 'rgba(20,56,45,.78)');
      out += r(372, y, 26, 9, 4, 'rgba(20,56,45,.3)');
    }
    out += line('M242 246 H398', 'rgba(20,56,45,.18)', 2);
    out += `<text x="320" y="268" text-anchor="middle" font-family="Georgia,serif"
             font-size="17" fill="${INK}">agreed</text>`;
    return out;
  }

  const builders = { site, network, device, chart, shield, phone, screens, quote };

  window.avDemoScenes = {
    /* The shared bits every demo's SVG needs once. */
    defs: () => `<defs><linearGradient id="avd-g" x1="0" y1="0" x2="1" y2="1">`
      + `<stop offset="0" stop-color="#d98e3b"/><stop offset="1" stop-color="#f0bd81"/>`
      + `</linearGradient></defs>`,
    backdrop: () => `<g fill="rgba(255,255,255,.1)"><circle cx="112" cy="104" r="42"/>`
      + `<circle cx="528" cy="266" r="52"/></g>`,
    draw: (spec) => {
      const build = builders[spec && spec.type];
      return build ? build(spec) : '';
    },
    types: Object.keys(builders),
  };
})();
