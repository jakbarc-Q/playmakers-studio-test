import {
  loadHeader,
  loadFooter,
  decorateIcons,
  decorateSections,
  decorateBlocks,
  decorateTemplateAndTheme,
  waitForFirstImage,
  loadSection,
  loadSections,
  loadCSS,
  buildBlock,
  toClassName,
  toCamelCase,
} from './aem.js';

if (window.trustedTypes && window.trustedTypes.createPolicy) {
  const innerTT = window.trustedTypes.createPolicy('tt-inner', {
    createHTML: (s) => s, // avoid stack overflow
  });

  window.trustedTypes.createPolicy('default', {
    createHTML: (input, type, sink) => {
      let processedInput = input;
      if (/srcdoc\s*=/i.test(processedInput)) {
        const doc = new DOMParser().parseFromString(innerTT.createHTML(processedInput), 'text/html');
        doc.querySelectorAll('iframe[srcdoc]').forEach((el) => el.removeAttribute('srcdoc'));
        processedInput = doc.body.innerHTML;
      }
      if (sink.includes('createContextualFragment') || sink.includes('Document write')) {
        const doc = new DOMParser().parseFromString(innerTT.createHTML(processedInput), 'text/html');
        doc.querySelectorAll('script').forEach((el) => el.remove());
        processedInput = doc.body.innerHTML;
      }
      return processedInput;
    },
    createScriptURL: (input) => input,
    createScript: (input) => input,
  });
}

/**
 * Switches the motion system on, unless the page is open in an authoring canvas.
 * Hidden "before reveal" styles only apply under html.motion, so without
 * JavaScript (or if motion.js fails to load) all content stays visible.
 */
function enableMotion() {
  const params = new URLSearchParams(window.location.search);
  const authoring = params.has('quick-edit') || params.has('dapreview')
    || document.querySelector('.prosemirror-editor');
  if (!authoring && 'IntersectionObserver' in window) {
    document.documentElement.classList.add('motion');
  }
}
enableMotion();

// motion utilities load in parallel with the first section, never blocking it
const motionReady = import('./motion.js').catch((error) => {
  document.documentElement.classList.remove('motion');
  // eslint-disable-next-line no-console
  console.error('Motion failed to load', error);
  return null;
});

/**
 * load fonts.css and set a session storage flag
 */
async function loadFonts() {
  await loadCSS(`${window.hlx.codeBasePath}/styles/fonts.css`);
  try {
    if (!window.location.hostname.includes('localhost')) sessionStorage.setItem('fonts-loaded', 'true');
  } catch (e) {
    // do nothing
  }
}

/**
 * Turns `/widgets/...` links into widget blocks.
 * @param {Element} main The container element
 */
function buildWidgetAutoBlocks(main) {
  const widgetLinks = [...main.querySelectorAll('a[href*="/widgets/"]')];
  widgetLinks.forEach((link) => {
    if (link.closest('.widget')) return;
    const newLink = link.cloneNode(true);
    const widgetBlock = buildBlock('widget', { elems: [newLink] });
    const p = link.closest('p');
    if (
      p
      && p.querySelectorAll('a').length === 1
      && p.querySelector('a') === link
      && p.textContent.trim() === link.textContent.trim()
    ) {
      p.replaceWith(widgetBlock);
    } else {
      link.replaceWith(widgetBlock);
    }
  });
}

/**
 * Builds all synthetic blocks in a container element.
 * @param {Element} main The container element
 */
function buildAutoBlocks(main) {
  try {
    // auto load `*/fragments/*` references
    const fragments = [...main.querySelectorAll('a[href*="/fragments/"]')].filter((f) => !f.closest('.fragment'));
    if (fragments.length > 0) {
      // eslint-disable-next-line import/no-cycle
      import('../blocks/fragment/fragment.js').then(({ loadFragment }) => {
        fragments.forEach(async (fragment) => {
          try {
            const { pathname } = new URL(fragment.href);
            const frag = await loadFragment(pathname);
            fragment.parentElement.replaceWith(...frag.children);
          } catch (error) {
            // eslint-disable-next-line no-console
            console.error('Fragment loading failed', error);
          }
        });
      });
    }
    buildWidgetAutoBlocks(main);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Auto Blocking failed', error);
  }
}

