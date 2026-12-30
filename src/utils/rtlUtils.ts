/**
 * Core RTL detection and fixing logic.
 *
 * This file is the single source of truth: the demo app imports it directly,
 * and `npm run build:extension` bundles it into `extension/content.js`.
 *
 * Instead of flipping the nearest common ancestor of every Arabic text node
 * (which on a real page is often <body>, flipping the whole layout), each
 * Arabic text node flips only its own nearest block-level container, and only
 * when that block is mostly Arabic.
 */

/**
 * Arabic-script ranges, covering Arabic, Persian and Urdu (Hebrew is deliberately excluded):
 * - U+0600-06FF  Arabic (incl. most Persian/Urdu letters such as pe, che, gaf, tteh, ddal, bari ye)
 * - U+0750-077F  Arabic Supplement
 * - U+0870-089F  Arabic Extended-B
 * - U+08A0-08FF  Arabic Extended-A
 * - U+FB50-FDFF  Arabic Presentation Forms-A, minus the U+FDD0-FDEF non-characters
 * - U+FE70-FEFC  Arabic Presentation Forms-B, excluding U+FEFF (the BOM)
 */
const ARABIC_CHARS = '\u0600-\u06FF\u0750-\u077F\u0870-\u089F\u08A0-\u08FF\uFB50-\uFDCF\uFDF0-\uFDFF\uFE70-\uFEFC';

/** Regex to detect Arabic-script characters (Arabic, Persian, Urdu). */
export const ARABIC_REGEX = new RegExp(`[${ARABIC_CHARS}]`);

const ARABIC_LETTERS_GLOBAL = new RegExp(`[${ARABIC_CHARS}]`, 'g');
const LATIN_LETTERS_GLOBAL = /[A-Za-zÀ-ɏ]/g;
const HAS_LATIN = /[A-Za-zÀ-ɏ]/;

/**
 * Web addresses are not words: a long link (common in AI answers with sources)
 * would otherwise outweigh the Arabic sentence around it.
 */
const URL_GLOBAL = /(?:https?:\/\/|www\.)\S+/gi;
const withoutUrls = (text: string): string => text.replace(URL_GLOBAL, ' ');

/**
 * Inline code (gene names, variable names, commands) is not prose: an Arabic
 * sentence that quotes `FBXW7 R465C` is still Arabic. Code blocks (<pre>) are
 * judged normally, so a block of English code never flips.
 */
// AI Studio draws inline code as <span class="inline-code">, not <code>.
const INLINE_CODE_SELECTOR = 'code, kbd, samp, var, tt, .inline-code';
const isInlineCode = (el: Element): boolean => {
  const code = el.closest(INLINE_CODE_SELECTOR);
  return Boolean(code && !code.closest('pre'));
};

/** Marker attribute set on every element this tool flips. */
export const RTL_MARKER = 'data-rtlfree';

/** Elements whose text is never rendered as page content. */
const IGNORED_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG']);

/** Containers that are never flipped, because flipping them flips the whole page. */
const PAGE_ROOTS = new Set(['HTML', 'BODY', 'HEAD']);

/** Used when computed styles are unavailable (e.g. detached nodes). */
const BLOCK_TAGS = new Set([
  'ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'DD', 'DETAILS', 'DIALOG', 'DIV', 'DL', 'DT',
  'FIELDSET', 'FIGCAPTION', 'FIGURE', 'FOOTER', 'FORM', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'HEADER', 'HGROUP', 'LI', 'MAIN', 'NAV', 'OL', 'P', 'PRE', 'SECTION', 'SUMMARY', 'TABLE',
  'TD', 'TH', 'UL', 'BODY', 'HTML',
]);

/** Checks if a string contains Arabic characters. */
export const hasArabic = (text: string): boolean => ARABIC_REGEX.test(text);

