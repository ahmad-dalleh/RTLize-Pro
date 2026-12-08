(function() {
  const ARABIC_REGEX = /[\u0600-\u06FF]/;
  let isSelecting = false;
  let hoveredEl = null;
  let lastTargetKey = null; // Key where manual selection will be saved

  // Cache active font settings for fast synchronous style calculation
  let currentArabicFont = 'default';
  let currentArabicSize = 100;

  // --- Helper: Generate Unique CSS Selector ---
  function getUniqueSelector(el) {
    if (!(el instanceof Element)) return;
    const path = [];
    while (el.nodeType === Node.ELEMENT_NODE) {
      let selector = el.nodeName.toLowerCase();
      if (el.id) {
        // IDs are best for unique selection
        selector += '#' + CSS.escape(el.id);
        path.unshift(selector);
        break;
      } else {
        let sib = el, nth = 1;
        while (sib = sib.previousElementSibling) {
          if (sib.nodeName.toLowerCase() == selector) nth++;
        }
        if (nth != 1) selector += ":nth-of-type(" + nth + ")";
      }
      path.unshift(selector);
      el = el.parentNode;
    }
    return path.join(" > ");
  }

  const fontCssCache = {};

  const getArabicUnicodeRange = () => {
    return "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF";
  };

  const applyFontFamilyToAllArabic = (root) => {
    if (!root) return;
    try {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      let node;
      while ((node = walker.nextNode())) {
        try {
          if (node.textContent && ARABIC_REGEX.test(node.textContent)) {
            const parent = node.parentElement;
            if (parent) {
              const tag = parent.tagName.toLowerCase();
              if (tag !== 'script' && tag !== 'style' && tag !== 'noscript' && tag !== 'iframe') {
                const computed = window.getComputedStyle(parent);
                const originalFont = parent.style.fontFamily || (computed ? computed.fontFamily : '');
                
                // Store original inline fontFamily before we modify it
                if (!parent.hasAttribute('data-original-font-family')) {
                  parent.setAttribute('data-original-font-family', parent.style.fontFamily || '');
                }

                if (originalFont && !originalFont.includes('RTLizeArabicFont')) {
                  parent.style.fontFamily = `'RTLizeArabicFont', ${originalFont}`;
                } else if (!originalFont) {
                  parent.style.fontFamily = `'RTLizeArabicFont'`;
                }
              }
            }
          }
        } catch (e) {
          // Ignore error for individual node and continue walking
        }
      }
    } catch (err) {
      console.warn("RTLize Pro: Error during font-family propagation:", err);
    }
  };

  const revertFontFamilyFromAllArabic = (root) => {
    if (!root) return;
    try {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      let node;
      while ((node = walker.nextNode())) {
        try {
          if (node.textContent && ARABIC_REGEX.test(node.textContent)) {
            const parent = node.parentElement;
            if (parent && parent.hasAttribute('data-original-font-family')) {
              const originalInline = parent.getAttribute('data-original-font-family');
              if (originalInline) {
                parent.style.fontFamily = originalInline;
              } else {
                parent.style.removeProperty('font-family');
              }
              parent.removeAttribute('data-original-font-family');
            }
          }
        } catch (e) {
          // Ignore error for individual node
        }
      }
    } catch (err) {
      console.warn("RTLize Pro: Error during font-family reversion:", err);
    }
  };

  const removeDynamicStyles = () => {
    const styleEl = document.getElementById('rtlize-dynamic-styles');
    if (styleEl) {
      styleEl.remove();
    }
  };

  const updateDynamicStyles = async (fontName, sizePercent) => {
    currentArabicFont = fontName || 'default';
    currentArabicSize = sizePercent || 100;

    let styleEl = document.getElementById('rtlize-dynamic-styles');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'rtlize-dynamic-styles';
      document.head.appendChild(styleEl);
    }

    const sizeAdjust = currentArabicSize ? `${currentArabicSize}%` : '100%';

    if (!currentArabicFont || currentArabicFont === 'default') {
      styleEl.innerHTML = `
        @font-face {
          font-family: 'RTLizeArabicFont';
          src: local('Segoe UI Arab'), local('Segoe UI'), local('Arial'), local('Tahoma'), local('sans-serif');
          unicode-range: ${getArabicUnicodeRange()};
          size-adjust: ${sizeAdjust};
        }
      `;
      applyFontFamilyToAllArabic(document.body);
      return;
    }

    const cacheKey = `${currentArabicFont}-${currentArabicSize}`;
    if (fontCssCache[cacheKey]) {
      styleEl.innerHTML = fontCssCache[cacheKey];
      applyFontFamilyToAllArabic(document.body);
      return;
    }

    // Set fallback style immediately while loading
    styleEl.innerHTML = `
      @font-face {
        font-family: 'RTLizeArabicFont';
        src: local('${currentArabicFont}'), local('Segoe UI Arab'), local('Segoe UI'), local('Arial'), local('Tahoma'), local('sans-serif');
        unicode-range: ${getArabicUnicodeRange()};
        size-adjust: ${sizeAdjust};
      }
    `;
    applyFontFamilyToAllArabic(document.body);

    try {
      let fontQueryParam = currentArabicFont;
      if (currentArabicFont === 'Noto Naskh Arabic') {
        fontQueryParam = 'Noto Naskh Arabic:wght@400..700';
      }

      let familyPart = fontQueryParam;
      let axisPart = '';
      if (fontQueryParam.includes(':')) {
        const colonIdx = fontQueryParam.indexOf(':');
        familyPart = fontQueryParam.substring(0, colonIdx);
        axisPart = fontQueryParam.substring(colonIdx);
      }
      const encodedFamily = familyPart.trim().replace(/\s+/g, '+');
      const url = `https://fonts.googleapis.com/css2?family=${encodedFamily}${axisPart}&display=swap`;
      
      // Request background.js to fetch stylesheet (bypasses page CORS / CSP)
      chrome.runtime.sendMessage({ action: "FETCH_FONT_CSS", url: url }, (response) => {
        if (!chrome.runtime?.id) return;
        if (response && response.success && response.cssText) {
          let cssText = response.cssText;

          // Rewrite ALL font-family declarations inside the loaded stylesheet to `'RTLizeArabicFont'`
          cssText = cssText.replace(/font-family\s*:\s*[^;]+;/gi, "font-family: 'RTLizeArabicFont';");

          // Check if this stylesheet defines any bold/semi-bold/heavy font weights
          const hasBoldDeclaration = cssText.toLowerCase().includes('font-weight: 700') ||
                                    cssText.toLowerCase().includes('font-weight:700') ||
                                    cssText.toLowerCase().includes('font-weight: bold') ||
                                    cssText.toLowerCase().includes('font-weight:bold') ||
                                    cssText.toLowerCase().includes('font-weight: 600') ||
                                    cssText.toLowerCase().includes('font-weight:600') ||
                                    cssText.toLowerCase().includes('font-weight: 800') ||
                                    cssText.toLowerCase().includes('font-weight:800');

          // Check if this stylesheet defines a regular weight declaration (400) or has no weight restriction
          const hasRegularDeclaration = cssText.toLowerCase().includes('font-weight: 400') ||
                                       cssText.toLowerCase().includes('font-weight:400') ||
                                       cssText.toLowerCase().includes('font-weight: normal') ||
                                       cssText.toLowerCase().includes('font-weight:normal') ||
                                       !cssText.toLowerCase().includes('font-weight:');

          // Process @font-face blocks to inject size-adjust, unicode-range, and add bold fallback if necessary
          let index = 0;
          let processedCss = '';
          while ((index = cssText.indexOf('@font-face', index)) !== -1) {
            const startBracket = cssText.indexOf('{', index);
            if (startBracket === -1) break;
            const endBracket = cssText.indexOf('}', startBracket);
            if (endBracket === -1) break;

            let content = cssText.substring(startBracket + 1, endBracket);

            // Strip any existing unicode-range and size-adjust to apply our customized overrides
            content = content.replace(/unicode-range\s*:[^;]+;/gi, '');
            content = content.replace(/size-adjust\s*:[^;]+;/gi, '');

            content += `\n  unicode-range: ${getArabicUnicodeRange()};\n  size-adjust: ${sizeAdjust};\n`;

            // Append the original processed font-face rule
            processedCss += `@font-face {${content}}\n`;

            // If the font only supports single weight, duplicate this font-face block for bold weight (700)
            if (!hasBoldDeclaration) {
              let boldContent = content;
              if (/font-weight\s*:/i.test(boldContent)) {
                boldContent = boldContent.replace(/font-weight\s*:[^;]+;/gi, 'font-weight: 700;');
              } else {
                boldContent += '  font-weight: 700;\n';
              }
              processedCss += `@font-face {${boldContent}}\n`;
            }

            // If the font only supports bold/heavy weights, duplicate this font-face block for regular weight (400)
            if (!hasRegularDeclaration) {
              let regularContent = content;
              if (/font-weight\s*:/i.test(regularContent)) {
                regularContent = regularContent.replace(/font-weight\s*:[^;]+;/gi, 'font-weight: 400;');
              } else {
                regularContent += '  font-weight: 400;\n';
              }
              processedCss += `@font-face {${regularContent}}\n`;
            }

            index = endBracket + 1;
          }

          if (processedCss) {
            cssText = processedCss;
          }

          fontCssCache[cacheKey] = cssText;
          styleEl.innerHTML = cssText;
          applyFontFamilyToAllArabic(document.body || document.documentElement);
        } else if (response && !response.success) {
          console.warn('RTLize Pro: Background fetch failed. Using local fallback.', response.error);
        }
      });
    } catch (e) {
      console.warn('RTLize Pro: Failed to initiate background font fetch.', e);
    }
  };

  let selectionMode = 'rtl'; // 'rtl' or 'ltr'

  const applyRTL = (element) => {
    if (!element) return;
    const styledPreviously = element.getAttribute('data-rtlfree') === 'rtl';
    element.setAttribute('dir', 'rtl');
    element.setAttribute('data-rtlfree', 'rtl');
    element.style.direction = 'rtl';
    element.style.textAlign = 'right';
    
    if (!styledPreviously) {
      const originalFont = element.style.fontFamily || window.getComputedStyle(element).fontFamily;
      if (originalFont && !originalFont.includes('RTLizeArabicFont')) {
        element.style.fontFamily = `'RTLizeArabicFont', ${originalFont}`;
      } else if (!originalFont) {
        element.style.fontFamily = `'RTLizeArabicFont'`;
      }
    }

    console.log('RTLize Pro: Applied RTL to', element);
  };

  const applyLTR = (element) => {
    if (!element) return;
    element.setAttribute('dir', 'ltr');
    element.setAttribute('data-rtlfree', 'ltr');
    element.style.direction = 'ltr';
    element.style.textAlign = 'left';

    console.log('RTLize Pro: Applied LTR to', element);
  };

  const findArabicAncestor = (root) => {
    if (!root) return null;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const elements = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.textContent && ARABIC_REGEX.test(node.textContent)) {
        if (node.parentElement && !elements.includes(node.parentElement)) {
          elements.push(node.parentElement);
        }
      }
    }
    
    if (elements.length === 0) return null;
    if (elements.length === 1) return elements[0];
    
    const getParents = (el) => {
      const p = []; let c = el;
      while (c) { p.push(c); c = c.parentElement; }
      return p;
    };
    const pList = elements.map(getParents);
    for (const p of pList[0]) {
      if (pList.every(l => l.includes(p))) return p;
    }
    return null;
  };

  // --- Manual Selection Handlers ---
  const onMouseMove = (e) => {
    if (!isSelecting) return;
    // Don't highlight the same element
    if (hoveredEl === e.target) return;

    if (hoveredEl) {
      hoveredEl.style.outline = hoveredEl.dataset.oldOutline || '';
      hoveredEl.style.cursor = hoveredEl.dataset.oldCursor || '';
      delete hoveredEl.dataset.oldOutline;
      delete hoveredEl.dataset.oldCursor;
    }
    hoveredEl = e.target;
    hoveredEl.dataset.oldOutline = hoveredEl.style.outline;
    hoveredEl.dataset.oldCursor = hoveredEl.style.cursor;
    
    if (selectionMode === 'ltr') {
      hoveredEl.style.outline = '3px solid #059669'; // Emerald green outline for LTR
    } else {
      hoveredEl.style.outline = '3px solid #2563eb'; // Blue outline for RTL
    }
    hoveredEl.style.cursor = 'crosshair';
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      stopSelection();
      console.log('RTLize Pro: Selection cancelled by user.');
    }
  };

  const onClick = (e) => {
    if (!isSelecting) return;
    e.preventDefault();
    e.stopPropagation();
    
    // Final cleanup of cursor before ending
    const target = e.target;
    const selector = getUniqueSelector(target);
    const targetKey = lastTargetKey || window.location.hostname;
    const isLtr = selectionMode === 'ltr';
    const storageKey = isLtr ? 'manualLtrSelectors' : 'manualSelectors';
    
    chrome.storage.local.get([storageKey], (res) => {
      const selectors = res[storageKey] || {};
      const currentList = Array.isArray(selectors[targetKey]) ? selectors[targetKey] : [];
      
      // Only add IF NOT ALREADY IN LIST to keep count meaningful
      if (!currentList.includes(selector)) {
        currentList.push(selector);
      }
      
      selectors[targetKey] = currentList;
      
      chrome.storage.local.set({ [storageKey]: selectors }, () => {
        console.log(`RTLize Pro: Saved manual ${isLtr ? 'LTR' : 'RTL'} selector for ${targetKey}:`, selector);
        stopSelection();
        if (isLtr) {
          applyLTR(target);
        } else {
          applyRTL(target);
          if (isFontCustomizationEnabled) {
            applyFontFamilyToAllArabic(target);
          }
        }
      });
    });
  };

  const stopSelection = () => {
    isSelecting = false;
    lastTargetKey = null;
    if (hoveredEl) {
      hoveredEl.style.outline = hoveredEl.dataset.oldOutline || '';
      hoveredEl.style.cursor = hoveredEl.dataset.oldCursor || '';
      delete hoveredEl.dataset.oldOutline;
      delete hoveredEl.dataset.oldCursor;
      hoveredEl = null;
    }
    document.removeEventListener('mousemove', onMouseMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKeyDown, true);
  };

  const startSelection = (targetKey, mode = 'rtl') => {
    // Stop any existing selection
    stopSelection();
    isSelecting = true;
    selectionMode = mode;
    lastTargetKey = targetKey;
    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeyDown, true);
    console.log(`RTLize Pro: ${mode.toUpperCase()} selection mode active for ${targetKey}. Click an element or press Esc to cancel.`);
  };

  // --- Initialize ---
  const init = () => {
    // Check if extension context is still valid (prevents "context invalidated" error)
    if (!chrome.runtime?.id) {
      if (typeof observer !== 'undefined') observer.disconnect();
      return;
    }

    const domain = window.location.hostname;
    const pagePath = domain + window.location.pathname + window.location.search;

    chrome.storage.local.get(['enabledDomains', 'manualSelectors', 'manualLtrSelectors', 'arabicFont', 'arabicSize', 'enabledFontDomains'], (result) => {
      // Re-check inside async callback
      if (!chrome.runtime?.id) return;

      const selectorsData = result.manualSelectors || {};
      const ltrSelectorsData = result.manualLtrSelectors || {};
      const enabledList = result.enabledDomains || [];
      const arabicFont = result.arabicFont || 'default';
      const arabicSize = result.arabicSize || 100;
      const enabledFontDomains = result.enabledFontDomains || [];
      const isFontCustomizationEnabled = enabledFontDomains.includes(domain) || enabledFontDomains.includes(pagePath);

      const rootNode = document.body || document.documentElement;
      if (!rootNode) return;

      if (isFontCustomizationEnabled) {
        // Initialize or update dynamic style node
        updateDynamicStyles(arabicFont, arabicSize);
      } else {
        removeDynamicStyles();
        revertFontFamilyFromAllArabic(rootNode);
      }

      // Check both site-wide and page-specific manual selectors
      const manualSelectors = [
        ...(Array.isArray(selectorsData[domain]) ? selectorsData[domain] : []),
        ...(Array.isArray(selectorsData[pagePath]) ? selectorsData[pagePath] : [])
      ];

      const manualLtrSelectors = [
        ...(Array.isArray(ltrSelectorsData[domain]) ? ltrSelectorsData[domain] : []),
        ...(Array.isArray(ltrSelectorsData[pagePath]) ? ltrSelectorsData[pagePath] : [])
      ];

      // 1. Manual Selections (RTL)
      if (manualSelectors.length > 0) {
        manualSelectors.forEach(sel => {
          try {
            const targets = document.querySelectorAll(sel);
            targets.forEach(target => {
              applyRTL(target);
              if (isFontCustomizationEnabled) {
                applyFontFamilyToAllArabic(target);
              }
            });
          } catch(e) {
            // Silently ignore invalid selectors
          }
        });
      }
      
      // 2. Auto Detection (Checks both site-wide and page-specific)
      if (enabledList.includes(domain) || enabledList.includes(pagePath)) {
        const ancestor = findArabicAncestor(rootNode);
        if (ancestor) {
          applyRTL(ancestor);
          if (isFontCustomizationEnabled) {
            applyFontFamilyToAllArabic(ancestor);
          }
        }
      }

      // 3. Manual LTR Selections (Applied after auto-fix so specific LTR elements override container RTL)
      if (manualLtrSelectors.length > 0) {
        manualLtrSelectors.forEach(sel => {
          try {
            const targets = document.querySelectorAll(sel);
            targets.forEach(target => {
              applyLTR(target);
            });
          } catch(e) {
            // Silently ignore invalid selectors
          }
        });
      }

      // 4. Always apply the custom font and size to ALL Arabic text on the page if enabled
      if (isFontCustomizationEnabled) {
        applyFontFamilyToAllArabic(rootNode);
      }
    });
  };

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((msg) => {
    if (!chrome.runtime?.id) return;
    if (msg.action === "START_SELECTION") {
      startSelection(msg.targetKey, 'rtl');
    } else if (msg.action === "START_SELECTION_LTR") {
      startSelection(msg.targetKey, 'ltr');
    } else if (msg.action === "UPDATE_ARABIC_STYLE") {
      const domain = window.location.hostname;
      const pagePath = domain + window.location.pathname + window.location.search;
      chrome.storage.local.get(['enabledFontDomains'], (result) => {
        if (!chrome.runtime?.id) return;
        const enabledFontDomains = result.enabledFontDomains || [];
        const isFontCustomizationEnabled = enabledFontDomains.includes(domain) || enabledFontDomains.includes(pagePath);
        if (isFontCustomizationEnabled) {
          updateDynamicStyles(msg.arabicFont, msg.arabicSize);
        }
      });
    }
  });

  // Watch for dynamic content
  let timeout;
  const observer = new MutationObserver(() => {
    if (!chrome.runtime?.id) {
      observer.disconnect();
      return;
    }
    clearTimeout(timeout);
    timeout = setTimeout(init, 1500);
  });

  const startObserver = () => {
    const targetNode = document.body || document.documentElement;
    if (targetNode) {
      try {
        observer.observe(targetNode, { childList: true, subtree: true });
      } catch (e) {
        console.warn("RTLize Pro: Could not attach MutationObserver:", e);
      }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      init();
      startObserver();
    });
  } else {
    init();
    startObserver();
  }

})();