/**
 * Decorates formatted links to style them as buttons.
 * @param {HTMLElement} main The main container element
 */
function decorateButtons(main) {
  main.querySelectorAll('p a[href]').forEach((a) => {
    a.title = a.title || a.textContent;
    const p = a.closest('p');
    const text = a.textContent.trim();

    // quick structural checks
    if (a.querySelector('img') || p.textContent.trim() !== text) return;

    // skip URL display links
    try {
      if (new URL(a.href).href === new URL(text, window.location).href) return;
    } catch { /* continue */ }

    // require authored formatting for buttonization
    const strong = a.closest('strong');
    const em = a.closest('em');
    if (!strong && !em) return;

    p.className = 'button-wrapper';
    a.className = 'button';
    if (strong && em) { // high-impact call-to-action
      a.classList.add('accent');
      const outer = strong.contains(em) ? strong : em;
      outer.replaceWith(a);
    } else if (strong) {
      a.classList.add('primary');
      strong.replaceWith(a);
    } else {
      a.classList.add('secondary');
      em.replaceWith(a);
    }
  });
}

/**
 * Applies authored "Section Metadata" tables to their sections.
 * "Style" becomes section classes, "Background" (an image) becomes a
 * full-bleed section background, any other key becomes a data attribute.
 * @param {Element} main The container element
 */
function decorateSectionMetadata(main) {
  main.querySelectorAll(':scope > .section .section-metadata').forEach((meta) => {
    const section = meta.closest('.section');
    [...meta.children].forEach((row) => {
      const [keyCell, valueCell] = row.children;
      if (!keyCell || !valueCell) return;
      const key = toClassName(keyCell.textContent);
      if (key === 'style') {
        valueCell.textContent.split(',')
          .map((style) => toClassName(style))
          .filter(Boolean)
          .forEach((style) => section.classList.add(style));
      } else if (key === 'background') {
        const picture = valueCell.querySelector('picture');
        if (!picture) return;
        const bg = document.createElement('div');
        bg.className = 'section-background';
        bg.append(picture);
        section.prepend(bg);
        section.classList.add('has-background');
      } else if (key) {
        section.dataset[toCamelCase(key)] = valueCell.textContent.trim();
      }
    });
    const wrapper = meta.parentElement;
    meta.remove();
    if (wrapper && wrapper !== section && !wrapper.children.length) wrapper.remove();
  });
}

/**
 * Makes in-page links (#section-name) find their heading. Published pages give
 * headings ids, but naming rules vary, so a link whose target is missing is matched
 * to the heading with the same text (punctuation ignored, line breaks as spaces).
 * @param {Element} main The container element
 */
function scrollToElement(el) {
  // measure the laid-out position (ignoring reveal transforms, which move
  // not-yet-revealed headings down until they animate in)
  let top = 0;
  for (let node = el; node; node = node.offsetParent) top += node.offsetTop;
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  window.scrollTo({ top: top - margin });
}

function decorateInPageLinks(main) {
  const slug = (text) => text.toLowerCase().trim()
    .replace(/[‘’'"]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  const headingText = (h) => [...h.childNodes]
    .map((n) => (n.nodeName === 'BR' ? ' ' : n.textContent)).join('');
  main.querySelectorAll('a[href^="#"]').forEach((a) => {
    const target = decodeURIComponent(a.getAttribute('href').slice(1));
    if (!target || document.getElementById(target)) return;
    const heading = [...main.querySelectorAll('h1, h2, h3, h4, h5, h6')]
      .find((h) => slug(headingText(h)) === slug(target));
    if (!heading) return;
    if (heading.id) a.setAttribute('href', `#${heading.id}`);
    else heading.id = target;
  });

  main.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    const id = a && decodeURIComponent(a.getAttribute('href').slice(1));
    const el = id && document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    window.history.pushState(null, '', `#${id}`);
    scrollToElement(el);
  });
}

