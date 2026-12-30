import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyLTR,
  applyRTL,
  findBlockContainer,
  findRTLContainers,
  isMostlyArabic,
  proseText,
  runRTLFix,
} from '../src/utils/rtlUtils';

const AR = 'هذا نص عربي للتجربة';
const AR2 = 'مرحبا بكم في موقعنا';

const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const isRTL = (el: Element) => el.getAttribute('dir') === 'rtl';

beforeEach(() => {
  document.body.innerHTML = '';
  document.body.removeAttribute('dir');
  document.body.removeAttribute('style');
});

describe('runRTLFix', () => {
  it('never flips <body> when Arabic is spread across the page', () => {
    document.body.innerHTML = `
      <header id="nav"><p id="en">Home About Contact</p></header>
      <main><article><p id="a1">${AR}</p></article></main>
      <footer><div id="a2">${AR2}</div></footer>`;

    const flipped = runRTLFix(document);

    expect(isRTL(document.body)).toBe(false);
    expect(isRTL(document.documentElement)).toBe(false);
    expect(flipped).toEqual([$('#a1'), $('#a2')]);
    expect(isRTL($('#en'))).toBe(false);
    expect(isRTL($('#nav'))).toBe(false);
  });

  it('flips the nearest block, not an inline wrapper', () => {
    document.body.innerHTML = `<div id="card"><p id="p"><strong>${AR}</strong> <a href="#">${AR2}</a></p></div>`;
    expect(runRTLFix(document)).toEqual([$('#p')]);
    expect(isRTL($('strong'))).toBe(false);
    expect(isRTL($('#card'))).toBe(false);
    expect($('#p').style.textAlign).toBe('right');
  });

  it('leaves mostly-English blocks alone when they quote an Arabic word', () => {
    document.body.innerHTML = `<p id="p">The Arabic word for peace is سلام and it is used as a greeting.</p>`;
    expect(runRTLFix(document)).toEqual([]);
    expect(isRTL($('#p'))).toBe(false);
  });

  it('respects a dir attribute the page author already set', () => {
    document.body.innerHTML = `<p id="p" dir="ltr">${AR}</p>`;
    expect(runRTLFix(document)).toEqual([]);
    expect($('#p').getAttribute('dir')).toBe('ltr');
  });

  it('ignores Arabic inside script and style tags', () => {
    document.body.innerHTML = `<div id="d"><script>var s = "${AR}";</script><p>English only</p></div>`;
    expect(runRTLFix(document)).toEqual([]);
  });

  it('skips Arabic text placed directly in <body>', () => {
    document.body.innerHTML = `${AR}<p id="en">English</p>`;
    expect(runRTLFix(document)).toEqual([]);
    expect(isRTL(document.body)).toBe(false);
  });

  it('stays inside the given root element', () => {
    document.body.innerHTML = `<div id="root"><span id="s">${AR}</span></div><p id="out">${AR2}</p>`;
    const flipped = runRTLFix($('#root'));
    expect(flipped).toEqual([$('#root')]);
    expect(isRTL($('#out'))).toBe(false);
  });

  it('is idempotent across repeated runs', () => {
    document.body.innerHTML = `<p id="p">${AR}</p>`;
    runRTLFix(document);
    expect(runRTLFix(document)).toEqual([$('#p')]);
    expect(applyRTL($('#p'))).toBe(false);
  });

  it('handles Arabic in table cells and list items separately', () => {
    document.body.innerHTML = `
      <table><tr><td id="c1">${AR}</td><td id="c2">Price</td></tr></table>
      <ul id="ul"><li id="l1">${AR2}</li><li id="l2">Item</li></ul>`;
    // The list is mostly Arabic, so it is flipped too (bullets on the right).
    expect(runRTLFix(document)).toEqual([$('#c1'), $('#l1'), $('#ul')]);
    expect(isRTL($('#l2'))).toBe(false);
  });
});

describe('helpers', () => {
  it('isMostlyArabic compares Arabic and Latin letter counts', () => {
    expect(isMostlyArabic(AR)).toBe(true);
    expect(isMostlyArabic(`${AR} (PDF)`)).toBe(true);
    expect(isMostlyArabic('Hello سلام world')).toBe(false);
    expect(isMostlyArabic('12345')).toBe(false);
  });

  it('findBlockContainer never returns a page root', () => {
    document.body.innerHTML = `<span id="s">${AR}</span>`;
    expect(findBlockContainer($('#s'))).toBeNull();
  });

  it('findRTLContainers deduplicates blocks with several Arabic nodes', () => {
    document.body.innerHTML = `<p id="p">${AR}<br>${AR2}<em>${AR}</em></p>`;
    expect(findRTLContainers(document)).toEqual([$('#p')]);
  });
});

