/* The book in the photo. Everything lies in one "world" of 1500 x 1003, the size of the photo.
   The camera moves over that world, and the pages turn on the photographed book itself. */
(function () {
  const S = window.STORIES, { make, still, turn } = window.AQ;
  const $ = q => document.querySelector(q);
  const journey = $('.journey'), stage = $('.stage'), world = $('.world'), sheets = $('.sheets'), leafBox = $('.leaf');
  const casts = [$('.cast.l'), $('.cast.r')], mark = $('.mark'), logo = $('.logo'), intro = $('.intro'), vig = $('.vignette'), focusShade = $('.focus');
  const pager = $('.pager'), where = $('.where'), thread = [...document.querySelectorAll('.thread:not(.tail) path')], climb = $('.climb'), tail = document.querySelectorAll('.tail path'), portrait = $('.portrait');
  const prev = $('#prev'), next = $('#next'), count = $('#count'), home = $('#contents');

  /* page corners in the photo: top left, top right, bottom right, bottom left */
  const L = [[675, 231], [983, 376], [852, 765], [522, 590]], R = [[985, 376], [1302, 329], [1203, 752], [856, 760]];
  const RISE = [[34, -235], [16, -190]];          // where the top and bottom of the free edge go when a page stands up
  const PW = 560, PH = 700, STRIPS = 10, SW = PW / STRIPS;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t), part = (t, a, b) => ease(clamp((t - a) / (b - a)));

  let W, H, solo, Z, STEP, start, views, from, pageW;
  let spreads = [], first = [], steps = 1;        // what is printed, and where each story begins
  let hand = false, pos = 0;                      // hand: a touch screen. There a swipe turns one page, and pos is the page we are at
  let cam = 0, side = 1, cur = 0, flip = null, fan = null, last = 0;

  /* ---------- geometry ---------- */
  function homography(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
    const a = x1 - x2, b = x3 - x2, sx = x0 - x1 + x2 - x3, c = y1 - y2, d = y3 - y2, sy = y0 - y1 + y2 - y3;
    const t = a * d - b * c, g = (sx * d - b * sy) / t, k = (a * sy - sx * c) / t;
    return [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, k / h, x0, y0];
  }
  const css = m => `matrix3d(${m[0]},${m[1]},0,${m[2]},${m[3]},${m[4]},0,${m[5]},0,0,1,0,${m[6]},${m[7]},0,1)`;
  const at = (m, x, y) => { const w = m[2] * x + m[5] * y + 1; return [(m[0] * x + m[3] * y + m[6]) / w, (m[1] * x + m[4] * y + m[7]) / w]; };
  const ML = homography(PW, PH, L), MR = homography(PW, PH, R);
  /* both pages at every strip border, counted from the spine outwards; [top, bottom] */
  const rail = (m, dir) => Array.from({ length: STRIPS + 1 }, (_, i) => { const x = dir > 0 ? i * SW : PW - i * SW; return [at(m, x, 0), at(m, x, PH)]; });
  /* the paper is not flat: it rises beside the spine and falls towards the edge. [top, bottom] = how much, measured in the photo */
  const curve = (pts, rise) => pts.map((p, i) => { const u = i / STRIPS, f = Math.pow(u, .55) * (1 - u); return p.map(([x, y], v) => [x, y - f * rise[v]]); });
  const RL = curve(rail(ML, -1), [29, 33]), RR = curve(rail(MR, 1), [27, 37]);
  /* cut a page into strips and lay them along that curve */
  const face = (node, cls, x) => {
    const f = make('div', 'face ' + cls), p = node.cloneNode(true);
    p.style.transform = `translateX(${-x}px)`; f.style.width = SW + 1.4 + 'px'; f.append(p); return f;
  };
  function lay(node, s) {
    const box = make('div', 'flat'); box.inert = true; box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < STRIPS; i++) {
      const f = face(node, s, s === 'r' ? i * SW : PW - (i + 1) * SW), a = (s === 'r' ? RR : RL)[i], b = (s === 'r' ? RR : RL)[i + 1];
      f.style.transform = css(homography(SW, PH, s === 'r' ? [a[0], b[0], b[1], a[1]] : [b[0], a[0], a[1], b[1]])); box.append(f);
    }
    return box;
  }
  const HIT = [L, R].map(q => css(homography(PW, PH, q.map(([x, y]) => [x, y - 7]))));

  /* ---------- printing ---------- */
  const HEART = 'M12 21 C5 15.6 1.6 11.8 1.6 7.6 C1.6 4.4 4 2.2 6.9 2.2 C9 2.2 10.9 3.4 12 5.4 C13.1 3.4 15 2.2 17.1 2.2 C20 2.2 22.4 4.4 22.4 7.6 C22.4 11.8 19 15.6 12 21Z';
  /* a small heart of its own for every story: "heart" in stories.js. White space in a heart is drawn with class "cut" */
  const small = (s, x, y) => `<path d="${HEART}" transform="translate(${x} ${y}) scale(${s})"/>`;
  const HEARTS = {
    plain: small(1, 0, 0),
    lock: small(1, 0, 0) + '<path class="cut" d="M12 9.2v5"/><circle class="hole" cx="12" cy="8.8" r="2.7"/>',
    glasses: small(1, 0, 0) + '<path class="cut thin" d="M4.4 8.6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M13.6 8.6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M10.4 8.2q1.6-1 3.2 0"/>',
    angel: small(.68, 3.84, 5.4) + '<path d="M4.6 9.4C1.8 9 -1.6 6.6 -3.4 3.4C-4.6 8.6 -1.4 13.6 4.4 14.4ZM19.4 9.4C22.2 9 25.6 6.6 27.4 3.4C28.6 8.6 25.4 13.6 19.6 14.4Z"/><ellipse class="wire" cx="12" cy="1.4" rx="4.4" ry="1.7"/>',
    half: `<path class="wire" d="${HEART}"/><path d="M12 21C5 15.6 1.6 11.8 1.6 7.6C1.6 4.4 4 2.2 6.9 2.2C9 2.2 10.9 3.4 12 5.4L10 9.4L13.6 12.4L10.8 16Z"/>`,
    wave: small(1, 0, 0) + '<path class="cut thin" d="M3.4 9.2q2.2-2.4 4.3 0t4.3 0t4.3 0t4.3 0M6.4 14q1.9-2.2 3.7 0t3.8 0t3.7 0"/>',
    twin: small(.72, -1.6, 0) + `<g class="over">${small(.72, 8, 6)}</g>`,
    orbit: small(.86, 1.7, 1) + '<path class="cut" d="M-2 15.6C4 19.4 20 13.4 25 4.6" style="stroke-width:5"/><path class="wire" d="M-2 15.6C4 19.4 20 13.4 25 4.6"/>'
  };
  const page = s => { const p = make('div', 'page ' + s), b = make('div', 'print'); p.append(b); return [p, b]; };
  function picture(s) {
    if (s.image) { const i = make('img', 'art'); i.src = s.image; i.alt = s.alt || s.title; i.draggable = false; return i; }
    const t = document.createElement('template');
    t.innerHTML = `<svg class="art string" viewBox="0 0 400 250" aria-hidden="true"><path d="${s.string}"/></svg>`;
    return t.content.firstChild;
  }
  function build() {
    spreads = []; first = [];
    const [l, lb] = page('l'), [r, rb] = page('r'), ol = make('ol', 'toc');
    lb.classList.add('front');
    lb.append(make('h2', '', 'Aquiza'), make('p', '', 'Stories tied by one red string.'));
    rb.append(make('p', 'kind', 'Choose a story'), ol);
    S.forEach((s, i) => { const li = make('li'), b = make('button', '', s.title); b.type = 'button'; b.dataset.story = b.dataset.k = i; li.append(b); ol.append(li); });
    spreads.push({ l, r, title: 'Contents' });

    const [test, box] = page('r'); test.style.visibility = 'hidden'; sheets.append(test);
    const full = () => box.scrollHeight > box.clientHeight + 1;
    const more = (s, i) => {
      const p = make('p', 'read'), a = make('a', '', 'Read more on JanitorAI');
      a.href = s.link; a.target = '_blank'; a.rel = 'noopener'; a.draggable = false; a.dataset.k = 'more' + i;
      a.insertAdjacentHTML('beforeend', `<svg class="h" viewBox="0 0 24 24" aria-hidden="true"><path d="${HEART}"/></svg>`);
      a.setAttribute('aria-label', `Read more of ${s.title} on JanitorAI (opens a new tab)`); p.append(a); return p;
    };
    S.forEach((s, i) => {
      first[i] = spreads.length;
      const queue = [...s.text]; let n = 0;
      while (queue.length) {                       // fill right pages until the story ends
        box.replaceChildren(); box.className = 'print story';
        while (queue.length) {
          const p = make('p', '', queue[0]); box.append(p);
          if (queue.length === 1 && s.link) {       // the last paragraph and the link stay together
            const m = more(s, i); box.append(m);
            if (!full()) { queue.shift(); break; }
            m.remove();
            if (!full() && box.children.length > 1) { p.remove(); break; }
          } else if (!full()) { queue.shift(); continue; }
          const words = queue[0].split(' '); let k = words.length;
          while (k > 0 && full()) { k -= 1; p.textContent = words.slice(0, k).join(' '); }
          if (words.length - k < 5) k -= 5;                          // do not carry over one lonely word
          if (k < 8 && box.children.length > 1) p.remove();          // too few words: start the paragraph on the next page
          else { k = Math.max(k, 1); p.textContent = words.slice(0, k).join(' '); queue[0] = words.slice(k).join(' '); if (!queue[0]) queue.shift(); }
          break;
        }
        const [a, ab] = page('l'), [b, bb] = page('r');
        if (n === 0) ab.append(picture(s), make('p', 'kind', s.kind), make('h2', '', s.title));
        else { ab.classList.add('more'); ab.append(make('p', 'quote', s.quote || s.title), picture(s)); }
        bb.className = 'print story'; bb.append(...box.childNodes);
        spreads.push({ l: a, r: b, title: s.title }); n++;
      }
    });
    test.remove();
    steps = solo ? spreads.length * 2 - 1 : spreads.length;
  }

  /* one step of the scroll: a spread, or on a phone a single page */
  const place = k => solo ? { i: (k + 1) >> 1, side: (k + 1) & 1 } : { i: k, side: 1 };
  const stepOf = i => solo ? Math.max(0, i * 2 - 1) : i;

  /* ---------- layout ---------- */
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight;
    hand = matchMedia('(pointer: coarse)').matches; document.documentElement.classList.toggle('hand', hand);
    solo = W <= 760 || (W < 1000 && H > W);
    const s0 = Math.max(W / 1500, H / 1003), hw = W / 2 / s0, hh = H / 2 / s0;
    start = { s: s0, r: 0, x: clamp(solo ? 1080 : 905, hw, 1500 - hw), y: clamp(500, hh, 1003 - hh), oy: 0 };
    if (solo) {
      const s = Math.max(s0, Math.min((W - 18) / 368, H / 600));
      views = [{ s, r: -25, x: 757, y: 492, oy: -.015 }, { s, r: -2, x: 1081, y: 552, oy: -.015 }];
    } else {
      const s = Math.max(s0 * 1.02, Math.min(W / 830, H / 548)), a = W / 2 / s, b = H / 2 / s, v = { s, r: 0, x: clamp(912, a, 1500 - a), y: clamp(539, b, 1003 - b), oy: 0 };
      views = [v, v];
    }
    pageW = 322 * views[1].s;
    stage.style.setProperty('--text', clamp(17 * PW / pageW, 18, 27).toFixed(1) + 'px');
    build();
    Z = H * .8; STEP = H * .42;
    journey.style.height = H + Z + STEP * ((hand ? 1 : steps) - .4) + 'px';
    mark.style.transform = 'none';
    const a = mark.getBoundingClientRect(), b = logo.getBoundingClientRect(), t = stage.getBoundingClientRect();
    from = { k: parseFloat(getComputedStyle(logo).fontSize) / parseFloat(getComputedStyle(mark).fontSize), x: b.left - (a.left - t.left), y: b.top + 8 - (a.top - t.top) };
    cur = Math.min(cur, spreads.length - 1); flip = fan = null; told = -1; leafBox.replaceChildren(); casts.forEach(c => { c.style.opacity = 0; });
    const gap = W > 760 ? 32 : clamp(Math.floor((W - 201) / (N + 1)), 14, 26);   // on a phone the row fits the screen
    string(gap); where.style.width = (N + 1) * gap + 'px';
    pager.style.left = ''; knot = null;
    const hang = beads.querySelectorAll('.lead');
    tail.forEach(p => p.setAttribute('d', ''));
    ends = {}; links.forEach(a => {                            // where the ribbon of every menu item ends, on the right
      const p = a.querySelector('.rib .line'), q = p.getPointAtLength(p.getTotalLength()), m = p.getScreenCTM(); ends[a.dataset.go] = [q.x * m.a + m.e, q.y * m.d + m.f];
    });
    compact = getComputedStyle(burger).display !== 'none';
    if (compact) {                                             // on a phone the string ends in the lowest line of the menu icon
      const r = burger.querySelector('svg').getBoundingClientRect(); for (const k in ends) ends[k] = [r.left + r.width * 28 / 30, r.top + r.height * 20 / 24];
    } else menu(false);
    tip = null; if (!where.offsetWidth) rope();
    if (where.offsetWidth) {                                   // the row of hearts starts under the spine of the book
      const inset = beads.offsetLeft - 34, w = pager.offsetWidth, foot = pager.offsetHeight - beads.offsetTop;
      const x = clamp(solo ? (W - w) / 2 : see(camera(1, 1), TABLE[0])[0] - inset, 8, Math.max(8, W - w - 8));
      pager.style.left = x + 'px'; knot = { x: x + inset, to: x + beads.offsetLeft + 1, y: pager.offsetTop + pager.offsetHeight, h: pager.offsetHeight, gap: H - pager.offsetTop - pager.offsetHeight };
      hang.forEach(p => p.setAttribute('d', `M1 ${foot + 1} C1 ${foot - 14} ${gap / 2 - 1} ${foot - 8} ${gap / 2} ${by(0)}`));   // up from below, into the first heart
      // it goes on behind the bar, comes out under it in a bend, and leaves over the edge of the screen to the portrait
      const over = rope([knot.to + 200, Math.max(knot.to + 200, x + w + 40)]), y = knot.y, low = H - y, back = Math.max(knot.to + 40, over - 170);
      tail.forEach(p => p.setAttribute('d', `M${back} ${y - 30} C${back + 30} ${y + low * .55} ${over - 70} ${y + low * .75} ${over - 34} ${y + low * .5} S${over} ${H - low * .45} ${over} ${H + 8}`));
      knot.out = W <= 760 ? [x + w - 30, pager.offsetTop + 1] : [x + w - 1, pager.offsetTop + pager.offsetHeight / 2];   // where the string to the menu comes out
    }
    show(cur, cur); draw();
  }

  /* the string that carries the portrait begins at the top edge of About, exactly where the string of the hearts leaves the book.
     It gives back that place, in pixels from the left. */
  function rope(bar) {
    const [hide, a, b] = portrait.querySelectorAll(':scope > svg path'), u = portrait.offsetWidth / 100, px = portrait.offsetLeft, py = portrait.offsetTop, top = -py / u;
    const narrow = W <= 760, x = narrow ? W - 9 : bar ? clamp(px - 34 * u, bar[0], bar[1]) : px - 34 * u, X = (x - px) / u, loop = 'C-15 -5 -34 -14 -24 -25 C-10 -40 18 -4 50 0 C90 5 122 -10 176 -34';
    const d = narrow ? `M${X} ${top} C${X - 2} ${top * .8} ${X + 2} ${top * .6} ${X} -58 C${X - 2} -30 8 -46 -8 -22 ${loop.replace('C-15 -5', 'C-15 -8')}`
      : `M${X} ${top} C${X} ${mix(top, -20, X > -20 ? .3 : .62)} -4 -38 -10 -20 ${loop}`;
    for (const p of [hide, a, b]) { p.setAttribute('d', d); p.style.strokeWidth = (p === b ? 1.4 : p === a ? 4 : 8) / u; }
    b.style.strokeDasharray = `${3.6 / u} ${4.4 / u}`;
    return x;
  }
  /* the string from the hearts to the menu: along the bottom, up the right side, and into the ribbon of the active item */
  const smooth = p => p.slice(1).reduce((d, q, i) => {          // a soft line through points
    const o = p[i], a = p[i - 1] || o, z = p[i + 2] || q;
    return d + ` C${o[0] + (q[0] - a[0]) / 6} ${o[1] + (q[1] - a[1]) / 6} ${q[0] - (z[0] - o[0]) / 6} ${q[1] - (z[1] - o[1]) / 6} ${q[0]} ${q[1]}`;
  }, `M${p[0]}`);
  let compact = false, ends = {}, tip = null, run = 0, seenAt = '';
  function rise(dt) {
    const want = knot && cam > .8 ? 1 : 0, up = Math.min(0, about.getBoundingClientRect().top - innerHeight);
    run = still ? want : clamp(run + (want ? dt / 1300 : -dt / 350));
    const goal = ends[here === 'home' ? 'stories' : here];
    if (!tip) tip = [...goal]; else { const f = still ? 1 : 1 - Math.exp(-dt / 130); tip = tip.map((v, k) => Math.abs(goal[k] - v) < .2 ? goal[k] : mix(v, goal[k], f)); }
    const box = compact && up < -innerHeight * .5 && portrait.getBoundingClientRect(), low = box && box.top - .58 * box.width;   // in About: where the string of the portrait turns away
    const now = run && knot ? [run, up, tip, knot.out, low].join() : ''; if (now === seenAt) return; seenAt = now;
    if (!now) { climb.style.opacity = 0; return; }
    const [x, y0] = knot.out, y = y0 + up, [ex, ey] = tip, tall = y - ey, phone = W <= 760;
    if (box && tall < 170) {                                   // a short piece ties the menu icon to that string
      climb.style.opacity = clamp((low - 100) / 40) * clamp((170 - tall) / 90);
      weave(smooth([[W - 9, 96], [W - 9, ey + 26], [W - 10, ey + 12], [mix(ex, W - 9, .5), ey + 1.5], [ex, ey]]), 1); return;
    }
    climb.style.opacity = clamp((tall - 80) / 90); if (tall < 80) return;
    const side = phone ? W - 8 : W - Math.max(34, W * .021), amp = phone ? 4 : Math.min(13, W * .009), pts = [[x, y]];
    if (phone) pts.push([x + 12, y - 16], [side - 3, y - 44]);
    else {                                                     // hanging loosely along the bottom
      const d = side - x, g = Math.min(knot.gap, 30);
      if (d < 330) pts.push([x + d * .45, y + 30], [side - 14, y + 8], [side + amp, y - 44]);
      else pts.push([x + d * .13, y + 24], [x + d * .34, y + g + 8], [x + d * .56, y + 5], [x + d * .78, y + g + 6], [side - 26, y + 12], [side + amp, y - 34]);
    }
    const a = pts[pts.length - 1][1], b = ey + 34, curl = phone ? 0 : clamp((a - b - 230) / 200), n = Math.max(2, Math.round((a - b) / (phone ? 120 : 105)));
    for (let i = 1; i < n; i++) {                              // in waves up the side, with one loop on the way
      const py = mix(a, b, i / n), px = side + (i % 2 ? -amp : amp);
      if (curl && i === n >> 1) { for (const [u, v] of [[-4, 24], [-14, -24], [-42, -38], [-60, -10], [-40, 16], [-6, 4]]) pts.push([side + u * curl, py + v * curl]); } else pts.push([px, py]);
    }
    if (compact) pts.push([side, b], [side - 1, ey + 12], [mix(ex, side, .5), ey + 1.5], [ex, ey]);
    else pts.push([side, b], [mix(ex, side, .72), ey + 9], [mix(ex, side, .3), ey + 7], [ex, ey]);
    weave(smooth(pts), ease(run));
  }
  function weave(path, part) {
    climb.querySelectorAll('path').forEach(p => { p.setAttribute('d', path); if (p.hasAttribute('pathLength')) p.style.strokeDasharray = `${part} 2`; });
  }
  let drawn = 0;
  function unroll() {                                          // the string goes down with the scroll, and stays
    const p = clamp((innerHeight - about.getBoundingClientRect().top) / (innerHeight * .8));
    if (p <= drawn) return;
    drawn = p; portrait.style.setProperty('--drawn', p);
  }

  /* where the camera is: [cos, sin, x, y, scale] */
  function camera(e, g) {
    const v = {};
    for (const k of ['r', 'x', 'y', 'oy']) v[k] = mix(start[k], mix(views[0][k], views[1][k], g), e);
    const s = start.s * Math.pow(views[1].s / start.s, e), a = v.r * Math.PI / 180, c = Math.cos(a) * s, n = Math.sin(a) * s;
    return [c, n, W / 2 - (v.x * c - v.y * n), H / 2 + v.oy * H - (v.x * n + v.y * c), s];
  }
  const see = ([c, n, X, Y], [x, y]) => [x * c - y * n + X, x * n + y * c + Y];

  /* the red string: it lies on the table, and when we come near it runs from the book, behind the bar, and comes up from below into the hearts */
  const TABLE = (() => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'), n = 48;
    p.setAttribute('d', 'M852 772 C846 842 905 905 1010 922 S1240 900 1330 950 S1470 990 1540 960');
    return Array.from({ length: n + 1 }, (_, i) => { const q = p.getPointAtLength(p.getTotalLength() * i / n); return [q.x, q.y]; });
  })();
  let knot = null;                                             // where the string passes the bar with the hearts
  const cubic = (a, b, c, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };
  function tie(m) {
    const w = knot ? part(cam, .3, 1) : 0, from = see(m, TABLE[0]), mid = knot && knot.y - knot.h / 2, h = knot && Math.max(30, Math.abs(mid - from[1])), low = knot && knot.y + knot.gap * 1.05;
    const d = TABLE.map((q, i) => {
      const a = see(m, q); if (!w) return a;
      const t = i / (TABLE.length - 1) * 2, v = t - 1;           // first half: down to the bar. second half: a bend under it
      const b = t < 1 ? [cubic(from[0], from[0], knot.x, knot.x, t), cubic(from[1], from[1] + h * .6, mid - h * .9, mid, t)]
        : [cubic(knot.x, knot.x, knot.to, knot.to, v), cubic(mid, low, low, knot.y, v)];
      return [mix(a[0], b[0], w), mix(a[1], b[1], w)];
    }).map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L');
    const s = mix(4.6 * m[4], 4, w);
    thread.forEach((p, i) => { p.setAttribute('d', 'M' + d); p.style.strokeWidth = s * [1.3, 1, .36][i] + 'px'; });
    thread[2].style.strokeDasharray = `${s * .9} ${s * 1.1}`;
  }

  function draw() {
    const e = ease(cam), m0 = camera(e, ease(side));
    world.style.transform = `matrix(${m0[0]},${m0[1]},${-m0[1]},${m0[0]},${m0[2]},${m0[3]})`;
    tie(m0);
    vig.style.opacity = 1 - part(cam, .1, .7); focusShade.style.opacity = part(cam, .2, 1);
    const m = part(cam, .02, .6);
    mark.style.transform = `translate(${from.x * m}px,${from.y * m}px) scale(${mix(1, from.k, m)})`;
    document.body.classList.toggle('named', m > .999); mark.style.opacity = m > .999 ? 0 : 1;
    const o = 1 - part(cam, .02, .3);
    intro.style.opacity = o; intro.style.transform = `translateY(${(1 - o) * -30}px)`; intro.style.visibility = o < .02 ? 'hidden' : '';
    stage.classList.toggle('near', cam > .8);
  }

  /* ---------- the pages that lie flat ---------- */
  function show(l, r) {
    const a = spreads[l].l, b = spreads[r].r;
    a.style.transform = HIT[0]; b.style.transform = HIT[1];
    a.inert = b.inert = l !== r;
    // the real pages are clear and take the clicks and the keyboard; the curved strips are what we see
    sheets.replaceChildren(a, b, spreads[l].fl = spreads[l].fl || lay(a, 'l'), spreads[r].fr = spreads[r].fr || lay(b, 'r'));
    touch();
  }
  function touch() {
    const over = sheets.querySelector('.page [data-k]:hover'), focus = sheets.querySelector('.page [data-k]:focus-visible');
    sheets.querySelectorAll('.flat [data-k]').forEach(e => {
      e.classList.toggle('on', !!over && over.dataset.k === e.dataset.k); e.classList.toggle('ring', !!focus && focus.dataset.k === e.dataset.k);
    });
  }
  for (const n of ['pointerover', 'pointerout', 'focusin', 'focusout']) sheets.addEventListener(n, () => requestAnimationFrame(touch));

  /* ---------- the string of beads: contents, then one bead for each story ---------- */
  const beads = $('.beads'), N = S.length, by = i => i % 2 ? 9 : 16;
  let told = -1;
  function string(GAP) {
    const X = i => GAP / 2 + i * GAP;
    let d = `M${X(0)} ${by(0)}`;
    for (let i = 1; i <= N; i++) d += ` C${X(i - .5)} ${by(i - 1)} ${X(i - .5)} ${by(i)} ${X(i)} ${by(i)}`;
    beads.innerHTML = `<svg width="${(N + 1) * GAP}" height="24" aria-hidden="true"><path class="lead"/><path d="${d}"/><path class="twist lead"/><path class="twist" d="${d}"/></svg>`;
    for (let i = 0; i <= N; i++) {
      const b = make('button'); b.type = 'button'; b.style.width = GAP + 'px';
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${HEARTS[i && S[i - 1].heart] || HEARTS.plain}</svg>`; b.title = i ? S[i - 1].title : 'Contents'; b.setAttribute('aria-label', b.title);
      b.style.setProperty('--y', by(i) + 'px'); b.onclick = () => go(i ? stepOf(first[i - 1]) : 0); beads.append(b);
    }
  }
  function tell(i) {
    told = i; count.textContent = spreads[i].title; home.disabled = i === 0;
    let n = 0; first.forEach((f, k) => { if (f <= i) n = k + 1; });
    beads.querySelectorAll('button').forEach((b, k) => { b.classList.toggle('past', k < n); if (k === n) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  }

  /* ---------- turning ---------- */
  /* the paper that turns: in front the right page of one spread, on its back the left page of the next */
  const sheet = (lo, hi) => Array.from({ length: STRIPS }, (_, i) => [face(spreads[lo].r, 'r', i * SW), face(spreads[hi].l, 'l', PW - (i + 1) * SW)]);
  function lift(lo, hi, dir) {
    const lost = sheets.contains(document.activeElement);
    show(lo, hi);
    if (lost) sheets.focus({ preventScroll: true });
    const strips = sheet(lo, hi); leafBox.replaceChildren(...strips.flat());
    flip = { lo, hi, dir, strips, t: dir > 0 ? 0 : 1, want: dir > 0 ? 1 : 0 };
    bend(flip.t);
  }
  function bend(t, leaf = flip) {
    leaf.t = t;
    // the free edge leads and the spine follows, so the paper curls
    const inner = Math.PI * ease(clamp((t - .17) / .83)), outer = Math.PI * ease(clamp(t / .83));
    let p = [0, 1].map(v => [0, 1].map(k => mix(RR[0][v][k], RL[0][v][k], t)));
    leaf.strips.forEach(([f, b], i) => {
      const a0 = mix(inner, outer, i / STRIPS), a1 = mix(inner, outer, (i + 1) / STRIPS), a = (a0 + a1) / 2, c = Math.cos(a), n = Math.sin(a), way = c > 0 ? RR : RL;
      const q = p.map((o, v) => o.map((z, k) => z + Math.abs(c) * (way[i + 1][v][k] - way[i][v][k]) + n * RISE[v][k] / STRIPS));
      const area = (q[0][0] - p[1][0]) * (q[1][1] - p[0][1]) - (q[1][0] - p[0][0]) * (q[0][1] - p[1][1]);   // > 0: we see the front
      const on = area > 0 ? f : b, off = area > 0 ? b : f, thin = Math.abs(area) < 260;
      off.style.visibility = 'hidden'; on.style.visibility = thin ? 'hidden' : 'visible';
      if (!thin) {
        on.style.transform = css(area > 0 ? homography(SW, PH, [p[0], q[0], q[1], p[1]]) : homography(SW, PH, [q[0], p[0], p[1], q[1]]));
        const da = (Math.sin(a0) * .34).toFixed(3), db = (Math.sin(a1) * .34).toFixed(3);
        on.style.setProperty('--a', area > 0 ? da : db); on.style.setProperty('--b', area > 0 ? db : da);
      }
      p = q;
    });
    if (leaf !== flip) return;
    const up = Math.sin(Math.PI * t);
    casts[1].style.opacity = up * (1 - t) * .75; casts[0].style.opacity = up * t * .75;
  }
  function finish(done) {
    cur = done ? flip.hi : flip.lo; flip = null;
    casts.forEach(c => { c.style.opacity = 0; }); leafBox.replaceChildren(); show(cur, cur);
  }

  /* a jump over several stories: every page on the way turns, one close behind the other */
  function riffle(from, to) {
    const n = Math.abs(to - from);
    fan = { from, to, n, dir: to > from ? 1 : -1, gap: clamp(1150 / n, 140, 270), time: 0, begun: 0, landed: 0, leaves: [] };
    if (sheets.contains(document.activeElement)) sheets.focus({ preventScroll: true });
  }
  function leafThrough(dt) {
    const { from, dir, n, gap, leaves } = fan, LONG = 880; let change = false; fan.time += dt;
    while (fan.begun < n && fan.time >= fan.begun * gap) {
      const a = from + dir * fan.begun, lo = Math.min(a, a + dir), strips = sheet(lo, lo + 1);
      leaves.push({ lo, strips, start: fan.begun * gap }); leafBox.append(...strips.flat()); fan.begun++; change = true;
    }
    while (leaves.length && fan.time >= leaves[0].start + LONG) { leaves.shift().strips.flat().forEach(e => e.remove()); fan.landed++; change = true; }
    if (fan.landed === n) { cur = fan.to; fan = null; casts.forEach(c => { c.style.opacity = 0; }); leafBox.replaceChildren(); show(cur, cur); return; }
    if (change) { const a = from + dir * fan.landed, b = from + dir * fan.begun; show(Math.min(a, b), Math.max(a, b)); }
    let left = 0, right = 0;
    leaves.forEach(leaf => {
      const u = clamp((fan.time - leaf.start) / LONG), t = dir > 0 ? u : 1 - u, up = Math.sin(Math.PI * t);
      bend(t, leaf); right = Math.max(right, up * (1 - t)); left = Math.max(left, up * t);
      const z = t < .5 ? 100 - leaf.lo : 100 + leaf.lo;         // on the right the first page is on top, on the left the last one
      if (leaf.z !== z) { leaf.z = z; leaf.strips.flat().forEach(e => { e.style.zIndex = z; }); }
    });
    casts[1].style.opacity = right * .75; casts[0].style.opacity = left * .75;
  }

  /* ---------- with a mouse the scroll says which page we see ----------
     On a touch screen one flick scrolls very far and would turn many pages, so there the scroll only opens the book. */
  const spot = k => Math.round(journey.offsetTop + Z + (hand ? 0 : k * STEP));
  const wanted = () => clamp(hand ? pos : Math.round((scrollY - journey.offsetTop - Z) / STEP), 0, steps - 1);
  const go = k => { pos = clamp(k, 0, steps - 1); scrollTo(0, spot(pos)); };
  const glide = y => scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' });
  /* one swipe: one page. Before the first page is the desk, after the last one is About */
  function swipe(ahead) {
    const k = wanted();
    if (scrollY > spot(0) + STEP * .6 + 2) { glide(ahead ? about.offsetTop : spot(k)); }
    else if (scrollY < journey.offsetTop + Z * .5) { if (ahead) go(0); }
    else if (ahead && k === steps - 1) glide(about.offsetTop);
    else if (!ahead && k === 0) scrollTo(0, journey.offsetTop);
    else go(k + (ahead ? 1 : -1));
  }

  function frame(now) {
    const dt = Math.min(50, now - last); last = now;
    const goal = clamp((scrollY - journey.offsetTop) / Z), k = wanted(), to = place(k);
    let moved = false;
    if (goal !== cam) {                                        // follow the scroll softly, and never rush
      const d = (goal - cam) * (1 - Math.exp(-dt / 120)), top = dt / 850;
      cam = still || Math.abs(goal - cam) < .0006 ? goal : cam + clamp(d, -top, top); moved = true;
    }
    if (solo && side !== to.side) {
      const d = dt / 750; side = still ? to.side : side < to.side ? Math.min(to.side, side + d) : Math.max(to.side, side - d); moved = true;
    }
    if (moved) draw();
    rise(dt);
    if (fan) leafThrough(dt);
    else if (flip && !(drag && drag.on)) {
      const waiting = to.i !== (flip.want ? flip.hi : flip.lo), t = flip.t + (flip.want ? 1 : -1) * dt / 1050 * (waiting ? 2.2 : 1);
      if (t >= 1 || t <= 0) finish(flip.want); else bend(t);
    } else if (!flip && to.i !== cur) {
      const f = to.i > cur;
      if (still) { cur = to.i; show(cur, cur); } else if (Math.abs(to.i - cur) > 1) riffle(cur, to.i); else lift(f ? cur : to.i, f ? to.i : cur, f ? 1 : -1);
    }
    if (told !== to.i) tell(to.i);
    if (prev.disabled !== (k === 0)) prev.disabled = k === 0;
    if (next.disabled !== (k === steps - 1)) next.disabled = k === steps - 1;
    requestAnimationFrame(frame);
  }

  /* ---------- drag a page, or swipe on a phone ---------- */
  let drag = null, quiet = 0;
  stage.addEventListener('pointerdown', e => {
    if (hand && !e.isPrimary) { if (drag && !drag.on) drag = null; return; }             // two fingers: zoom
    if (e.button || drag || !hand && (flip || fan || !e.target.closest('.sheets'))) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, on: false };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id || solo || still) return;
    const dx = e.clientX - drag.x;
    if (!drag.on) {
      if (Math.abs(dx) < 8 || cam < .8 || flip || fan) return;
      if (hand && (Math.abs(dx) < Math.abs(e.clientY - drag.y) || pos !== cur)) return;
      const f = dx < 0;
      if (f ? cur === spreads.length - 1 : cur === 0) { if (!hand) drag = null; return; }
      drag.on = true; stage.classList.add('drag'); stage.setPointerCapture(e.pointerId);
      lift(f ? cur : cur - 1, f ? cur + 1 : cur, f ? 1 : -1);
    }
    bend(clamp(flip.dir > 0 ? -dx / (pageW * 1.7) : 1 - dx / (pageW * 1.7), .001, .999));
  });
  function drop(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag, dx = e.clientX - d.x, up = e.type === 'pointerup'; drag = null;
    if (hand && !d.on) {
      const dy = e.clientY - d.y, far = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      if (up && Math.abs(far) > 36 && !(window.visualViewport && visualViewport.scale > 1.05)) { quiet = e.timeStamp + 80; swipe(far < 0); }
      return;
    }
    if (solo) { if (up && Math.abs(dx) > 45 && cam > .5) { quiet = e.timeStamp + 80; go(wanted() + (dx < 0 ? 1 : -1)); } return; }
    if (!d.on) return;
    quiet = e.timeStamp + 80; stage.classList.remove('drag');
    const far = flip.dir > 0 ? flip.t : 1 - flip.t, yes = up && (far > .3 || Math.abs(dx) / Math.max(1, e.timeStamp - d.at) > .45);
    flip.want = (flip.dir > 0) === yes ? 1 : 0;
    go(flip.want ? flip.hi : flip.lo);
  }
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

  /* ---------- buttons, links and keys ---------- */
  sheets.addEventListener('click', e => {
    if (e.timeStamp < quiet) { e.preventDefault(); return; }                           // the end of a drag is not a click
    const b = e.target.closest('[data-story]');
    if (b) go(stepOf(first[+b.dataset.story])); else if (cam < .5) go(0);
  });
  prev.onclick = () => go(wanted() - 1); next.onclick = () => go(wanted() + 1); home.onclick = () => go(0);
  $('#open').onclick = () => go(0);

  /* the menu: home is the desk, stories is the open book, about is the last part */
  const about = $('#about'), links = [...document.querySelectorAll('.top li a')];
  const part3 = () => about.getBoundingClientRect().top < innerHeight * .5;
  function visit(to) {
    const far = part3(), y = to === 'about' ? about.offsetTop : to === 'stories' ? spot(0) : journey.offsetTop;
    if (hand) {                                                // by touch the screen slides, it does not turn
      if (to !== 'about') {
        pos = 0;
        if (far) { cur = 0; side = 1; drag = flip = fan = null; leafBox.replaceChildren(); casts.forEach(c => { c.style.opacity = 0; }); show(0, 0); draw(); }
      }
      if (to === 'about' || far) glide(y); else scrollTo(0, y);
      return;
    }
    if (far === (to === 'about')) { scrollTo({ top: y, behavior: far && !still ? 'smooth' : 'auto' }); return; }
    turn(() => {
      scrollTo(0, y);
      if (to === 'about') return;
      cam = to === 'home' ? 0 : 1; cur = pos = 0; side = 1; drag = flip = fan = null;                // the book is ready, at its contents
      leafBox.replaceChildren(); casts.forEach(c => { c.style.opacity = 0; }); show(0, 0); draw();
    }, far);
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-go]');
    if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); menu(false); visit(a.dataset.go); }
  });
  /* the menu icon of the phone */
  const burger = $('.burger');
  function menu(open) { document.body.classList.toggle('menu', open); burger.setAttribute('aria-expanded', open); }
  burger.onclick = () => menu(!document.body.classList.contains('menu'));
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.top')) menu(false); });
  $('.top').addEventListener('focusout', e => { if (e.relatedTarget && !e.relatedTarget.closest('.top')) menu(false); });
  let here = 'home';
  function mark3() {
    const now = part3() ? 'about' : scrollY - journey.offsetTop > Z * .5 ? 'stories' : 'home';
    if (now === here) return;
    here = now; links.forEach(a => { if (a.dataset.go === now) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }
  addEventListener('scroll', () => { mark3(); unroll(); }, { passive: true });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('menu')) { menu(false); burger.focus(); return; }
    if (cam < .5 || e.altKey || e.ctrlKey || e.metaKey || scrollY > spot(steps - 1) + STEP) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); go(wanted() + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(wanted() - 1); }
    if (e.key === 'Escape') scrollTo(0, journey.offsetTop);
  });

  /* ---------- start ---------- */
  casts.forEach((c, i) => {                                    // the shadow under a turning page, cut along the same curve
    const line = (y, rise) => Array.from({ length: 21 }, (_, n) => { const u = n / 20; return `${i ? u * PW : PW - u * PW}px ${y - Math.pow(u, .55) * (1 - u) * rise * 1.75}px`; });
    c.style.transform = css(i ? MR : ML);
    c.style.clipPath = `polygon(${[...line(0, i ? 27 : 29), ...line(PH, i ? 37 : 33).reverse()].join(',')})`;
  });
  measure();
  const open = () => {                                         // #about, #stories, or #story-2
    if (location.hash === '#about') { scrollTo(0, about.offsetTop); return; }
    const m = /^#(?:stories|story-(\d+))$/.exec(location.hash);
    if (!m) return;
    history.scrollRestoration = 'manual';
    go(m[1] ? stepOf(first[clamp(+m[1] - 1, 0, S.length - 1)]) : 0);
    history.replaceState(null, '', location.pathname + location.search);
  };
  open(); mark3(); unroll(); addEventListener('hashchange', open);
  let w0 = innerWidth, h0 = innerHeight;
  function again() {                                           // the page count can change, so stay at the same story
    const inside = scrollY > journey.offsetTop + Z * .5 && scrollY < spot(steps - 1) + STEP, i = place(wanted()).i;
    let s = -1; first.forEach((f, n) => { if (f <= i) s = n; });
    const more = s < 0 ? 0 : i - first[s];
    cur = 0; drag = null; measure();
    if (inside) {
      cur = s < 0 ? 0 : Math.min(first[s] + more, (first[s + 1] || spreads.length) - 1);
      go(stepOf(cur)); show(cur, cur); side = place(stepOf(cur)).side; draw();
    } else pos = 0;
  }
  /* coming back from About by touch: do not stop halfway between the desk and the book */
  let rest = 0;
  addEventListener('scroll', () => {
    clearTimeout(rest); if (!hand) return;
    rest = setTimeout(() => {
      const y = scrollY - journey.offsetTop; if (y <= 1) pos = 0;
      if (y > 1 && y < Z - 1) scrollTo(0, y > Z / 2 ? spot(0) : journey.offsetTop);
    }, 160);
  }, { passive: true });
  addEventListener('resize', () => {
    if (hand && stage.clientWidth === W && stage.clientHeight === H) return;   // only the phone's address bar moved
    if (innerWidth === w0 && innerHeight === h0) return;
    w0 = innerWidth; h0 = innerHeight; again();
  });
  if (document.fonts) document.fonts.ready.then(again);
  requestAnimationFrame(t => { last = t; frame(t); });
})();