/**
 * Turns authored icon tokens such as ":globe:" into icon spans. Published pages arrive
 * with these already converted, so this only matters for raw content (e.g. local preview).
 * @param {Element} main The container element
 */
function decorateIconTokens(main) {
  // icon names start with a letter, so times like 12:30:45 are left alone
  const token = /:([a-z][a-z0-9]*(?:-[a-z0-9]+)*):/g;
  const hasToken = /:[a-z][a-z0-9]*(?:-[a-z0-9]+)*:/;
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (hasToken.test(node.nodeValue) && !node.parentElement.closest('pre, code')
      ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((node) => {
    const fragment = document.createDocumentFragment();
    let last = 0;
    node.nodeValue.replace(token, (match, name, offset) => {
      fragment.append(node.nodeValue.slice(last, offset));
      const span = document.createElement('span');
      span.className = `icon icon-${name}`;
      fragment.append(span);
      last = offset + match.length;
      return match;
    });
    fragment.append(node.nodeValue.slice(last));
    node.replaceWith(fragment);
  });
}

/**
 * Workspace previews serve pages under /content/; point site links there too so
 * navigation between previewed pages works. Published pages are unaffected.
 * @param {Element} main The container element
 */
function decoratePreviewLinks(main) {
  if (!window.location.pathname.startsWith('/content/')) return;
  main.querySelectorAll('a[href^="/"]').forEach((a) => {
    const href = a.getAttribute('href');
    if (href.startsWith('//') || href.startsWith('/content/')) return;
    a.setAttribute('href', href === '/' ? '/content/index' : `/content${href}`);
  });
}

/**
 * Decorates the main element.
 * @param {Element} main The main element
 */
// eslint-disable-next-line import/prefer-default-export
export function decorateMain(main) {
  decorateIconTokens(main);
  decorateIcons(main);
  decoratePreviewLinks(main);
  buildAutoBlocks(main);
  decorateSections(main);
  decorateSectionMetadata(main);
  decorateInPageLinks(main);
  decorateBlocks(main);
  decorateButtons(main);
}

/**
 * Loads everything needed to get to LCP.
 * @param {Element} doc The container element
 */
async function loadEager(doc) {
  document.documentElement.lang = 'en';
  decorateTemplateAndTheme();
  const main = doc.querySelector('main');
  if (main) {
    decorateMain(main);
    document.body.classList.add('appear');
    await loadSection(main.querySelector('.section'), waitForFirstImage);
  }

  try {
    /* if desktop (proxy for fast connection) or fonts already loaded, load fonts.css */
    if (window.innerWidth >= 900 || sessionStorage.getItem('fonts-loaded')) {
      loadFonts();
    }
  } catch (e) {
    // do nothing
  }
}

/**
 * Loads everything that doesn't need to be delayed.
 * @param {Element} doc The container element
 */
async function loadLazy(doc) {
  loadHeader(doc.querySelector('body > header'));

  const main = doc.querySelector('main');
  const motion = await motionReady;
  motion?.decorateMotion(main);
  await loadSections(main);

  const { hash } = window.location;
  const element = hash ? doc.getElementById(hash.substring(1)) : false;
  if (hash && element) scrollToElement(element);

  loadFooter(doc.querySelector('body > footer'));

  loadCSS(`${window.hlx.codeBasePath}/styles/lazy-styles.css`);
  loadFonts();
}

/**
 * Loads everything that happens a lot later,
 * without impacting the user experience.
 */
function loadDelayed() {
  import('./consent-check.js');
  // load anything that can be postponed to the latest here
}

async function loadPage() {
  await loadEager(document);
  await loadLazy(document);
  loadDelayed();
}

loadPage();