/** Whole words (any script), keeping apostrophes and the Persian zero-width non-joiner inside a word. */
const WORDS_GLOBAL = /\p{L}[\p{L}\p{M}'’\u200C]*/gu;

/**
 * True for text that opens with an Arabic word and quotes long English terms:
 * "ميزة الـ Hotwords / Context Biasing داخل TinyASR نفسه". English terms are long
 * and Arabic words short, so counting letters alone would call it English. At
 * least two Arabic words, and one for every two Latin words, are needed, so
 * "سلام is the Arabic word for peace" stays English.
 */
const isArabicWithLatinTerms = (text: string): boolean => {
  const words = text.match(WORDS_GLOBAL) ?? [];
  if (words.length === 0 || !hasArabic(words[0])) return false;
  const arabic = words.filter(hasArabic).length;
  const latin = words.filter((word) => HAS_LATIN.test(word)).length;
  return arabic >= 2 && arabic * 2 >= latin;
};

/**
 * True when Arabic letters are at least as common as Latin letters, or when an
 * Arabic sentence quotes long English terms. A mostly English paragraph that
 * quotes an Arabic word keeps its direction.
 */
export const isMostlyArabic = (text: string): boolean => {
  const arabic = text.match(ARABIC_LETTERS_GLOBAL)?.length ?? 0;
  if (arabic === 0) return false;
  const prose = withoutUrls(text);
  const latin = prose.match(LATIN_LETTERS_GLOBAL)?.length ?? 0;
  return arabic >= latin || isArabicWithLatinTerms(prose);
};

/** True for elements laid out as blocks (anything that is not inline-level). */
export const isBlockElement = (el: Element): boolean => {
  const view = el.ownerDocument?.defaultView;
  const display = view && el.isConnected ? view.getComputedStyle(el).display : '';
  if (display) {
    return !display.startsWith('inline') && display !== 'contents' && display !== 'none';
  }
  return BLOCK_TAGS.has(el.tagName.toUpperCase());
};

const resolveRoot = (root: Element | Document): Element | null =>
  root.nodeType === 9 ? (root as Document).body : (root as Element);

const isIgnored = (el: Element | null, stopAt: Element): boolean => {
  for (let curr = el; curr; curr = curr.parentElement) {
    if (IGNORED_TAGS.has(curr.tagName.toUpperCase())) return true;
    if (curr === stopAt) break;
  }
  return false;
};

/** The text of `el` that counts when judging its language: no inline code, scripts or styles. */
export const proseText = (el: Element): string => {
  let text = '';
  const walker = el.ownerDocument!.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent || isIgnored(parent, el) || isInlineCode(parent)) continue;
    text += node.textContent ?? '';
  }
  return text;
};

/** Finds all elements that directly contain Arabic text nodes. */
export const findArabicElements = (root: Element | Document = document): HTMLElement[] => {
  const scope = resolveRoot(root);
  if (!scope) return [];
  const found = new Set<HTMLElement>();
  const walker = scope.ownerDocument!.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (parent && node.textContent && hasArabic(node.textContent) && !isIgnored(parent, scope)) {
      found.add(parent);
    }
  }
  return [...found];
};

/**
 * Returns the nearest block-level ancestor (or the element itself), never going
 * above `root` and never returning <html>, <head> or <body>.
 */
export const findBlockContainer = (el: Element, root?: Element | null): HTMLElement | null => {
  for (let curr: Element | null = el; curr; curr = curr.parentElement) {
    if (PAGE_ROOTS.has(curr.tagName.toUpperCase())) return null;
    if (isBlockElement(curr)) return curr as HTMLElement;
    if (curr === root) return null;
  }
  return null;
};

/**
 * Finds the block containers that should be flipped: one per Arabic text
 * location, deduplicated, skipping blocks that are mostly non-Arabic, blocks
 * whose author already set an explicit `dir`, and blocks inside an element the
 * user forced to LTR (see `applyLTR`).
 */
export const findRTLContainers = (root: Element | Document = document): HTMLElement[] => {
  const scope = resolveRoot(root);
  const containers = new Set<HTMLElement>();
  for (const el of findArabicElements(root)) {
    const block = findBlockContainer(el, scope);
    if (!block || containers.has(block)) continue;
    if (block.hasAttribute('dir') && block.getAttribute(RTL_MARKER) !== 'rtl') continue;
    // Never flip anything inside an area the user explicitly set to LTR.
    if (block.closest(`[${RTL_MARKER}="ltr"]`)) continue;
    if (!isMostlyArabic(proseText(block))) continue;
    containers.add(block);
  }
  return [...containers];
};

/** Applies the RTL attributes and styles to an element. Returns false if already applied. */
export const applyRTL = (element: HTMLElement): boolean => {
  if (element.getAttribute(RTL_MARKER) === 'rtl') return false;
  element.setAttribute('dir', 'rtl');
  element.setAttribute(RTL_MARKER, 'rtl');
  element.style.direction = 'rtl';
  element.style.textAlign = 'right';
  return true;
};

/** Forces an element (and the blocks inside it) to stay left-to-right. */
export const applyLTR = (element: HTMLElement): void => {
  element.setAttribute('dir', 'ltr');
  element.setAttribute(RTL_MARKER, 'ltr');
  element.style.direction = 'ltr';
  element.style.textAlign = 'left';
};

