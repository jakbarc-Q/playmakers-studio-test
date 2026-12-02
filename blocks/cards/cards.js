import { createOptimizedPicture } from '../../scripts/aem.js';
import { reveal, prepareCountUp, scrollProgress } from '../../scripts/motion.js';

/**
 * News variant: a carousel whose active card is shown large.
 * Previous / next buttons move the active card; on wide screens the track
 * also scrolls so the active card stays in view.
 * @param {Element} block The cards block
 * @param {HTMLUListElement} ul The card list
 */
function decorateNewsCarousel(block, ul) {
  const items = [...ul.children];
  if (!items.length) return;
  ul.id = ul.id || `cards-news-${Math.random().toString(36).slice(2, 8)}`;
  let active = items.length >= 3 ? 1 : 0;

  const controls = document.createElement('div');
  controls.className = 'cards-news-controls';
  const makeButton = (dir, label) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `cards-news-${dir}`;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-controls', ul.id);
    controls.append(button);
    return button;
  };
  const prev = makeButton('prev', 'Previous news');
  const next = makeButton('next', 'Next news');

  const update = (scroll) => {
    items.forEach((li, i) => li.classList.toggle('is-active', i === active));
    prev.disabled = active === 0;
    next.disabled = active === items.length - 1;
    if (scroll) {
      const target = items[Math.max(0, active - 1)];
      ul.scrollTo({ left: target.offsetLeft - ul.offsetLeft, behavior: 'smooth' });
    }
  };
  prev.addEventListener('click', () => { active = Math.max(0, active - 1); update(true); });
  next.addEventListener('click', () => { active = Math.min(items.length - 1, active + 1); update(true); });
  update(false);
  block.append(controls);
}

export default function decorate(block) {
  /* change to ul, li */
  const ul = document.createElement('ul');
  [...block.children].forEach((row) => {
    const li = document.createElement('li');
    while (row.firstElementChild) li.append(row.firstElementChild);
    [...li.children].forEach((div) => {
      if (div.children.length === 1 && div.querySelector('picture')) div.className = 'cards-card-image';
      else div.className = 'cards-card-body';
    });
    ul.append(li);
  });
  ul.querySelectorAll('picture > img').forEach((img) => img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ media: '(min-width: 900px)', width: '1200' }, { width: '750' }])));
  // kpi: first paragraph is the unit, the rest describe the figure
  if (block.classList.contains('kpi')) {
    ul.querySelectorAll('.cards-card-body').forEach((body) => {
      body.querySelectorAll('p').forEach((p, i) => {
        p.classList.add(i === 0 ? 'cards-kpi-unit' : 'cards-kpi-text');
      });
    });
  }
  block.replaceChildren(ul);

  if (block.classList.contains('news')) decorateNewsCarousel(block, ul);

  // motion: stats arrive one after another; image cards reveal as each scrolls into view
  if (block.classList.contains('kpi')) {
    ul.querySelectorAll('h3').forEach(prepareCountUp);
    reveal(ul, [...ul.children], { type: 'stat', start: 150, step: 140 });
  } else if (block.classList.contains('facilities')) {
    [...ul.children].forEach((li) => reveal(li, [li], { type: 'card' }));
  } else if (block.classList.contains('news')) {
    reveal(ul, [...ul.children], { type: 'card', step: 120 });
  } else if (block.classList.contains('team')) {
    // staggered portraits drift at slightly different speeds as the page scrolls
    [...ul.children].forEach((li) => {
      reveal(li, [li], { type: 'card' });
      scrollProgress(li);
    });
  }
}
