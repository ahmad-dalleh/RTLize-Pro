/**
 * RTLize Pro content script entry. Bundled into extension/content.js by
 * `npm run build:extension`; edit this file and src/utils/rtlUtils.ts, not the bundle.
 *
 * Everything is opt-in per site or per page from the popup:
 * - Auto-fix: flips each mostly-Arabic block to RTL (never the whole page).
 * - Manual RTL / LTR: elements the user picked with the element picker.
 * - Font change: swaps the font (and size) used for Arabic-script text only.
 */
import { applyLTR, applyRTL, hasArabic, RTL_MARKER, runRTLFix } from '../../src/utils/rtlUtils';

type SelectorMap = Record<string, string[]>;

interface Settings {
  enabledDomains: string[];
  manualSelectors: SelectorMap;
  manualLtrSelectors: SelectorMap;
  arabicFont: string;
  arabicSize: number;
  enabledFontDomains: string[];
}

const SETTING_KEYS: (keyof Settings)[] = [
  'enabledDomains',
  'manualSelectors',
  'manualLtrSelectors',
  'arabicFont',
  'arabicSize',
  'enabledFontDomains',
];

const FONT_FAMILY = 'RTLizeArabicFont';
const ORIGINAL_FONT_ATTR = 'data-original-font-family';
const STYLE_ID = 'rtlize-dynamic-styles';
const FONT_CSS_PREFIX = 'https://fonts.googleapis.com/css2?';
/** Same blocks as ARABIC_CHARS in rtlUtils.ts, in CSS unicode-range syntax. */
const ARABIC_UNICODE_RANGE = 'U+0600-06FF, U+0750-077F, U+0870-089F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFC';
const FONT_SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'TEMPLATE']);

/** Debounce for DOM changes, plus a cap so pages that never stop changing still get fixed. */
const DEBOUNCE_MS = 500;
const MAX_WAIT_MS = 2000;

const contextValid = () => Boolean(chrome.runtime?.id);

const domain = () => window.location.hostname;
const pagePath = () => domain() + window.location.pathname + window.location.search;
const enabledHere = (list: string[]) => list.includes(domain()) || list.includes(pagePath());
const selectorsHere = (map: SelectorMap) => [
  ...(Array.isArray(map[domain()]) ? map[domain()] : []),
  ...(Array.isArray(map[pagePath()]) ? map[pagePath()] : []),
];

/** True if any setting is for this site or for a page on it, not only for the page open now. */
const usedOnThisSite = (keys: string[]) => keys.some((key) => key === domain() || key.startsWith(`${domain()}/`));

// State shared by the run loop, the element picker and popup messages.
let stopped = false;
let fontEnabled = false;
let fontsApplied = false;
let currentArabicFont = 'default';
let currentArabicSize = 100;
const fontCssCache: Record<string, string> = {};

// --- Unique CSS selector for picked elements ---
function getUniqueSelector(start: Element): string {
  const path: string[] = [];
  let el: Element | null = start;
  while (el && el.nodeType === Node.ELEMENT_NODE) {
    let selector = el.nodeName.toLowerCase();
    if (el.id) {
      path.unshift(`${selector}#${CSS.escape(el.id)}`);
      break;
    }
    let nth = 1;
    for (let sib = el.previousElementSibling; sib; sib = sib.previousElementSibling) {
      if (sib.nodeName.toLowerCase() === selector) nth++;
    }
    if (nth !== 1) selector += `:nth-of-type(${nth})`;
    path.unshift(selector);
    el = el.parentElement;
  }
  return path.join(' > ');
}

// --- Arabic font ---
const forEachArabicTextParent = (root: Node, fn: (parent: HTMLElement) => void) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent || FONT_SKIP_TAGS.has(parent.tagName.toUpperCase())) continue;
    if (!node.textContent || !hasArabic(node.textContent)) continue;
    try {
      fn(parent);
    } catch {
      // Ignore one bad node and keep walking.
    }
  }
};

const applyFontFamilyToAllArabic = (root: Node | null) => {
  if (!root) return;
  fontsApplied = true;
  forEachArabicTextParent(root, (parent) => {
    // Already done on an earlier run: skip the costly getComputedStyle call.
    if (parent.hasAttribute(ORIGINAL_FONT_ATTR)) return;
    const inline = parent.style.fontFamily;
    if (inline.includes(FONT_FAMILY)) return;
    const original = inline || window.getComputedStyle(parent).fontFamily;
    parent.setAttribute(ORIGINAL_FONT_ATTR, inline);
    parent.style.fontFamily = original ? `'${FONT_FAMILY}', ${original}` : `'${FONT_FAMILY}'`;
  });
};

