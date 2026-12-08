import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyLTR,
  applyRTL,
  findBlockContainer,
  findRTLContainers,
  isMostlyArabic,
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
      <ul><li id="l1">${AR2}</li><li id="l2">Item</li></ul>`;
    expect(runRTLFix(document)).toEqual([$('#c1'), $('#l1')]);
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