describe('LTR overrides', () => {
  it('never flips blocks inside an element the user set to LTR', () => {
    document.body.innerHTML = `
      <div id="ltr"><p id="inner">${AR}</p></div>
      <p id="outer">${AR2}</p>`;
    applyLTR($('#ltr'));
    expect(runRTLFix(document)).toEqual([$('#outer')]);
    expect(isRTL($('#inner'))).toBe(false);
    expect($('#ltr').getAttribute('dir')).toBe('ltr');
  });
});

describe('lists (bullets and numbers on the right)', () => {
  it('flips a ul/ol whose items hold Arabic paragraphs (AI Studio markup)', () => {
    document.body.innerHTML = `
      <h3 id="h">١. ${AR}</h3>
      <ul id="ul"><li id="li1"><p id="p1"><strong>${AR}:</strong> ${AR2}</p></li><li><p>${AR2}</p></li></ul>
      <ol id="ol"><li><p>${AR}</p></li><li><p>${AR2}</p></li></ol>`;
    runRTLFix(document);
    expect(isRTL($('#ul'))).toBe(true);
    expect(isRTL($('#ol'))).toBe(true);
    expect(isRTL($('#p1'))).toBe(true);
    expect(isRTL($('#h'))).toBe(true);
    expect(isRTL(document.body)).toBe(false);
  });

  it('flips a list whose items hold Arabic text directly', () => {
    document.body.innerHTML = `<ol id="ol"><li id="a">${AR}</li><li>${AR2}</li></ol>`;
    runRTLFix(document);
    expect(isRTL($('#ol'))).toBe(true);
    expect(isRTL($('#a'))).toBe(true);
    expect($('#a').style.listStylePosition).toBe('');
  });

  it('flips nested Arabic lists, each on its own', () => {
    document.body.innerHTML = `
      <ul id="outer"><li><p>${AR}</p>
        <ul id="inner"><li><p>${AR2}</p></li></ul>
      </li></ul>`;
    runRTLFix(document);
    expect(isRTL($('#outer'))).toBe(true);
    expect(isRTL($('#inner'))).toBe(true);
  });

  it('keeps an English outer list LTR around a nested Arabic list', () => {
    document.body.innerHTML = `
      <ul id="outer"><li><p>Introduction to the topic and a long English explanation here</p>
        <ul id="inner"><li><p>${AR}</p></li></ul>
      </li><li><p>Another English item with plenty of words in it</p></li></ul>`;
    runRTLFix(document);
    expect(isRTL($('#outer'))).toBe(false);
    expect(isRTL($('#inner'))).toBe(true);
  });

  it('flips a mostly-Arabic list that has one English item', () => {
    document.body.innerHTML = `<ul id="ul"><li>${AR}</li><li>${AR2}</li><li id="en">Docs</li></ul>`;
    runRTLFix(document);
    expect(isRTL($('#ul'))).toBe(true);
    expect($('#en').hasAttribute('dir')).toBe(false);
  });

  it('keeps an English list LTR and draws the bullet of its one Arabic item inside it', () => {
    document.body.innerHTML = `
      <ul id="ul"><li>First English item here</li><li id="ar">${AR}</li><li>Third English item here</li></ul>`;
    runRTLFix(document);
    expect(isRTL($('#ul'))).toBe(false);
    expect(isRTL($('#ar'))).toBe(true);
    expect($('#ar').style.listStylePosition).toBe('inside');
  });

  it('moves the bullet back outside once the whole list turns Arabic', () => {
    document.body.innerHTML = `<ul id="ul"><li id="ar">${AR}</li><li>First English item</li><li>Second English item</li></ul>`;
    runRTLFix(document);
    expect($('#ar').style.listStylePosition).toBe('inside');
    $('#ul').insertAdjacentHTML('beforeend', `<li>${AR2}</li><li>${AR}</li>`);
    runRTLFix(document);
    expect(isRTL($('#ul'))).toBe(true);
    expect($('#ar').style.listStylePosition).toBe('');
  });

  it('leaves English-only lists on the same page alone', () => {
    document.body.innerHTML = `
      <ul id="ar"><li>${AR}</li></ul>
      <ul id="en"><li>Plain English item</li></ul>`;
    runRTLFix(document);
    expect(isRTL($('#ar'))).toBe(true);
    expect($('#en').hasAttribute('dir')).toBe(false);
  });

  it('respects a list direction set by the page or the user', () => {
    document.body.innerHTML = `<ul id="ul" dir="ltr"><li><p id="p">${AR}</p></li></ul>`;
    runRTLFix(document);
    expect($('#ul').getAttribute('dir')).toBe('ltr');
    expect(isRTL($('#p'))).toBe(true);
  });
});