const revertFontFamilyFromAllArabic = () => {
  document.querySelectorAll<HTMLElement>(`[${ORIGINAL_FONT_ATTR}]`).forEach((el) => {
    const original = el.getAttribute(ORIGINAL_FONT_ATTR);
    if (original) el.style.fontFamily = original;
    else el.style.removeProperty('font-family');
    el.removeAttribute(ORIGINAL_FONT_ATTR);
  });
  document.getElementById(STYLE_ID)?.remove();
  fontsApplied = false;
};

const localFontFace = (fontName: string | null, sizeAdjust: string) => {
  const locals = ['Segoe UI Arab', 'Segoe UI', 'Arial', 'Tahoma'];
  if (fontName) locals.unshift(fontName.replace(/['\\]/g, ''));
  return `
    @font-face {
      font-family: '${FONT_FAMILY}';
      src: ${locals.map((f) => `local('${f}')`).join(', ')};
      unicode-range: ${ARABIC_UNICODE_RANGE};
      size-adjust: ${sizeAdjust};
    }
  `;
};

// Regular and bold. Google Fonts returns only the weights a font has, so this
// also works for single-weight fonts.
const buildGoogleFontUrl = (fontName: string) =>
  `${FONT_CSS_PREFIX}family=${fontName.trim().replace(/\s+/g, '+')}:wght@400;700&display=swap`;

/** True if a unicode-range value (e.g. "U+0600-06FF, U+200C") covers Arabic letters. */
const rangeCoversArabic = (range: string) =>
  range.split(',').some((part) => {
    const m = part.trim().match(/^U\+([0-9A-F?]+)(?:-([0-9A-F]+))?$/i);
    if (!m) return false;
    const lo = parseInt(m[1].replace(/\?/g, '0'), 16);
    const hi = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, 'F'), 16);
    return lo <= 0x0627 && 0x0627 <= hi; // ARABIC LETTER ALEF
  });

/** Rewrites a Google Fonts stylesheet so it only applies to Arabic-script characters. */
const processFontCss = (cssText: string, sizeAdjust: string) => {
  const css = cssText.replace(/font-family\s*:\s*[^;]+;/gi, `font-family: '${FONT_FAMILY}';`);
  const lower = css.toLowerCase().replace(/\s+/g, '');
  const hasBold = ['font-weight:700', 'font-weight:bold', 'font-weight:600', 'font-weight:800'].some((d) =>
    lower.includes(d),
  );
  const hasRegular =
    lower.includes('font-weight:400') || lower.includes('font-weight:normal') || !lower.includes('font-weight:');

  const withWeight = (content: string, weight: number) =>
    /font-weight\s*:/i.test(content)
      ? content.replace(/font-weight\s*:[^;]+;/gi, `font-weight: ${weight};`)
      : `${content}  font-weight: ${weight};\n`;

  const hasArabicSubset = [...css.matchAll(/unicode-range\s*:([^;]+);/gi)].some((m) => rangeCoversArabic(m[1]));

  let processed = '';
  let index = 0;
  while ((index = css.indexOf('@font-face', index)) !== -1) {
    const start = css.indexOf('{', index);
    if (start === -1) break;
    const end = css.indexOf('}', start);
    if (end === -1) break;

    let content = css.substring(start + 1, end);
    index = end + 1;
    // Google Fonts splits a font into subsets (arabic, latin, ...). Only the
    // Arabic subset is useful here, so skip the others when one exists.
    const range = content.match(/unicode-range\s*:([^;]+);/i)?.[1];
    if (hasArabicSubset && range && !rangeCoversArabic(range)) continue;
    content = content.replace(/unicode-range\s*:[^;]+;/gi, '').replace(/size-adjust\s*:[^;]+;/gi, '');
    content += `\n  unicode-range: ${ARABIC_UNICODE_RANGE};\n  size-adjust: ${sizeAdjust};\n`;
    processed += `@font-face {${content}}\n`;

    // Single-weight fonts: reuse the face for bold so the browser doesn't fake it.
    if (!hasBold) processed += `@font-face {${withWeight(content, 700)}}\n`;
    // Bold-only fonts: reuse the face for regular text too.
    if (!hasRegular) processed += `@font-face {${withWeight(content, 400)}}\n`;
  }
  return processed || css;
};

const updateDynamicStyles = (fontName: string, sizePercent: number) => {
  currentArabicFont = fontName || 'default';
  currentArabicSize = sizePercent || 100;
  const sizeAdjust = `${currentArabicSize}%`;

  let styleEl = document.getElementById(STYLE_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    (document.head || document.documentElement).appendChild(styleEl);
  }
  const root = document.body || document.documentElement;

  if (currentArabicFont === 'default') {
    styleEl.textContent = localFontFace(null, sizeAdjust);
    applyFontFamilyToAllArabic(root);
    return;
  }

  const cacheKey = `${currentArabicFont}-${currentArabicSize}`;
  if (fontCssCache[cacheKey]) {
    styleEl.textContent = fontCssCache[cacheKey];
    applyFontFamilyToAllArabic(root);
    return;
  }

  // Local fallback right away, then swap in the web font once it's fetched.
  styleEl.textContent = localFontFace(currentArabicFont, sizeAdjust);
  applyFontFamilyToAllArabic(root);

  const requestedKey = cacheKey;
  try {
    // background.js fetches the stylesheet, which avoids page CORS/CSP limits.
    chrome.runtime.sendMessage(
      { action: 'FETCH_FONT_CSS', url: buildGoogleFontUrl(currentArabicFont) },
      (response?: { success: boolean; cssText?: string; error?: string }) => {
        if (!contextValid()) return;
        if (response?.success && response.cssText) {
          const css = processFontCss(response.cssText, sizeAdjust);
          fontCssCache[requestedKey] = css;
          // Ignore late responses for a font the user has already switched away from.
          if (!fontEnabled || `${currentArabicFont}-${currentArabicSize}` !== requestedKey) return;
          const el = document.getElementById(STYLE_ID);
          if (el) el.textContent = css;
        } else if (response) {
          console.warn('RTLize Pro: Background font fetch failed. Using local fallback.', response.error);
        }
      },
    );
  } catch (e) {
    console.warn('RTLize Pro: Failed to start background font fetch.', e);
  }
};

// --- Direction ---
const applyManual = (selectors: string[], apply: (el: HTMLElement) => void) => {
  selectors.forEach((sel) => {
    try {
      document.querySelectorAll<HTMLElement>(sel).forEach(apply);
    } catch {
      // Ignore selectors that are no longer valid.
    }
  });
};

const forceRTL = (el: HTMLElement) => {
  // Manual picks win over an earlier LTR pick or an author-set dir.
  el.removeAttribute(RTL_MARKER);
  applyRTL(el);
};

// --- Main run ---
const run = () => {
  if (!contextValid()) {
    observer.disconnect();
    return;
  }

  chrome.storage.local.get(SETTING_KEYS, (result) => {
    if (stopped || !contextValid()) return;
    const s = result as Partial<Settings>;
    const root = document.body || document.documentElement;
    if (!root) return;

    const autoEnabled = enabledHere(s.enabledDomains ?? []);
    const rtlSelectors = selectorsHere(s.manualSelectors ?? {});
    const ltrSelectors = selectorsHere(s.manualLtrSelectors ?? {});
    fontEnabled = enabledHere(s.enabledFontDomains ?? []);

    if (fontEnabled) {
      const font = s.arabicFont || 'default';
      const size = s.arabicSize || 100;
      if (!document.getElementById(STYLE_ID) || font !== currentArabicFont || size !== currentArabicSize) {
        updateDynamicStyles(font, size);
      }
    } else if (fontsApplied) {
      revertFontFamilyFromAllArabic();
    }

    // 1. Manual LTR first, so auto-fix leaves those areas alone.
    applyManual(ltrSelectors, applyLTR);
    // 2. Manual RTL picks.
    applyManual(rtlSelectors, forceRTL);
    // 3. Auto-fix: one block at a time, never the whole page.
    if (autoEnabled) {
      const flipped = runRTLFix(root);
      if (flipped.length > 0) console.log(`RTLize Pro: ${flipped.length} Arabic block(s) set to RTL`);
    }
    // 4. Font for all Arabic text (only touches nodes not done on an earlier run).
    if (fontEnabled) applyFontFamilyToAllArabic(root);

    // Nothing is on for this site: stop watching the page. Settings for another page
    // of the site count too, because chat apps move between pages without a reload.
    const siteKeys = [
      ...(s.enabledDomains ?? []),
      ...(s.enabledFontDomains ?? []),
      ...Object.keys(s.manualSelectors ?? {}),
      ...Object.keys(s.manualLtrSelectors ?? {}),
    ];
    if (usedOnThisSite(siteKeys)) startObserver();
    else stopObserver();
  });
};

// --- Element picker ---
let isSelecting = false;
let hoveredEl: HTMLElement | null = null;
let lastTargetKey: string | null = null;
let selectionMode: 'rtl' | 'ltr' = 'rtl';
const savedOutline = new WeakMap<HTMLElement, { outline: string; cursor: string }>();

const clearHover = () => {
  if (!hoveredEl) return;
  const saved = savedOutline.get(hoveredEl);
  hoveredEl.style.outline = saved?.outline ?? '';
  hoveredEl.style.cursor = saved?.cursor ?? '';
  savedOutline.delete(hoveredEl);
  hoveredEl = null;
};

const onMouseMove = (e: MouseEvent) => {
  if (!isSelecting || !(e.target instanceof HTMLElement) || hoveredEl === e.target) return;
  clearHover();
  hoveredEl = e.target;
  savedOutline.set(hoveredEl, { outline: hoveredEl.style.outline, cursor: hoveredEl.style.cursor });
  hoveredEl.style.outline = selectionMode === 'ltr' ? '3px solid #059669' : '3px solid #2563eb';
  hoveredEl.style.cursor = 'crosshair';
};

const onKeyDown = (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    stopSelection();
    console.log('RTLize Pro: Selection cancelled by user.');
  }
};