const LIST_TAGS = new Set(['UL', 'OL', 'MENU']);
const LIST_SELECTOR = 'ul, ol, menu';

/** Set on list items whose bullet we moved inside the item (see `runRTLFix`). */
const MARKER_INSIDE_ATTR = 'data-rtlfree-marker';

/** True when the page author did not set `dir` and the user did not force the area to LTR. */
const canFlip = (el: Element): boolean =>
  !(el.hasAttribute('dir') && el.getAttribute(RTL_MARKER) !== 'rtl') && !el.closest(`[${RTL_MARKER}="ltr"]`);

const isRTLList = (list: Element | null): boolean =>
  Boolean(list && (list.getAttribute(RTL_MARKER) === 'rtl' || list.getAttribute('dir')?.toLowerCase() === 'rtl'));

/** The items that belong to `list` itself (not to a list nested inside it), even when wrapped in other elements. */
const ownItems = (list: Element): Element[] =>
  [...list.querySelectorAll('li')].filter((li) => li.parentElement?.closest(LIST_SELECTOR) === list);

/**
 * A list is Arabic when at least as many of its items are mostly Arabic as are
 * mostly Latin. Each item is judged on its own text, without the lists nested
 * in it, so one long English line or link can't outvote the other items.
 */
export const isMostlyArabicList = (list: Element): boolean => {
  const texts = new Map<Element, string>();
  for (const li of ownItems(list)) texts.set(li, '');
  const walker = list.ownerDocument!.createTreeWalker(list, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent || isIgnored(parent, list) || isInlineCode(parent) || parent.closest(LIST_SELECTOR) !== list) continue;
    const item = parent.closest('li');
    if (item && texts.has(item)) texts.set(item, texts.get(item) + (node.textContent ?? ''));
  }
  let arabic = 0;
  let latin = 0;
  for (const text of texts.values()) {
    if (isMostlyArabic(text)) arabic++;
    else if (HAS_LATIN.test(withoutUrls(text))) latin++;
  }
  return arabic > 0 && arabic >= latin;
};

/**
 * Bullets and numbers are drawn on the side the list (<ul>/<ol>) starts on, and
 * the list's indent is on that side too. Flipping only the text inside an item
 * leaves them on the left, so every mostly-Arabic list that holds a flipped
 * block is flipped as well. Nested lists are checked one by one, so an Arabic
 * list inside an English one (or the other way round) keeps its own side.
 */
export const findRTLLists = (blocks: Element[], root: Element | Document = document): HTMLElement[] => {
  const scope = resolveRoot(root);
  const lists = new Set<HTMLElement>();
  const checked = new Set<Element>();
  for (const block of blocks) {
    for (let curr: Element | null = block; curr; curr = curr.parentElement) {
      if (PAGE_ROOTS.has(curr.tagName.toUpperCase())) break;
      if (LIST_TAGS.has(curr.tagName.toUpperCase()) && !checked.has(curr)) {
        checked.add(curr);
        if (canFlip(curr) && isMostlyArabicList(curr)) lists.add(curr as HTMLElement);
      }
      if (curr === scope) break;
    }
  }
  return [...lists];
};

/**
 * Flips every Arabic block under `root`, and the lists around them. Returns the
 * elements that are RTL after the run (including ones flipped by an earlier run).
 */
export const runRTLFix = (root: Element | Document = document): HTMLElement[] => {
  const containers = findRTLContainers(root);
  const lists = findRTLLists(containers, root);
  containers.forEach(applyRTL);
  for (const list of lists) {
    applyRTL(list);
    // The list is RTL now, so bullets moved inside an item earlier can go back outside.
    list.querySelectorAll<HTMLElement>(`li[${MARKER_INSIDE_ATTR}]`).forEach((li) => {
      if (li.parentElement?.closest(LIST_SELECTOR) !== list) return;
      li.style.removeProperty('list-style-position');
      li.removeAttribute(MARKER_INSIDE_ATTR);
    });
  }
  // An Arabic item in a list that stays left-to-right: its bullet would end up
  // outside the list on the right, so draw it inside the item, next to the text.
  for (const block of containers) {
    if (block.tagName.toUpperCase() !== 'LI' || block.hasAttribute(MARKER_INSIDE_ATTR)) continue;
    if (isRTLList(block.parentElement?.closest(LIST_SELECTOR) ?? null)) continue;
    block.style.listStylePosition = 'inside';
    block.setAttribute(MARKER_INSIDE_ATTR, 'inside');
  }
  return [...containers, ...lists];
};
