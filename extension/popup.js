// Logic for the extension popup

// Text comes from _locales/<lang>/messages.json via chrome.i18n, so the popup
// follows the browser's language (Arabic gets a right-to-left layout).
const msg = (key, subs) => chrome.i18n.getMessage(key, subs) || key;

function localizePopup() {
  const uiLang = chrome.i18n.getUILanguage ? chrome.i18n.getUILanguage() : 'en';
  document.documentElement.lang = uiLang.split('-')[0];
  document.documentElement.dir = chrome.i18n.getMessage('@@bidi_dir') || 'ltr';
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
}

document.addEventListener('DOMContentLoaded', async () => {
  localizePopup();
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

    const FONTS_LIST = [
      { value: 'default', text: msg('fontDefault'), fontName: 'inherit' },
      { value: 'Cairo', text: 'القاهرة (Cairo) - Modern Sans-Serif / خط حديث', fontName: 'Cairo' },
      { value: 'Amiri', text: 'أميري (Amiri) - Classic Serif / خط كلاسيكي بزوائد', fontName: 'Amiri' },
      { value: 'Tajawal', text: 'تجول (Tajawal) - Clean Sans / خط مبسط نظيف', fontName: 'Tajawal' },
      { value: 'Almarai', text: 'المراعي (Almarai) - Legible Sans / خط واضح مقروء', fontName: 'Almarai' },
      { value: 'El Messiri', text: 'المسيري (El Messiri) - Decorative Serif / خط مزخرف بزوائد', fontName: 'El Messiri' },
      { value: 'IBM Plex Sans Arabic', text: 'آي بي إم بلكس (IBM Plex) - Tech/Modern / خط تقني حديث', fontName: 'IBM Plex Sans Arabic' },
      { value: 'Changa', text: 'تشانغا (Changa) - Bold Modern / خط عريض حديث', fontName: 'Changa' },
      { value: 'Reem Kufi', text: 'ريم كوفي (Reem Kufi) - Kufic Style / خط كوفي أنيق', fontName: 'Reem Kufi' },
      { value: 'Readex Pro', text: 'ريدكس برو (Readex Pro) - Modern Sans / خط حديث ممتاز', fontName: 'Readex Pro' },
      { value: 'Noto Sans Arabic', text: 'نوتو سانز (Noto Sans) - Clean Universal / خط حديث شامل', fontName: 'Noto Sans Arabic' },
      { value: 'Noto Naskh Arabic', text: 'نوتو نسخ (Noto Naskh) - Traditional Naskh / خط نسخ تقليدي', fontName: 'Noto Naskh Arabic', fontQuery: 'Noto Naskh Arabic:wght@400..700' },
      { value: 'Noto Kufi Arabic', text: 'نوتو كوفي (Noto Kufi) - Modern Kufic / خط كوفي حديث', fontName: 'Noto Kufi Arabic' },
      { value: 'Amiri Quran', text: 'أميري المصحف (Amiri Quran) - Classical Quranic Naskh / خط المصحف', fontName: 'Amiri Quran' },
      { value: 'Jomhuria', text: 'جمهورية (Jomhuria) - Heavy Bold Display / خط عريض سميك جداً', fontName: 'Jomhuria' },
      { value: 'Lalezar', text: 'لاله زار (Lalezar) - Retro Display / خط عريض كلاسيكي', fontName: 'Lalezar' },
      { value: 'Aref Ruqaa', text: 'عارف رقعة (Aref Ruqaa) - Classical Ruq\'ah / خط رقعة تراثي', fontName: 'Aref Ruqaa' },
      { value: 'Mada', text: 'مدى (Mada) - Elegant Technical / خط تقني أنيق', fontName: 'Mada' },
      { value: 'Lemonada', text: 'ليمونادة (Lemonada) - Creative Playful / خط إبداعي مرح', fontName: 'Lemonada' },
      { value: 'Kufam', text: 'كوفام (Kufam) - Modern Kufic / خط كوفي مطور', fontName: 'Kufam' },
      { value: 'Baloo Bhaijaan 2', text: 'بالو بهايجان (Baloo Bhaijaan) - Rounded Friendly / خط دائري لطيف', fontName: 'Baloo Bhaijaan 2' },
      { value: 'Harmattan', text: 'هرمتان (Harmattan) - Soft Sans-Serif / خط ناعم مبسط', fontName: 'Harmattan' },
      { value: 'Katibeh', text: 'كتيبة (Katibeh) - Cursive Headline / خط متصل للعناوين', fontName: 'Katibeh' },
      { value: 'Lateef', text: 'لطيف (Lateef) - Traditional South Asian / خط نسخ بلمسة جمالية', fontName: 'Lateef' },
      { value: 'Markazi Text', text: 'المركزي (Markazi Text) - Legible Naskh / خط نسخ مقروء', fontName: 'Markazi Text' },
      { value: 'Ruwudu', text: 'روودو (Ruwudu) - Authentic Literary / خط أدبي أصيل', fontName: 'Ruwudu' },
      { value: 'Scheherazade New', text: 'شهرزاد (Scheherazade New) - Traditional Serif / خط نسخ تراثي', fontName: 'Scheherazade New' },
      { value: 'Marhey', text: 'مرحي (Marhey) - Creative Display / خط إبداعي حديث', fontName: 'Marhey' },
      { value: 'Qahiri', text: 'قاهري (Qahiri) - Ancient Geometric Kufic / خط كوفي هندسي قديم', fontName: 'Qahiri' },
      { value: 'Rakkas', text: 'رقاص (Rakkas) - Novelty Display / خط حركي استعراضي', fontName: 'Rakkas' },
      { value: 'Vibes', text: 'فايبز (Vibes) - Fluid Calligraphic / خط كاليغرافي انسيابي', fontName: 'Vibes' },
      { value: 'Cairo Play', text: 'كاييرو بلاي (Cairo Play) - Playful Display / خط كاييرو مرح للعناوين', fontName: 'Cairo Play' },
      { value: 'Zain', text: 'زين (Zain) - Elegant Slim Sans-Serif / خط زين نحيف أنيق', fontName: 'Zain' }
    ];

    // Each entry's text is "Arabic name (Latin name) - English note / Arabic note".
    // Show only the part that matches the popup's language.
    const isArabicUi = document.documentElement.lang === 'ar';
    FONTS_LIST.forEach((font) => {
      if (font.value === 'default') return;
      const dash = font.text.indexOf(' - ');
      const slash = font.text.lastIndexOf(' / ');
      if (dash < 0 || slash < dash) return;
      const arName = font.text.slice(0, dash);
      const enNote = font.text.slice(dash + 3, slash);
      const arNote = font.text.slice(slash + 3);
      font.text = isArabicUi ? `${arName} – ${arNote}` : `${font.value} – ${enNote}`;
    });

    const buildGoogleFontUrl = (fontQuery) => {
      if (!fontQuery || fontQuery === 'default') return null;
      let familyPart = fontQuery;
      let axisPart = '';
      if (fontQuery.includes(':')) {
        const colonIdx = fontQuery.indexOf(':');
        familyPart = fontQuery.substring(0, colonIdx);
        axisPart = fontQuery.substring(colonIdx);
      }
      const encodedFamily = familyPart.trim().replace(/\s+/g, '+');
      return `https://fonts.googleapis.com/css2?family=${encodedFamily}${axisPart}&display=swap`;
    };

    // Font stylesheets for the dropdown previews. The selected font loads right away;
    // the rest load the first time the dropdown opens, not every time the popup opens.
    const loadedPopupFonts = new Set();
    const loadFontInPopup = (font) => {
      if (!font || font.value === 'default' || loadedPopupFonts.has(font.value)) return;
      loadedPopupFonts.add(font.value);
      const url = buildGoogleFontUrl(font.fontQuery || font.value);
      if (!url) return;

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
          optionEl.style.fontFamily = `"${font.fontName}", sans-serif`;
          optionEl.style.fontSize = '13px';
          optionEl.textContent = font.text;

          optionEl.onclick = (e) => {
            e.stopPropagation();
            selectedFont = font.value;
            customValue.textContent = font.text;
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
          customValue.textContent = fontObj.text;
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
