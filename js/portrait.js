/* The portrait is drawn in front of you: first the pencil lines, then the colour, and last the name is written.
   The lines come from portrait-lines.js. Without this script the finished picture is simply there. */
(function () {
  const { make, still } = window.AQ, box = document.querySelector('.portrait'), ink = window.INK;
  if (!box || !ink || still) return;
  const pic = box.querySelector('.pic'), img = pic.querySelector('img'), W = 700, H = 875;
  const LINES = 4800, REST = 250, COLOUR = 2300;                // milliseconds
  box.classList.add('wait');

  const lines = ink.lines.split(',').map(s => {
    const n = s.split(' ').map(Number), p = [[n[0], n[1]]];
    for (let i = 2; i < n.length; i += 2) { const q = p[p.length - 1]; p.push([q[0] + n[i], q[1] + n[i + 1]]); }
    return p;
  });
  const gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  /* walk along the points of a list of lines; "paint" gets every small piece */
  function walker(list, paint) {
    let l = 0, i = 0, done = 0, pen = list[0][0];
    const total = list.reduce((s, p) => s + p.slice(1).reduce((t, q, k) => t + gap(p[k], q), 0), 0);
    return part => {
      let left = total * part - done;
      while (left > 0 && l < list.length) {
        const to = list[l][i + 1], d = gap(pen, to), step = Math.min(d, left), next = d ? mid(pen, to, step / d) : to;
        paint(pen, next); pen = next; left -= step; done += step;
        if (step >= d - .001) { i++; if (i >= list[l].length - 1) { l++; i = 0; if (list[l]) pen = list[l][0]; } }
      }
      return pen;
    };
  }

  async function start() {
    try { await window.AQ.turned; await img.decode(); } catch (e) { box.classList.remove('wait'); return; }
    const c = make('canvas'), k = Math.min(1120, Math.max(560, Math.round(pic.clientWidth * Math.min(2, devicePixelRatio)))) / W;
    c.width = Math.round(W * k); c.height = Math.round(H * k); c.setAttribute('aria-hidden', 'true');
    const g = c.getContext('2d');
    g.scale(k, k); g.lineCap = g.lineJoin = 'round';
    const copy = make('canvas'); copy.width = c.width; copy.height = c.height;
    copy.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const colours = g.createPattern(copy, 'no-repeat'); colours.setTransform(new DOMMatrix().scale(1 / k));
    const tool = make('div', 'pencil');
    tool.innerHTML = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M2 58 L7 43 L17 53Z" fill="#f3d3a4"/><path d="M2 58 L3.8 52.6 L7.4 56.2Z" fill="#2b120d"/><path d="M7 43 L43 7 L53 17 L17 53Z" fill="#c1101f"/><path d="M10.4 46.4 L46.4 10.4 L49.8 13.8 L13.8 49.8Z" fill="#e8404c"/><path d="M43 7 L46 4 Q50 0 54 4 L56 6 Q60 10 56 14 L53 17Z" fill="#fff1de"/></svg>';
    pic.append(c, tool);

    const line = (a, b) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
    const sketch = walker(lines, (a, b) => { g.strokeStyle = '#4a2018'; g.lineWidth = 1.7; line(a, b); });
    /* the colour goes on in long slanting strokes, from the top left corner to the bottom right */
    const zig = [], gapY = 62;
    for (let s = -20, n = 0; s < W + H + 80; s += gapY, n++) {
      const a = [s + 40, -40], b = [-40, s + 40]; zig.push(...(n % 2 ? [a, b] : [b, a]));
    }
    const wash = walker([zig.map(([x, y]) => [x, y])], (a, b) => { g.strokeStyle = colours; g.lineWidth = 78; line(a, b); });

    let t = 0, last = 0, hand = null;
    const soft = u => u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
    requestAnimationFrame(function frame(now) {
      const dt = last ? Math.min(60, now - last) : 16; last = now; t += dt;
      const colour = t > LINES + REST, u = colour ? Math.min(1, (t - LINES - REST) / COLOUR) : Math.min(1, t / LINES);
      const pen = colour ? wash(u) : sketch(u * .8 + soft(u) * .2);
      hand = hand ? mid(hand, pen, 1 - Math.exp(-dt / (colour ? 25 : 45))) : pen;    // the hand follows, without shaking
      const x = Math.min(W, Math.max(0, hand[0])), y = Math.min(H, Math.max(0, hand[1]));
      tool.style.left = x / W * 100 + '%'; tool.style.top = y / H * 100 + '%';
      if (!colour || u < 1) { requestAnimationFrame(frame); return; }
      tool.classList.add('off'); box.classList.remove('wait'); box.classList.add('signed');     // now the name
      setTimeout(() => { c.remove(); tool.remove(); }, 900);
    });
  }
  const seen = new IntersectionObserver(all => { if (all.some(e => e.isIntersecting)) { seen.disconnect(); start(); } }, { threshold: .35 });
  seen.observe(box);
})();
