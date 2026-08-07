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
 * Assigns anchor ids to sections from `id` section-metadata values,
 * so in-page links like /#field-guide resolve after decoration.
 * @param {Element} main The container element
 */
function decorateSectionIds(main) {
  main.querySelectorAll('.section[data-id]').forEach((section) => {
    if (!document.getElementById(section.dataset.id)) {
      section.id = section.dataset.id;
    }
  });
}

/**
 * Returns a stable path for comparing authored and indexed links.
 * @param {string} value A URL or path
 * @returns {string} The normalized pathname
 */
function normalizePath(value) {
  const path = new URL(value, window.location).pathname;
  return path.replace(/\.html$/, '').replace(/\/$/, '') || '/';
}

/**
 * Creates a stable in-page id without coupling guide content to authored ids.
 * @param {string} value Heading text
 * @returns {string} A URL-safe id
 */
function toGuideId(value) {
  return value.toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * Adds route-level guide semantics and a breadcrumb before header loading.
 * @param {HTMLElement} main The main element
 */
function decorateGuidePage(main) {
  if (main !== document.querySelector('main') || !window.location.pathname.startsWith('/guide/')) return;

  document.body.classList.add('guide-page');
  const intro = main.querySelector(':scope > .section');
  const kicker = intro?.querySelector('.default-content-wrapper > p:first-child')?.textContent.trim();
  const chapter = kicker?.match(/Chapter\s+(\d+)/i)?.[1];
  if (chapter) {
    document.body.dataset.chapter = chapter;
    intro.dataset.chapter = chapter;
  }

  const breadcrumb = document.createElement('nav');
  breadcrumb.className = 'guide-breadcrumb';
  breadcrumb.setAttribute('aria-label', 'Breadcrumb');
  breadcrumb.innerHTML = `<ol>
    <li><a href="/">Home</a></li>
    <li><a href="/#field-guide">Field guide</a></li>
    <li aria-current="page">${chapter ? `Chapter ${chapter}` : 'Guide'}</li>
  </ol>`;
  main.prepend(breadcrumb);
}

/**
 * Turns recurring default-content structures into an editorial system while
 * keeping the authored document as ordinary headings, paragraphs, and lists.
 * @param {HTMLElement} main The main element
 */
function decorateGuideContent(main) {
  if (!document.body.classList.contains('guide-page')) return;

  const sections = [...main.querySelectorAll(':scope > .section')];
  sections.slice(1).forEach((section, sectionIndex) => {
    const wrapper = section.querySelector(':scope > .default-content-wrapper');
    if (!wrapper || wrapper.querySelector('.metadata')) return;

    const kicker = wrapper.querySelector(':scope > p:first-child');
    const heading = wrapper.querySelector(':scope > h2');
    if (!heading) return;

    const kickerText = kicker?.textContent.trim().toLowerCase();
    if (kickerText === 'continue') {
      section.classList.add('guide-continuation');
      return;
    }

    section.classList.add('guide-content-section');
    section.dataset.guideTone = ['signal', 'electric', 'ember'][sectionIndex % 3];
    section.style.setProperty('--guide-section-number', `"${String(sectionIndex + 1).padStart(2, '0')}"`);

    const lead = heading.nextElementSibling?.matches('p:not(.button-wrapper)')
      ? heading.nextElementSibling
      : null;
    const sectionHeader = document.createElement('header');
    sectionHeader.className = 'guide-section-header';
    wrapper.prepend(sectionHeader);
    if (kicker) sectionHeader.append(kicker);
    sectionHeader.append(heading);
    if (lead) sectionHeader.append(lead);

    wrapper.querySelectorAll(':scope > ul, :scope > ol').forEach((list) => {
      list.classList.add('guide-content-list');
      list.classList.add(list.matches('ol') ? 'guide-content-list-ordered' : 'guide-content-list-unordered');
      [...list.children].forEach((item, itemIndex) => {
        item.dataset.item = String(itemIndex + 1).padStart(2, '0');
      });
      const note = list.nextElementSibling;
      if (note?.matches('p:not(.button-wrapper)')) note.classList.add('guide-note');
    });

    const subheads = [...wrapper.querySelectorAll(':scope > h3')];
    if (subheads.length) {
      const definitionGrid = document.createElement('div');
      definitionGrid.className = 'guide-definition-grid';
      subheads[0].before(definitionGrid);
      subheads.forEach((subhead) => {
        const definition = document.createElement('section');
        definition.className = 'guide-definition';
        let sibling = subhead.nextElementSibling;
        definition.append(subhead);
        while (sibling?.matches('p:not(.button-wrapper)')) {
          const next = sibling.nextElementSibling;
          definition.append(sibling);
          sibling = next;
        }
        definitionGrid.append(definition);
      });
    }

    wrapper.querySelectorAll(':scope > blockquote').forEach((quote) => quote.classList.add('guide-quote'));
    wrapper.querySelectorAll(':scope > pre').forEach((pre) => pre.classList.add('guide-code'));
  });
}

/**
 * Reads the chapter sequence from the authored global navigation.
 * @param {HTMLElement} header The loaded site header
 * @returns {Array} Chapter records
 */
function getAuthoredChapters(header) {
  return [...header.querySelectorAll('.nav-sections a[href^="/guide/"]')]
    .map((link) => {
      const match = link.textContent.trim().match(/^(\d+)\s*·\s*(.+)$/);
      return match ? {
        path: normalizePath(link.href),
        number: Number.parseInt(match[1], 10),
        label: match[2],
      } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.number - b.number);
}

/**
 * Builds the chapter rail, local table of contents, and previous/next links.
 * @param {HTMLElement} main The main element
 * @param {HTMLElement} header The loaded site header
 */
async function decorateGuideNavigation(main, header) {
  if (!document.body.classList.contains('guide-page')) return;

  const chapters = getAuthoredChapters(header);
  const currentPath = normalizePath(window.location.pathname);
  const currentIndex = chapters.findIndex(({ path }) => path === currentPath);
  if (!chapters.length || currentIndex < 0) return;

  header.querySelectorAll(`a[href="${currentPath}"]`).forEach((link) => {
    link.setAttribute('aria-current', 'page');
  });

  const rail = document.createElement('aside');
  rail.className = 'guide-rail';
  rail.setAttribute('aria-label', 'Guide navigation');
  const railInner = document.createElement('div');
  railInner.className = 'guide-rail-inner';
  rail.append(railInner);

  const chapterNav = document.createElement('details');
  chapterNav.className = 'guide-chapters';
  const desktopNav = window.matchMedia('(min-width: 900px)');
  chapterNav.open = desktopNav.matches;
  desktopNav.addEventListener('change', ({ matches }) => {
    chapterNav.open = matches;
  });
  const summary = document.createElement('summary');
  summary.innerHTML = `<span>Migration path</span><span>${String(currentIndex + 1).padStart(2, '0')} / ${chapters.length}</span>`;
  chapterNav.append(summary);

  const chapterList = document.createElement('ol');
  chapters.forEach(({ path, number, label }, index) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = path;
    link.innerHTML = `<span>${String(number).padStart(2, '0')}</span><span>${label}</span>`;
    if (index === currentIndex) link.setAttribute('aria-current', 'page');
    item.append(link);
    chapterList.append(item);
  });
  chapterNav.append(chapterList);
  railInner.append(chapterNav);

  const headings = [...main.querySelectorAll(':scope > .section:not(:first-of-type) h2')]
    .filter((heading) => !heading.closest('.section:last-of-type'));
  if (headings.length) {
    const toc = document.createElement('nav');
    toc.className = 'guide-toc';
    toc.setAttribute('aria-label', 'On this page');
    const title = document.createElement('p');
    title.textContent = 'On this page';
    const list = document.createElement('ol');
    headings.forEach((heading) => {
      heading.id = heading.id || toGuideId(heading.textContent);
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = `#${heading.id}`;
      link.textContent = heading.textContent;
      item.append(link);
      list.append(item);
    });
    toc.append(title, list);
    railInner.append(toc);
  }

  const intro = main.querySelector(':scope > .section');
  intro.after(rail);

  const pager = document.createElement('nav');
  pager.className = 'guide-pager';
  pager.setAttribute('aria-label', 'Adjacent chapters');
  const previous = chapters[currentIndex - 1];
  const next = chapters[currentIndex + 1];
  if (previous) {
    const link = document.createElement('a');
    link.className = 'guide-pager-previous';
    link.href = previous.path;
    link.innerHTML = `<span>Previous chapter</span><strong>${String(previous.number).padStart(2, '0')} · ${previous.label}</strong>`;
    pager.append(link);
  }
  if (next) {
    const link = document.createElement('a');
    link.className = 'guide-pager-next';
    link.href = next.path;
    link.innerHTML = `<span>Next chapter</span><strong>${String(next.number).padStart(2, '0')} · ${next.label}</strong>`;
    pager.append(link);
  }
  main.append(pager);

  // The rail is an absolute zero-cost track; size it so the sticky inner
  // column stops with the chapter content instead of riding into the dark
  // continuation section and footer.
  const railStop = main.querySelector(':scope > .section.guide-continuation') || pager;
  const sizeRailTrack = () => {
    const limit = railStop.getBoundingClientRect().top - rail.getBoundingClientRect().top;
    rail.style.setProperty('--rail-track-size', `${Math.max(0, Math.round(limit))}px`);
  };
  new ResizeObserver(sizeRailTrack).observe(main);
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
 * Decorates the main element.
 * @param {Element} main The main element
 */
// eslint-disable-next-line import/prefer-default-export
export function decorateMain(main) {
  decorateIcons(main);
  buildAutoBlocks(main);
  decorateSections(main);
  decorateSectionIds(main);
  decorateBlocks(main);
  decorateButtons(main);
  decorateGuidePage(main);
  decorateGuideContent(main);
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
    if (document.body.classList.contains('guide-page')) {
      await loadCSS(`${window.hlx.codeBasePath}/styles/guide.css`);
    }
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
  const header = doc.querySelector('body > header');
  await loadHeader(header);

  const main = doc.querySelector('main');
  await loadSections(main);
  await decorateGuideNavigation(main, header);

  const { hash } = window.location;
  const element = hash ? doc.getElementById(hash.substring(1)) : false;
  if (hash && element) element.scrollIntoView();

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
