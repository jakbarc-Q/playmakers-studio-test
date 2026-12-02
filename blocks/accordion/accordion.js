import { reveal } from '../../scripts/motion.js';

/*
 * Accordion: one row per item, two cells — title | content.
 * Items with content become native <details> disclosures (keyboard and screen-reader
 * friendly). Items whose content cell is still empty render as a plain title, so
 * nothing looks clickable until authors add text.
 */
export default function decorate(block) {
  const items = [...block.children].map((row) => {
    const [titleCell, bodyCell] = row.children;
    const hasBody = !!bodyCell
      && (bodyCell.textContent.trim() !== '' || !!bodyCell.querySelector('picture, img'));

    const title = document.createElement('div');
    title.className = 'accordion-item-title';
    if (titleCell) title.append(...titleCell.childNodes);

    let item;
    if (hasBody) {
      item = document.createElement('details');
      const summary = document.createElement('summary');
      summary.className = 'accordion-item-label';
      summary.append(title);
      const body = document.createElement('div');
      body.className = 'accordion-item-body';
      body.append(...bodyCell.childNodes);
      item.append(summary, body);
    } else {
      item = document.createElement('div');
      item.append(title);
    }
    item.classList.add('accordion-item');
    if (!hasBody) item.classList.add('accordion-item-static');
    return item;
  });
  block.replaceChildren(...items);

  reveal(block, items, { type: 'fade-up', step: 120 });
}
