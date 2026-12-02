import {
  motionEnabled,
  reveal,
  scrollProgress,
} from '../../scripts/motion.js';

/**
 * Splits text into letter spans for the staggered intro; spaces stay plain text.
 * @param {string} text
 * @returns {DocumentFragment}
 */
function splitLetters(text) {
  const fragment = document.createDocumentFragment();
  [...text].forEach((char, i) => {
    if (char === ' ') {
      fragment.append(' ');
      return;
    }
    const letter = document.createElement('span');
    letter.className = 'hero-letter';
    letter.style.setProperty('--i', i);
    letter.textContent = char;
    fragment.append(letter);
  });
  return fragment;
}

/**
 * Turns the hero heading into a continuously scrolling marquee (home variant).
 * The text is duplicated once (hidden from assistive tech) for a seamless loop.
 * @param {Element} heading The hero heading
 */
function buildMarquee(heading) {
  const text = heading.textContent.trim();
  if (!text) return;
  const track = document.createElement('span');
  track.className = 'hero-marquee-track';
  [false, true].forEach((hidden) => {
    const item = document.createElement('span');
    item.className = 'hero-marquee-item';
    if (motionEnabled()) item.append(splitLetters(text));
    else item.textContent = text;
    if (hidden) item.setAttribute('aria-hidden', 'true');
    track.append(item);
  });
  heading.replaceChildren(track);
  heading.setAttribute('aria-label', text);
  heading.classList.add('hero-marquee');

  // the authoring canvas edits the real heading text, so give it back untouched
  document.addEventListener('motion:off', () => {
    heading.replaceChildren(text);
    heading.removeAttribute('aria-label');
    heading.classList.remove('hero-marquee');
  }, { once: true });
}

/**
 * Adds a small decorative cue that scrolls to the next section.
 * @param {Element} block The hero block
 */
function buildScrollCue(block) {
  const next = block.closest('.section')?.nextElementSibling;
  if (!next) return;
  const cue = document.createElement('button');
  cue.type = 'button';
  cue.className = 'hero-scroll-cue';
  cue.setAttribute('aria-label', 'Scroll to content');
  cue.append(document.createElement('span'));
  cue.addEventListener('click', () => next.scrollIntoView({ block: 'start' }));
  block.append(cue);
  document.addEventListener('motion:off', () => cue.remove(), { once: true });
}

export default function decorate(block) {
  // mark the background image row so variants can position it
  const picture = block.querySelector('picture');
  const pictureRow = picture?.closest('.hero > div');
  if (pictureRow && pictureRow.textContent.trim() === '') {
    pictureRow.classList.add('hero-background');
  }

  const contentRow = [...block.children].find((row) => row !== pictureRow);
  if (contentRow) contentRow.classList.add('hero-content');

  // home and page heroes share the scrolling title, on-load intro and scroll-away fade
  const isHome = block.classList.contains('home');
  if (isHome || block.classList.contains('page')) {
    const heading = block.querySelector('h1, h2');
    if (heading) buildMarquee(heading);
    if (motionEnabled()) {
      // on-load intro is pure CSS; scrolling away eases the hero into black
      scrollProgress(block, 'exit');
      if (isHome) buildScrollCue(block);
    }
  }

  if (block.classList.contains('banner') && motionEnabled()) {
    const background = block.querySelector('.hero-background');
    scrollProgress(background);
    const content = contentRow?.querySelector(':scope > div');
    if (content) reveal(block, [...content.children], { start: 150, step: 220 });
  }
}
