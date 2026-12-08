/**
 * Utility functions for detecting and fixing RTL text alignment.
 */

/**
 * Regex matching any character from a right-to-left script we handle:
 * - U+0590-05FF   Hebrew
 * - U+0600-06FF   Arabic (incl. most Persian/Urdu letters: پ چ ژ گ ی ٹ ڈ ڑ ں ے)
 * - U+0750-077F   Arabic Supplement
 * - U+0870-089F   Arabic Extended-B
 * - U+08A0-08FF   Arabic Extended-A
 * - U+FB1D-FB4F   Hebrew presentation forms
 * - U+FB50-FDFF   Arabic Presentation Forms-A (minus non-characters U+FDD0-FDEF)
 * - U+FE70-FEFC   Arabic Presentation Forms-B (excludes U+FEFF, the BOM)
 *
 * Keep in sync with extension/content.js and the snippet in src/App.tsx
 * (a test checks this).
 */
export const RTL_REGEX = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u0870-\u089F\u08A0-\u08FF\uFB1D-\uFB4F\uFB50-\uFDCF\uFDF0-\uFDFF\uFE70-\uFEFC]/;

/** @deprecated Use RTL_REGEX. Kept for backwards compatibility. */
export const ARABIC_REGEX = RTL_REGEX;

/**
 * Checks if a string contains characters from a right-to-left script
 * (Arabic, Persian, Urdu, Hebrew).
 */
export const hasRTL = (text: string): boolean => {
  return RTL_REGEX.test(text);
};

/** @deprecated Use hasRTL. */
export const hasArabic = hasRTL;

/**
 * Finds all elements that contain RTL text nodes.
 */
export const findRTLElements = (root: HTMLElement | Document = document): HTMLElement[] => {
  const rtlElements: HTMLElement[] = [];
  const walker = document.createTreeWalker(
    root instanceof Document ? root.body : root,
    NodeFilter.SHOW_TEXT,
    null
  );

  let node;
  while ((node = walker.nextNode())) {
    if (node.textContent && hasRTL(node.textContent)) {
      const parent = node.parentElement;
      if (parent && !rtlElements.includes(parent)) {
        rtlElements.push(parent);
      }
    }
  }
  return rtlElements;
};

/** @deprecated Use findRTLElements. */
export const findArabicElements = findRTLElements;

/**
 * Finds the nearest common ancestor of a list of elements.
 */
export const findCommonAncestor = (elements: HTMLElement[]): HTMLElement | null => {
  if (elements.length === 0) return null;
  if (elements.length === 1) return elements[0];

  const getParents = (el: HTMLElement): HTMLElement[] => {
    const parents: HTMLElement[] = [];
    let curr: HTMLElement | null = el;
    while (curr) {
      parents.push(curr);
      curr = curr.parentElement;
    }
    return parents;
  };

  const parentsList = elements.map(getParents);
  let common: HTMLElement | null = null;
  
  // Start with the parents of the first element
  const firstElParents = parentsList[0];
  
  for (const parent of firstElParents) {
    const isCommon = parentsList.every(list => list.includes(parent));
    if (isCommon) {
      common = parent;
      break;
    }
  }

  return common;
};

/**
 * Applies the RTL attributes and styles to an element.
 */
export const applyRTL = (element: HTMLElement) => {
  element.setAttribute('dir', 'rtl');
  element.setAttribute('data-rtlfree', 'rtl');
  element.style.direction = 'rtl';
  element.style.textAlign = 'right';
};

/**
 * The core script logic as a single function.
 */
export const runRTLFix = (root: HTMLElement | Document = document) => {
  const elements = findRTLElements(root);
  if (elements.length === 0) return null;
  
  const parent = findCommonAncestor(elements);
  if (parent) {
    applyRTL(parent);
    return parent;
  }
  return null;
};