const onClick = (e: MouseEvent) => {
  if (!isSelecting || !(e.target instanceof HTMLElement)) return;
  e.preventDefault();
  e.stopPropagation();

  const target = e.target;
  const isLtr = selectionMode === 'ltr';
  // Read the outline-free state before building the selector.
  clearHover();
  const selector = getUniqueSelector(target);
  const targetKey = lastTargetKey || domain();
  const storageKey = isLtr ? 'manualLtrSelectors' : 'manualSelectors';
  stopSelection();

  chrome.storage.local.get([storageKey], (res) => {
    const selectors = (res[storageKey] as SelectorMap | undefined) ?? {};
    const list = Array.isArray(selectors[targetKey]) ? selectors[targetKey] : [];
    if (!list.includes(selector)) list.push(selector);
    selectors[targetKey] = list;

    chrome.storage.local.set({ [storageKey]: selectors }, () => {
      console.log(`RTLize Pro: Saved manual ${isLtr ? 'LTR' : 'RTL'} selector for ${targetKey}:`, selector);
      if (isLtr) {
        applyLTR(target);
      } else {
        forceRTL(target);
        if (fontEnabled) applyFontFamilyToAllArabic(target);
      }
      startObserver();
    });
  });
};

function stopSelection() {
  isSelecting = false;
  lastTargetKey = null;
  clearHover();
  document.removeEventListener('mousemove', onMouseMove, true);
  document.removeEventListener('click', onClick, true);
  document.removeEventListener('keydown', onKeyDown, true);
}