describe('AI Studio answer with source links (real page markup)', () => {
  const fixture = readFileSync(join(__dirname, 'fixtures/aistudio-sources-list.html'), 'utf8');

  it('flips the numbered list, every nested list and the item that is mostly a link', () => {
    document.body.innerHTML = fixture;
    runRTLFix(document);
    for (const id of ['sources', 'sub1', 'sub2', 'sub3', 'link-p']) expect(isRTL($(`#${id}`)), id).toBe(true);
    expect(isRTL(document.body)).toBe(false);
  });
  it('works the same when the answer streams in item by item', () => {
    document.body.innerHTML = '<div id="answer"></div>';
    const wrapper = document.createElement('div');
    wrapper.innerHTML = fixture;
    const ol = wrapper.querySelector('ol')!;
    const items = [...ol.querySelectorAll(':scope > ms-cmark-node > li')];
    items.forEach((li) => li.remove());
    $('#answer').append(ol);
    for (const li of items) {
      ol.firstElementChild!.append(li);
      runRTLFix(document);
    }
    for (const id of ['sources', 'sub1', 'sub2', 'sub3', 'link-p']) expect(isRTL($(`#${id}`)), id).toBe(true);
  });

  it('does not count web addresses as English words', () => {
    expect(isMostlyArabic(`${AR}: https://example.com/a/very/long/english/looking/path?with=lots&of=letters`)).toBe(true);
    expect(isMostlyArabic('See www.example.com for the full English documentation, سلام')).toBe(false);
  });

  it('judges a list by its items, so one long English item does not outvote the rest', () => {
    document.body.innerHTML = `
      <ol id="ol"><li><p>${AR}</p></li><li><p>${AR2}</p></li>
      <li><p>A rather long English sentence that has many more letters than the Arabic items above</p></li></ol>`;
    runRTLFix(document);
    expect(isRTL($('#ol'))).toBe(true);
  });
});

describe('numbered list whose items start with inline code (AI Studio, real page markup)', () => {
  const fixture = readFileSync(join(__dirname, 'fixtures/aistudio-numbered-codes.html'), 'utf8');

  it('puts the numbers on the right and flips every item title', () => {
    document.body.innerHTML = fixture;
    runRTLFix(document);
    expect(isRTL($('#mutations'))).toBe(true);
    for (const n of [1, 2, 3, 4, 5]) {
      expect(isRTL($(`#m${n}-title`)), `m${n}-title`).toBe(true);
      expect(isRTL($(`#m${n}-sub`)), `m${n}-sub`).toBe(true);
    }
    expect(isRTL($('#answer'))).toBe(false);
    expect(isRTL(document.body)).toBe(false);
  });

  it('does not count inline code as English words', () => {
    document.body.innerHTML = `<p id="p"><code>FBXW7 R465C</code> (بنسبة 26.4%)</p>`;
    expect(proseText($('#p'))).toBe(' (بنسبة 26.4%)');
    runRTLFix(document);
    expect(isRTL($('#p'))).toBe(true);
  });

  it('still keeps an English code block left-to-right even with an Arabic comment', () => {
    document.body.innerHTML = `<pre id="pre"><code>const total = items.reduce((a, b) => a + b, 0); // المجموع</code></pre>`;
    runRTLFix(document);
    expect(isRTL($('#pre'))).toBe(false);
  });

  it('keeps an English sentence with inline code left-to-right', () => {
    document.body.innerHTML = `<p id="p">Run <code>npm install</code> to install everything, then سلام</p>`;
    runRTLFix(document);
    expect(isRTL($('#p'))).toBe(false);
  });
});

describe('Arabic heading with long English terms (AI Studio, real page markup)', () => {
  const fixture = readFileSync(join(__dirname, 'fixtures/aistudio-english-terms-headings.html'), 'utf8');

  it('flips all three numbered headings', () => {
    document.body.innerHTML = fixture;
    runRTLFix(document);
    for (const id of ['h1', 'h2', 'h3']) expect(isRTL($(`#${id}`)), id).toBe(true);
    expect(isRTL($('#answer'))).toBe(false);
  });

  it('accepts Arabic text that opens in Arabic and quotes longer English terms', () => {
    expect(isMostlyArabic('1) ميزة الـ Hotwords / Context Biasing')).toBe(true);
    expect(isMostlyArabic('شرح مبسط: Kubernetes Horizontal Autoscaling')).toBe(true);
    expect(isMostlyArabic('استفاده از\u200Cآن Kubernetes Horizontal Autoscaling')).toBe(true);
  });

  it('keeps English text that opens with or quotes Arabic words left-to-right', () => {
    expect(isMostlyArabic('سلام is the Arabic word for peace')).toBe(false);
    expect(isMostlyArabic('السلام عليكم is a common greeting that means peace be upon you')).toBe(false);
    expect(isMostlyArabic('Kubernetes Autoscaling: شرح مبسط')).toBe(false);
    expect(isMostlyArabic('سلام، Kubernetes')).toBe(false);
  });
});
