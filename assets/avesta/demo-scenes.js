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
    /* Each layer is the same shape drawn smaller, so the numbers are a
       scale rather than a pile of subtractions. The first version inset
       every coordinate by hand and the innermost layer reached "-36 --4" —
       a double negative that is not a number, which the browser rejected
       and drew as nothing at all. */
    const n = Math.max(1, Math.min(3, o.layers | 0));
    const shape = (k) => {
      const w = 100 * k, h = 34 * k, drop = 56 * k, tail = 72 * k;
      return `M320 ${190 - h - drop / 2} L${320 + w} ${190 - drop / 2}`
        + ` v${drop} q0 ${44 * k} -${w} ${tail}`
        + ` q-${w} -${28 * k} -${w} -${tail}`
        + ` v-${drop} Z`;
    };
    let out = '';
    for (let i = 0; i < n; i++) {
      const k = 1 - i * 0.26;
      // Largest and faintest first, so the gold innermost one sits on top.
      // Painted the other way round the biggest was gold and hid the rest,
      // and three layers looked exactly like one.
      out += `<path d="${shape(k)}" fill="${i === n - 1 ? GOLD : FAINT}"/>`;
    }
    if (o.restore) {
      out += line('M320 304 v-34', 'rgba(255,255,255,.9)', 4)
           + line('M308 282 l12 -14 12 14', 'rgba(255,255,255,.9)', 4);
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


  /* A printer, and whether it is talking to anything. connected: the link
     to the machine is live. queue: sheets waiting. */
  function printer(o) {
    const body = r(236, 162, 168, 86, 8, FAINT) + r(252, 180, 136, 26, 3, 'rgba(0,0,0,.26)');
    const tray = r(262, 248, 116, 10, 4, SOFT);
    const sheets = [];
    const n = Math.max(0, Math.min(3, o.queue | 0));
    for (let i = 0; i < n; i++) {
      sheets.push(r(276 + i * 6, 120 - i * 10, 88, 46, 3, i === n - 1 ? GOLD : 'rgba(255,255,255,.4)'));
    }
    const link = o.connected
      ? line('M196 205 H236', GOLD, 3) + c(186, 205, 11, GOLD)
      : `<path d="M196 205 H236" fill="none" stroke="${SOFT}" stroke-width="2" stroke-dasharray="5 7"/>`
        + `<circle cx="186" cy="205" r="11" fill="none" stroke="${SOFT}" stroke-width="2.5"/>`;
    return sheets.join('') + body + tray + link;
  }

  /* A bar that fills. done: 0 to 1. For anything that takes a while and
     then is simply finished. */
  function install(o) {
    const pct = Math.max(0, Math.min(1, typeof o.done === 'number' ? o.done : 0));
    const track = r(200, 192, 240, 18, 9, 'rgba(255,255,255,.18)');
    const fill = pct > 0 ? r(200, 192, Math.max(18, 240 * pct), 18, 9, GOLD) : '';
    const box = r(236, 120, 168, 50, 8, FAINT);
    const tick = pct >= 1 ? line('M292 145 l16 17 34 -38', GOLD, 6) : r(252, 138, 136, 14, 7, SOFT);
    const label = pct >= 1 ? '' : r(200, 228, 120, 9, 4, SOFT);
    return box + tick + track + fill + label;
  }

  /* Stacked records. tidy: whether they line up. count: how many. */
  function records(o) {
    const n = Math.max(2, Math.min(5, o.count | 0));
    let out = '';
    for (let i = 0; i < n; i++) {
      const y = 256 - i * 30;
      const skew = o.tidy ? 0 : ((i % 2 ? 1 : -1) * (10 + i * 4));
      out += r(236 + skew, y, 168, 22, 5, i === n - 1 ? GOLD : FAINT);
      if (o.tidy) out += r(248, y + 7, 60, 8, 4, 'rgba(0,0,0,.22)');
    }
    return out;
  }

  /* A board and the people in front of it. */
  function training(o) {
    const board = r(212, 110, 216, 118, 8, FAINT) + r(228, 126, 184, 86, 4, 'rgba(0,0,0,.24)');
    const written = [142, 164, 186].map((y, i) =>
      r(244, y, i === 2 ? 92 : 140, 9, 4, GOLD)).join('');
    const n = Math.max(1, Math.min(3, o.people | 0));
    const spots = [268, 320, 372].slice(0, n);
    const people = spots.map((x) =>
      c(x, 262, 13, SOFT) + `<path d="M${x - 19} 300 q19 -22 38 0 Z" fill="${SOFT}"/>`).join('');
    return board + written + people;
  }

  const builders = { site, network, device, chart, shield, phone,
                     screens, quote, printer, install, records, training };

  window.avDemoScenes = {
    /* The shared bits every demo's SVG needs once. */
    /* gradientUnits="userSpaceOnUse", not the default objectBoundingBox.
       A horizontal or vertical line has a bounding box with no area, so an
       objectBoundingBox gradient has nothing to map onto and the stroke
       paints nothing — which is why the CCTV survey path, the network links
       and the fault marks were all invisible while every test passed.
       Absolute coordinates work whatever the shape. */
    defs: () => `<defs><linearGradient id="avd-g" gradientUnits="userSpaceOnUse"`
      + ` x1="180" y1="96" x2="470" y2="300">`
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
