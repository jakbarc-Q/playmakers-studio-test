/*
 * Playmakers motion system.
 *
 * - One-shot reveals: elements get data-reveal="<type>" and a --reveal-delay, and are
 *   revealed (.is-revealed) once when their trigger scrolls into view. The hidden states
 *   live in styles.css and only apply under html.motion, so content is always visible
 *   without JavaScript, in print, and in the authoring canvas.
 * - Scroll-linked effects: elements with .scroll-fx expose a 0–1 --progress custom property.
 *   Natively driven by CSS scroll timelines; browsers without them get a light
 *   requestAnimationFrame fallback that only runs while the element is on screen.
 */

const root = document.documentElement;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const supportsScrollTimeline = !!window.CSS?.supports?.('(animation-timeline: view()) and (animation-range: entry)');

/** default delay between staggered items, in ms */
export const STAGGER = 90;

/**
 * Whether reveal and scroll animations are active on this page view.
 * @returns {boolean}
 */
export function motionEnabled() {
  return root.classList.contains('motion');
}

/**
 * Whether movement (not just fades) is allowed.
 * @returns {boolean}
 */
export function movementAllowed() {
  return motionEnabled() && !reducedMotion.matches;
}

/* ---------- one-shot reveals ---------- */

const groups = new Map(); // trigger element -> elements to reveal with it
let revealObserver;

function revealGroup(trigger) {
  (groups.get(trigger) || []).forEach((el) => el.classList.add('is-revealed'));
  groups.delete(trigger);
}

function getRevealObserver() {
  if (!revealObserver) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        revealObserver.unobserve(entry.target);
        revealGroup(entry.target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0 });
  }
  return revealObserver;
}

/**
 * Picks a reveal style from the element itself.
 * @param {Element} el
 * @returns {string} reveal type
 */
export function revealTypeFor(el) {
  if (/^H[12]$/.test(el.tagName)) return 'mask';
  if (/^H[3-6]$/.test(el.tagName)) return 'fade-up';
  if (el.matches('picture') || (el.querySelector('picture') && !el.textContent.trim())) return 'image';
  if (el.tagName === 'P' && !el.querySelector('a')) return 'wipe';
  return 'fade-up';
}

/**
 * Reveals elements, staggered, the first time `trigger` scrolls into view.
 * @param {Element} trigger element whose visibility starts the reveal
 * @param {Element[]} [items] elements to reveal (defaults to the trigger)
 * @param {object} [options]
 * @param {string} [options.type] reveal type; otherwise data-reveal or revealTypeFor()
 * @param {number} [options.start] delay before the first item, in ms
 * @param {number} [options.step] delay between items, in ms
 */
export function reveal(trigger, items = [trigger], { type, start = 0, step = STAGGER } = {}) {
  if (!motionEnabled() || !trigger) return;
  const list = [...items].filter(Boolean);
  if (!list.length) return;
  list.forEach((el, i) => {
    el.dataset.reveal = type || el.dataset.reveal || revealTypeFor(el);
    el.style.setProperty('--reveal-delay', `${Math.round(start + i * step)}ms`);
  });
  groups.set(trigger, (groups.get(trigger) || []).concat(list));
  getRevealObserver().observe(trigger);
}

/* ---------- scroll-linked progress ---------- */

const activeScrollItems = new Set();
let scrollObserver;
let ticking = false;

const clamp = (n) => Math.min(1, Math.max(0, n));

function progressOf(el) {
  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight;
  if (el.dataset.scrollRange === 'exit') return clamp(-rect.top / rect.height);
  return clamp((vh - rect.top) / (vh + rect.height));
}

function updateScrollItems() {
  ticking = false;
  activeScrollItems.forEach((el) => {
    el.style.setProperty('--progress', progressOf(el).toFixed(4));
  });
}

function requestScrollUpdate() {
  if (ticking) return;
  ticking = true;
  window.requestAnimationFrame(updateScrollItems);
}

/**
 * Exposes scroll progress (0–1) through --progress on an element.
 * @param {Element} el element whose position on screen is tracked
 * @param {'cover'|'exit'} [range] cover: enters at the bottom → leaves at the top;
 *   exit: top reaches the top of the screen → bottom reaches the top
 */
export function scrollProgress(el, range = 'cover') {
  if (!motionEnabled() || !el) return;
  el.classList.add('scroll-fx');
  el.dataset.scrollRange = range;
  if (supportsScrollTimeline || reducedMotion.matches) return;

  // fallback for browsers without CSS scroll-driven animations
  if (!scrollObserver) {
    scrollObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          activeScrollItems.add(entry.target);
        } else {
          entry.target.style.setProperty('--progress', progressOf(entry.target).toFixed(4));
          activeScrollItems.delete(entry.target);
        }
      });
      requestScrollUpdate();
    });
    window.addEventListener('scroll', requestScrollUpdate, { passive: true });
    window.addEventListener('resize', requestScrollUpdate, { passive: true });
  }
  el.style.setProperty('--progress', progressOf(el).toFixed(4));
  scrollObserver.observe(el);
}

/* ---------- count-up numbers ---------- */

/**
 * Prepares a figure such as "12", "200k" or "2000" to count up when revealed.
 * The real text stays in place (for assistive tech and layout); CSS shows the count.
 * Figures that aren't a plain number plus unit (e.g. "24/7") are left as they are.
 * @param {Element} el element holding the figure
 */
export function prepareCountUp(el) {
  if (!movementAllowed() || !el) return;
  const match = el.textContent.trim().match(/^(\d+)([a-z%+²]*)$/i);
  if (!match) return;
  const [, value, suffix] = match;
  el.dataset.count = value;
  el.dataset.countSuffix = suffix;
  el.style.setProperty('--count-to', value);
  const done = () => {
    delete el.dataset.count;
    delete el.dataset.countSuffix;
  };
  el.addEventListener('transitionend', (e) => {
    if (e.propertyName === '--count') done();
  });
}

/* ---------- page-level decoration ---------- */

/**
 * Adds reveals and scroll effects to default content and section backgrounds.
 * The first section (hero) has its own on-load intro.
 * @param {Element} main
 */
export function decorateMotion(main) {
  if (!motionEnabled() || !main) return;
  main.querySelectorAll(':scope > .section').forEach((section, index) => {
    if (index === 0) return;
    const background = section.querySelector(':scope > .section-background');
    if (background) {
      reveal(section, [background], { type: 'backdrop' });
      scrollProgress(background);
    }
    section.querySelectorAll(':scope > .default-content-wrapper').forEach((wrapper) => {
      const items = [...wrapper.children];
      if (section.classList.contains('logo-mask')) {
        items.forEach((el) => { if (el.querySelector('picture')) el.dataset.reveal = 'panels'; });
        scrollProgress(wrapper);
      }
      reveal(wrapper, items, { start: background ? 250 : 0, step: 140 });
    });
  });
}

/* ---------- authoring canvas ---------- */

function teardown() {
  root.classList.remove('motion');
  revealObserver?.disconnect();
  scrollObserver?.disconnect();
  groups.clear();
  activeScrollItems.clear();
  document.dispatchEvent(new CustomEvent('motion:off'));
}

if (motionEnabled()) {
  // the DA quick-edit canvas wraps editable elements in .prosemirror-editor:
  // switch all motion off so authors always see and edit the final content
  const editorWatcher = new MutationObserver(() => {
    if (document.querySelector('.prosemirror-editor')) {
      editorWatcher.disconnect();
      teardown();
    }
  });
  editorWatcher.observe(document.body, { childList: true, subtree: true });
}
