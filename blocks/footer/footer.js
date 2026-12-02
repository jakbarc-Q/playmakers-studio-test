import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';
import { reveal } from '../../scripts/motion.js';

/**
 * Gives icon-only links (e.g. social icons) an accessible name from the icon.
 * @param {Element} footer The footer content
 */
function labelIconLinks(footer) {
  footer.querySelectorAll('a').forEach((a) => {
    if (a.textContent.trim() || a.getAttribute('aria-label')) return;
    const icon = a.querySelector('.icon');
    if (!icon) return;
    const name = [...icon.classList].find((c) => c.startsWith('icon-'))?.substring(5);
    if (name) a.setAttribute('aria-label', name.replace(/-/g, ' '));
  });
}

/**
 * loads and decorates the footer
 * @param {Element} block The footer block element
 */
export default async function decorate(block) {
  // load footer as fragment
  const footerMeta = getMetadata('footer');
  // workspace previews serve pages under /content/, so look for the footer there too
  const footerRoot = window.location.pathname.startsWith('/content/') ? '/content' : '';
  const footerPath = footerMeta ? new URL(footerMeta, window.location).pathname : `${footerRoot}/footer`;
  const fragment = await loadFragment(footerPath);

  // decorate footer DOM
  block.textContent = '';
  const footer = document.createElement('div');
  while (fragment.firstElementChild) footer.append(fragment.firstElementChild);

  // sections: 1 = pre-footer (contact), 2 = brand + language, 3 = legal + social
  ['prefooter', 'brand', 'legal'].forEach((name, i) => {
    const section = footer.children[i];
    if (section) section.classList.add(`footer-${name}`);
  });

  // the mailto link is the pre-footer's call to action
  footer.querySelector('.footer-prefooter a[href^="mailto:"]')?.classList.add('footer-email');

  // paragraphs holding only an image are decorative artwork:
  // the first is the stretched logo, the last is the arrow
  const art = [...footer.querySelectorAll('.footer-prefooter p')]
    .filter((p) => p.querySelector('picture') && !p.textContent.trim() && !p.querySelector('a'));
  art.forEach((p) => p.classList.add('footer-art'));
  if (art.length) art[0].classList.add('footer-art-logo');
  if (art.length > 1) art[art.length - 1].classList.add('footer-art-arrow');

  labelIconLinks(footer);
  block.append(footer);

  // motion: contact block reveals in reading order; the rows below simply fade in
  footer.querySelectorAll('.section .default-content-wrapper').forEach((wrapper) => {
    const isContact = wrapper.closest('.footer-prefooter');
    const items = [...wrapper.children];
    if (isContact) {
      items.forEach((el) => {
        if (el.classList.contains('footer-art-arrow')) el.dataset.reveal = 'fade-up';
      });
      reveal(wrapper, items, { step: 140 });
    } else {
      reveal(wrapper, items, { type: 'fade', step: 100 });
    }
  });
}
