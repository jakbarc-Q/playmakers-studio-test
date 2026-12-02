import { reveal } from '../../scripts/motion.js';

export default function decorate(block) {
  const cols = [...block.firstElementChild.children];
  block.classList.add(`columns-${cols.length}-cols`);

  // setup image columns
  [...block.children].forEach((row) => {
    [...row.children].forEach((col) => {
      const pic = col.querySelector('picture');
      if (pic) {
        const picWrapper = pic.closest('div');
        if (picWrapper && picWrapper.children.length === 1) {
          // picture is only content in column
          picWrapper.classList.add('columns-img-col');
        }
      }
    });
  });

  // motion: each row reveals its text in reading order; image columns open as one piece
  [...block.children].forEach((row) => {
    const items = [...row.children].flatMap((col) => (
      col.classList.contains('columns-img-col') ? [col] : [...col.children]
    ));
    reveal(row, items, { step: 120 });
  });
}
