/* Headings that rise, the string that draws itself, and the page turn between the book and About. */
(function () {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  window.AQ = { make, still };

  document.querySelectorAll('[data-year]').forEach(e => { e.textContent = new Date().getFullYear(); });
  const seen = new IntersectionObserver(all => all.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }), { threshold: .2 });
  document.querySelectorAll('.reveal, .draw').forEach(e => seen.observe(e));

  /* dark letters in the header while a light section is under it */
  const about = document.querySelector('.about');
  if (about) {
    const tone = () => { const r = about.getBoundingClientRect(); document.body.classList.toggle('light', r.top < 36 && r.bottom > 36); };
    addEventListener('scroll', tone, { passive: true }); addEventListener('resize', tone); tone();
  }

  /* turn the whole screen like a page of a book, and show what "change" brings: see "page turn" in style.css */
  window.AQ.turn = (change, back) => {
    if (still || !document.startViewTransition) { change(); return; }
    document.documentElement.classList.toggle('back', back);
    const v = document.startViewTransition(change); window.AQ.turned = v.finished.catch(() => {});
    v.ready.catch(() => {});   // skipped by the browser: the page still changes
  };
})();
