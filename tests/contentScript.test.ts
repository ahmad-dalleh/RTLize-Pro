import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const AR = 'هذا نص عربي للتجربة';

type Store = Record<string, unknown>;

/** Minimal chrome.* mock: storage.local, runtime messaging. */
const installChrome = (store: Store) => {
  const listeners: ((msg: any) => void)[] = [];
  const chromeMock = {
    runtime: {
      id: 'test-extension',
      onMessage: {
        addListener: (fn: (msg: any) => void) => listeners.push(fn),
        removeListener: (fn: (msg: any) => void) => {
          if (listeners.includes(fn)) listeners.splice(listeners.indexOf(fn), 1);
        },
      },
      sendMessage: vi.fn(),
    },
    storage: {
      local: {
        get: (keys: string[], cb: (res: Store) => void) => {
          const res: Store = {};
          for (const k of keys) if (k in store) res[k] = structuredClone(store[k]);
          queueMicrotask(() => cb(res));
        },
        set: (items: Store, cb?: () => void) => {
          Object.assign(store, structuredClone(items));
          queueMicrotask(() => cb?.());
        },
      },
    },
  };
  (globalThis as any).chrome = chromeMock;
  // jsdom has no CSS.escape; ids in these tests need no escaping.
  (globalThis as any).CSS ??= { escape: (s: string) => s };
  return { listeners, send: (msg: any) => listeners.forEach((fn) => fn(msg)), chromeMock };
};

const flush = () => new Promise((r) => setTimeout(r, 0));

const loadContentScript = async (store: Store) => {
  vi.resetModules();
  const chromeApi = installChrome(store);
  await import('../extension/src/content');
  await flush();
  return chromeApi;
};

const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const host = () => window.location.hostname;

beforeEach(() => {
  // A fresh <body> per test, so observers from earlier loads watch a detached node.
  document.documentElement.replaceChild(document.createElement('body'), document.body);
  document.head.innerHTML = '';
  document.body.innerHTML = `
    <header id="h">Site header</header>
    <p id="ar">${AR}</p>
    <p id="en">An English paragraph.</p>
    <div id="box"><p id="boxed">${AR}</p></div>`;
  document.body.removeAttribute('dir');
});

afterEach(() => {
  // Like an extension reload: earlier script instances see an invalid context.
  (globalThis as any).chrome.runtime.id = undefined;
});

describe('content script', () => {
  it('does nothing on a site where nothing is turned on', async () => {
    await loadContentScript({});
    expect(document.querySelector('[dir]')).toBeNull();
    expect(document.getElementById('rtlize-dynamic-styles')).toBeNull();
  });

  it('auto-fix flips Arabic blocks only, never the body', async () => {
    await loadContentScript({ enabledDomains: [host()] });
    expect($('#ar').getAttribute('dir')).toBe('rtl');
    expect($('#boxed').getAttribute('dir')).toBe('rtl');
    expect($('#en').hasAttribute('dir')).toBe(false);
    expect(document.body.hasAttribute('dir')).toBe(false);
  });

  it('manual LTR picks win over auto-fix', async () => {
    await loadContentScript({
      enabledDomains: [host()],
      manualLtrSelectors: { [host()]: ['div#box'] },
    });
    expect($('#box').getAttribute('dir')).toBe('ltr');
    expect($('#boxed').hasAttribute('dir')).toBe(false);
    expect($('#ar').getAttribute('dir')).toBe('rtl');
  });

  it('manual RTL picks apply even with auto-fix off', async () => {
    await loadContentScript({ manualSelectors: { [host()]: ['header#h'] } });
    expect($('#h').getAttribute('dir')).toBe('rtl');
    expect($('#ar').hasAttribute('dir')).toBe(false);
  });

  it('the element picker saves and flips the clicked element without errors', async () => {
    const store: Store = { enabledFontDomains: [host()] };
    const { send } = await loadContentScript(store);
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent) => errors.push(e.error);
    window.addEventListener('error', onError);

    send({ action: 'START_SELECTION', targetKey: host() });
    $('#en').dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
    expect($('#en').style.outline).toContain('solid');
    $('#en').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await flush();
    await flush();

    window.removeEventListener('error', onError);
    expect(errors).toEqual([]);
    expect(store.manualSelectors).toEqual({ [host()]: ['p#en'] });
    expect($('#en').getAttribute('dir')).toBe('rtl');
    expect($('#en').style.outline).toBe('');
  });

  it('keeps working when a chat app moves to an enabled page without a reload', async () => {
    const start = window.location.pathname;
    await loadContentScript({ enabledDomains: [`${host()}/prompts/1`] });
    expect($('#ar').hasAttribute('dir')).toBe(false);
    history.pushState({}, '', '/prompts/1');
    document.body.insertAdjacentHTML('beforeend', `<p id="reply">${AR}</p>`);
    await new Promise((r) => setTimeout(r, 700));
    history.pushState({}, '', start);
    expect($('#reply').getAttribute('dir')).toBe('rtl');
  });

  it('a second copy in the same page switches off the first one', async () => {
    const first = await loadContentScript({ enabledDomains: [host()] });
    expect(first.listeners).toHaveLength(1);
    // Reload the module against the same chrome object, like background.js does.
    vi.resetModules();
    await import('../extension/src/content');
    await flush();
    expect(first.listeners).toHaveLength(1);
  });

  it('font change applies the Arabic font only to Arabic text, and only Google Fonts URLs are requested', async () => {
    const { chromeMock } = await loadContentScript({ enabledFontDomains: [host()], arabicFont: 'Cairo' });
    expect($('#ar').style.fontFamily).toContain('RTLizeArabicFont');
    expect($('#en').style.fontFamily).toBe('');
    expect(document.getElementById('rtlize-dynamic-styles')?.textContent).toContain('unicode-range');
    const [msg] = chromeMock.runtime.sendMessage.mock.calls[0];
    expect(msg.url.startsWith('https://fonts.googleapis.com/css2?family=Cairo')).toBe(true);
  });
});