const startSelection = (targetKey: string, mode: 'rtl' | 'ltr') => {
  stopSelection();
  isSelecting = true;
  selectionMode = mode;
  lastTargetKey = targetKey;
  document.addEventListener('mousemove', onMouseMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKeyDown, true);
  console.log(`RTLize Pro: ${mode.toUpperCase()} selection mode on for ${targetKey}. Click an element or press Esc.`);
};

// --- Messages from the popup ---
const onPopupMessage = (msg: any) => {
  if (!contextValid()) return;
  if (msg.action === 'START_SELECTION') {
    startSelection(msg.targetKey, 'rtl');
  } else if (msg.action === 'START_SELECTION_LTR') {
    startSelection(msg.targetKey, 'ltr');
  } else if (msg.action === 'UPDATE_ARABIC_STYLE') {
    if (fontEnabled) updateDynamicStyles(msg.arabicFont, msg.arabicSize);
  }
};
chrome.runtime.onMessage.addListener(onPopupMessage);

// --- Watch for dynamic content (Ajax/SPA) ---
let debounceTimer: ReturnType<typeof setTimeout> | undefined;
let firstPendingAt = 0;
let observing = false;

const scheduleRun = () => {
  const now = Date.now();
  if (!firstPendingAt) firstPendingAt = now;
  clearTimeout(debounceTimer);
  const wait = Math.max(0, Math.min(DEBOUNCE_MS, firstPendingAt + MAX_WAIT_MS - now));
  debounceTimer = setTimeout(() => {
    firstPendingAt = 0;
    run();
  }, wait);
};

const observer = new MutationObserver(() => {
  if (!contextValid()) {
    observer.disconnect();
    return;
  }
  scheduleRun();
});

function startObserver() {
  const target = document.body || document.documentElement;
  if (observing || !target) return;
  try {
    observer.observe(target, { childList: true, subtree: true, characterData: true });
    observing = true;
  } catch (e) {
    console.warn('RTLize Pro: Could not attach MutationObserver:', e);
  }
}

function stopObserver() {
  if (!observing) return;
  observer.disconnect();
  clearTimeout(debounceTimer);
  firstPendingAt = 0;
  observing = false;
}

// --- One live copy per page ---
// After an update, background.js runs this script again in tabs that are already
// open. The newest copy takes over and switches off any earlier one.
const instance = globalThis as { __rtlizeStop?: () => void };
instance.__rtlizeStop?.();
instance.__rtlizeStop = () => {
  stopped = true;
  stopObserver();
  stopSelection();
  document.removeEventListener('DOMContentLoaded', run);
  try {
    chrome.runtime.onMessage.removeListener(onPopupMessage);
  } catch {
    // This copy belongs to a version that has been replaced.
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', run);
} else {
  run();
}
