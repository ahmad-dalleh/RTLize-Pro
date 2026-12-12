// Logic for the extension popup

// Popup text comes from _locales/<lang>/messages.json. The popup is Arabic by
// default; the button at the top switches to English and the choice is saved
// in chrome.storage.local (uiLanguage). chrome.i18n can't switch language at
// runtime, so the popup reads the message files itself.
const UI_LANGUAGES = ['ar', 'en'];
const DEFAULT_UI_LANGUAGE = 'ar';
let messages = {};
let uiLanguage = DEFAULT_UI_LANGUAGE;

const msg = (key, subs = []) => {
  const entry = messages[key];
  if (!entry) return key;
  let text = entry.message;
  for (const [name, ph] of Object.entries(entry.placeholders || {})) {
    const index = Number(String(ph.content).replace('$', '')) - 1;
    text = text.split(`$${name.toUpperCase()}$`).join(subs[index] ?? '');
  }
  return text;
};

const getUiLanguage = () =>
  new Promise((resolve) => {
    chrome.storage.local.get(['uiLanguage'], (res) => {
      resolve(UI_LANGUAGES.includes(res.uiLanguage) ? res.uiLanguage : DEFAULT_UI_LANGUAGE);
    });
  });

async function localizePopup() {
  uiLanguage = await getUiLanguage();
  try {
    const res = await fetch(chrome.runtime.getURL(`_locales/${uiLanguage}/messages.json`));
    messages = await res.json();
  } catch (err) {
    console.warn('RTLize Pro: could not load popup text', err);
  }
  document.documentElement.lang = uiLanguage;
  document.documentElement.dir = uiLanguage === 'ar' ? 'rtl' : 'ltr';
  document.title = msg('actionTitle');
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = msg(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = msg(el.dataset.i18nTitle);
  });
  document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
    el.alt = msg(el.dataset.i18nAlt);
  });

  const langBtn = document.getElementById('lang-btn');
  if (langBtn) {
    const other = uiLanguage === 'ar' ? 'en' : 'ar';
    langBtn.textContent = msg('switchLanguage');
    langBtn.lang = other;
    langBtn.title = msg('switchLanguageTitle');
    langBtn.onclick = () => {
      chrome.storage.local.set({ uiLanguage: other }, () => window.location.reload());
    };
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  await localizePopup();
  const toggleBtn = document.getElementById('toggle-btn');
  const selectBtn = document.getElementById('select-btn');
  const selectLtrBtn = document.getElementById('select-ltr-btn');
  const clearBtn = document.getElementById('clear-btn');
  const manualStatus = document.getElementById('manual-status');
  const domainDisplay = document.getElementById('domain-display');
  const scopeSiteBtn = document.getElementById('scope-site');
  const scopePageBtn = document.getElementById('scope-page');

  let currentScope = 'site'; // 'site' or 'page'

  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    
    if (!tab || !tab.url || tab.url.startsWith('chrome://')) {
      domainDisplay.textContent = msg('cannotRun');
      toggleBtn.disabled = true;
      selectBtn.disabled = true;
      if (selectLtrBtn) selectLtrBtn.disabled = true;
      return;
    }

    const url = new URL(tab.url);
    const domain = url.hostname;
    const pagePath = domain + url.pathname + url.search;
    domainDisplay.textContent = domain;

    // Scope selection logic
    scopeSiteBtn.onclick = () => {
      currentScope = 'site';
      scopeSiteBtn.classList.add('active');
      scopePageBtn.classList.remove('active');
      refreshStatus();
    };
    scopePageBtn.onclick = () => {
      currentScope = 'page';
      scopePageBtn.classList.add('active');
      scopeSiteBtn.classList.remove('active');
      refreshStatus();
    };

    const getActiveKey = () => (currentScope === 'site' ? domain : pagePath);

    function refreshStatus() {
      const activeKey = getActiveKey();
      chrome.storage.local.get(['enabledDomains', 'manualSelectors', 'manualLtrSelectors'], (result) => {
        const enabledDomains = result.enabledDomains || [];
        const manualSelectors = result.manualSelectors || {};
        const manualLtrSelectors = result.manualLtrSelectors || {};
        
        const isAutoEnabled = enabledDomains.includes(activeKey);
        const rtlSelectors = manualSelectors[activeKey] || [];
        const ltrSelectors = manualLtrSelectors[activeKey] || [];

        updateUI(isAutoEnabled, rtlSelectors.length, ltrSelectors.length);
      });
    }

    // Initial load
    refreshStatus();

    // --- Button Handlers ---
    
    toggleBtn.onclick = () => {
      const activeKey = getActiveKey();
      chrome.storage.local.get(['enabledDomains'], (res) => {
        let list = res.enabledDomains || [];
        if (list.includes(activeKey)) {
          list = list.filter(k => k !== activeKey);
        } else {
          list.push(activeKey);
        }
        chrome.storage.local.set({ enabledDomains: list }, () => {
          chrome.tabs.reload(tab.id);
          window.close();
        });
      });
    };

    selectBtn.onclick = () => {
      const activeKey = getActiveKey();
      // Send key to content script so it knows where to save
      chrome.tabs.sendMessage(tab.id, { 
        action: "START_SELECTION", 
        targetKey: activeKey 
      }).catch(err => {
        console.warn("RTLize Pro: Tab communication failed (tab may not be loaded/active):", err);
      });
      window.close();
    };

    if (selectLtrBtn) {
      selectLtrBtn.onclick = () => {
        if (selectLtrBtn.disabled) return;
        const activeKey = getActiveKey();
        chrome.tabs.sendMessage(tab.id, { 
          action: "START_SELECTION_LTR", 
          targetKey: activeKey 
        }).catch(err => {
          console.warn("RTLize Pro: Tab communication failed (tab may not be loaded/active):", err);
        });
        window.close();
      };
    }

    clearBtn.onclick = () => {
      const activeKey = getActiveKey();
      chrome.storage.local.get(['manualSelectors', 'manualLtrSelectors'], (res) => {
        const selectors = res.manualSelectors || {};
        const ltrSelectors = res.manualLtrSelectors || {};
        delete selectors[activeKey];
        delete ltrSelectors[activeKey];
        chrome.storage.local.set({ manualSelectors: selectors, manualLtrSelectors: ltrSelectors }, () => {
          chrome.tabs.reload(tab.id);
          window.close();
        });
      });
    };

    // --- Arabic Text Options Logic ---
    const customContainer = document.getElementById('custom-font-select-container');
    const customTrigger = document.getElementById('custom-font-select-trigger');
    const customValue = document.getElementById('custom-font-select-value');
    const customOptionsContainer = document.getElementById('custom-font-select-options');

    const arabicSizeSlider = document.getElementById('arabic-size');
    const sizeDisplay = document.getElementById('size-display');
    const fontScopeSiteBtn = document.getElementById('font-scope-site');
    const fontScopePageBtn = document.getElementById('font-scope-page');
    const fontToggleBtn = document.getElementById('font-toggle-btn');

    let currentFontScope = 'site'; // 'site' or 'page'
    let selectedFont = 'default';

    // Fonts come from fonts.js. Each option shows the Arabic name and the Latin
    // name, written in that font, plus a short note in the popup's language.
    const FONTS_LIST = [
      { value: 'default', name: msg('fontDefault'), note: '', fontName: 'inherit' },
      ...(globalThis.RTLIZE_FONTS || []).map((f) => ({
        value: f.value,
        name: `${f.ar} · ${f.value}`,
        ar: f.ar,
        note: uiLanguage === 'ar' ? f.arNote : f.en,
        fontName: f.value,
      })),
    ];

    // Preview stylesheet: only the glyphs of the font's own name (Google Fonts
    // `text=`), so opening the list downloads very little.
    const buildPreviewFontUrl = (font) =>
      `https://fonts.googleapis.com/css2?family=${font.value.trim().replace(/\s+/g, '+')}` +
      `&text=${encodeURIComponent(font.name)}&display=swap`;

    // Font stylesheets for the dropdown previews. The selected font loads right away;
    // the rest load the first time the dropdown opens, not every time the popup opens.
    const loadedPopupFonts = new Set();
    const loadFontInPopup = (font) => {
      if (!font || font.value === 'default' || loadedPopupFonts.has(font.value)) return;
      loadedPopupFonts.add(font.value);
      const url = buildPreviewFontUrl(font);

      chrome.runtime.sendMessage({ action: "FETCH_FONT_CSS", url: url }, (response) => {
        if (chrome.runtime?.id && response && response.success && response.cssText) {
          const styleEl = document.createElement('style');
          styleEl.id = `loaded-google-fonts-popup-${font.value.replace(/\s+/g, '-')}`;
          styleEl.textContent = response.cssText;
          document.head.appendChild(styleEl);
        } else {
          loadedPopupFonts.delete(font.value);
          console.warn(`RTLize Pro: Failed to load Google Font ${font.value}:`, response?.error || 'unknown error');
        }
      });
    };
    const loadAllFontsInPopup = () => FONTS_LIST.forEach(loadFontInPopup);

    if (customContainer && customTrigger && customValue && customOptionsContainer && arabicSizeSlider && sizeDisplay && fontScopeSiteBtn && fontScopePageBtn && fontToggleBtn) {
      const getActiveFontKey = () => (currentFontScope === 'site' ? domain : pagePath);

      const updateFontControlsState = (enabled) => {
        const fontFamilyGroup = document.getElementById('font-family-group');
        const fontSizeGroup = document.getElementById('font-size-group');
        
        if (enabled) {
          customTrigger.style.pointerEvents = 'auto';
          customTrigger.style.opacity = '1';
          arabicSizeSlider.disabled = false;
          if (fontFamilyGroup) fontFamilyGroup.style.opacity = '1';
          if (fontSizeGroup) fontSizeGroup.style.opacity = '1';
          
          fontToggleBtn.textContent = msg('disableFontChange');
          fontToggleBtn.className = 'btn-disable';
        } else {
          customTrigger.style.pointerEvents = 'none';
          customTrigger.style.opacity = '0.5';
          arabicSizeSlider.disabled = true;
          if (fontFamilyGroup) fontFamilyGroup.style.opacity = '0.5';
          if (fontSizeGroup) fontSizeGroup.style.opacity = '0.5';
          
          fontToggleBtn.textContent = msg('enableFontChange');
          fontToggleBtn.className = 'btn-enable';
        }
      };

      const renderCustomOptions = () => {
        customOptionsContainer.innerHTML = '';
        FONTS_LIST.forEach(font => {
          const optionEl = document.createElement('div');
          optionEl.className = 'custom-select-option';
          if (font.value === selectedFont) {
            optionEl.classList.add('selected');
          }
          optionEl.setAttribute('data-value', font.value);
          const nameEl = document.createElement('span');
          nameEl.className = 'font-name';
          nameEl.style.fontFamily = `"${font.fontName}", sans-serif`;
          if (font.ar) {
            // Arabic and Latin names as separate pieces so the text direction never mixes them up.
            const arEl = document.createElement('bdi');
            arEl.lang = 'ar';
            arEl.textContent = font.ar;
            const latinEl = document.createElement('bdi');
            latinEl.lang = 'en';
            latinEl.className = 'font-latin';
            latinEl.textContent = font.value;
            nameEl.append(arEl, latinEl);
          } else {
            nameEl.textContent = font.name;
          }
          optionEl.appendChild(nameEl);
          if (font.note) {
            const noteEl = document.createElement('span');
            noteEl.className = 'font-note';
            noteEl.textContent = font.note;
            optionEl.appendChild(noteEl);
          }

          optionEl.onclick = (e) => {
            e.stopPropagation();
            selectedFont = font.value;
            customValue.textContent = font.name;
            customTrigger.style.fontFamily = `"${font.fontName}", sans-serif`;
            customTrigger.style.fontSize = '13px';
            
            customContainer.classList.remove('open');
            
            const prevSelected = customOptionsContainer.querySelector('.custom-select-option.selected');
            if (prevSelected) prevSelected.classList.remove('selected');
            optionEl.classList.add('selected');

            const currentSize = parseInt(arabicSizeSlider.value, 10);
            chrome.storage.local.set({ arabicFont: selectedFont }, () => {
              sendStyleUpdate(selectedFont, currentSize);
            });
          };

          customOptionsContainer.appendChild(optionEl);
        });
      };

      const refreshFontStatus = () => {
        const activeFontKey = getActiveFontKey();
        chrome.storage.local.get(['arabicFont', 'arabicSize', 'enabledFontDomains'], (res) => {
          selectedFont = res.arabicFont || 'default';
          const activeSize = res.arabicSize || 100;
          const enabledFontDomains = res.enabledFontDomains || [];
          const isFontCustomizationEnabled = enabledFontDomains.includes(activeFontKey);
          
          const fontObj = FONTS_LIST.find(f => f.value === selectedFont) || FONTS_LIST[0];
          loadFontInPopup(fontObj);
          customValue.textContent = fontObj.name;
          customTrigger.style.fontFamily = `"${fontObj.fontName}", sans-serif`;
          customTrigger.style.fontSize = '13px';
          
          arabicSizeSlider.value = activeSize;
          sizeDisplay.textContent = activeSize + '%';

          renderCustomOptions();
          updateFontControlsState(isFontCustomizationEnabled);
        });
      };

      // Toggle dropdown open state
      customTrigger.onclick = (e) => {
        e.stopPropagation();
        const isOpen = customContainer.classList.contains('open');
        if (isOpen) {
          customContainer.classList.remove('open');
        } else {
          customContainer.classList.add('open');
          loadAllFontsInPopup();
          // Smooth scroll the entire extension page to the bottom to show as much as possible of the dropdown list elements
          setTimeout(() => {
            window.scrollTo({
              top: Math.max(document.body.scrollHeight, document.documentElement.scrollHeight),
              behavior: 'smooth'
            });
          }, 100);
        }
      };

      document.addEventListener('click', () => {
        customContainer.classList.remove('open');
      });

      // Scope button clicks
      fontScopeSiteBtn.onclick = () => {
        currentFontScope = 'site';
        fontScopeSiteBtn.classList.add('active');
        fontScopePageBtn.classList.remove('active');
        refreshFontStatus();
      };

      fontScopePageBtn.onclick = () => {
        currentFontScope = 'page';
        fontScopePageBtn.classList.add('active');
        fontScopeSiteBtn.classList.remove('active');
        refreshFontStatus();
      };

      // Initial load of font status
      refreshFontStatus();

      const sendStyleUpdate = (font, size) => {
        if (tab && tab.id) {
          chrome.tabs.sendMessage(tab.id, {
            action: "UPDATE_ARABIC_STYLE",
            arabicFont: font,
            arabicSize: size
          }).catch(err => {
            console.log("RTLize Pro: Font style update could not be delivered yet:", err);
          });
        }
      };

      fontToggleBtn.onclick = () => {
        const activeFontKey = getActiveFontKey();
        chrome.storage.local.get(['enabledFontDomains'], (res) => {
          let list = res.enabledFontDomains || [];
          if (list.includes(activeFontKey)) {
            list = list.filter(k => k !== activeFontKey);
          } else {
            list.push(activeFontKey);
          }
          chrome.storage.local.set({ enabledFontDomains: list }, () => {
            chrome.tabs.reload(tab.id);
            window.close();
          });
        });
      };

      arabicSizeSlider.oninput = () => {
        const currentSize = parseInt(arabicSizeSlider.value, 10);
        sizeDisplay.textContent = currentSize + '%';
        chrome.storage.local.set({ arabicSize: currentSize }, () => {
          sendStyleUpdate(selectedFont, currentSize);
        });
      };
    }

  } catch (err) {
    console.error('RTLize Pro Error:', err);
  }

  function updateUI(isAuto, rtlCount = 0, ltrCount = 0) {
    if (isAuto) {
      toggleBtn.textContent = msg('disableAutoFix');
      toggleBtn.className = 'btn-disable';
      if (selectLtrBtn) {
        selectLtrBtn.disabled = false;
        selectLtrBtn.title = msg('selectLtrTitle');
      }
    } else {
      toggleBtn.textContent = msg('enableAutoFix');
      toggleBtn.className = 'btn-enable';
      if (selectLtrBtn) {
        selectLtrBtn.disabled = true;
        selectLtrBtn.title = msg('selectLtrNeedsAutoFix');
      }
    }
    
    const totalCount = rtlCount + ltrCount;
    const hasManual = totalCount > 0;
    manualStatus.style.display = hasManual ? 'inline-block' : 'none';
    clearBtn.style.display = hasManual ? 'flex' : 'none';
    manualStatus.textContent = msg('elementsFixed', [String(totalCount)]);
    
    selectBtn.textContent = msg(rtlCount > 0 ? 'selectAnotherRtl' : 'selectRtl');
    if (selectLtrBtn) {
      selectLtrBtn.textContent = msg(ltrCount > 0 ? 'selectAnotherLtr' : 'selectLtr');
    }
  }
});
