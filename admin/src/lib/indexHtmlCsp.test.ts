// @vitest-environment jsdom
// Security audit 2026-12, F6-03. The site's Content-Security-Policy will forbid inline
// scripts, so index.html must load every script from a file. These tests fail on the old
// index.html, which carried the theme resolver inline.
import { describe, it, expect, beforeEach } from 'vitest';
import indexHtml from '../../index.html?raw';
import themeInit from '../../public/theme-init.js?raw';

const doc = () => new DOMParser().parseFromString(indexHtml, 'text/html');

describe('index.html has no inline script (CSP script-src without unsafe-inline)', () => {
  it('every <script> has a src and no body', () => {
    const scripts = [...doc().querySelectorAll('script')];
    expect(scripts.length).toBeGreaterThan(0);
    for (const s of scripts) {
      expect(s.getAttribute('src'), s.outerHTML.slice(0, 80)).toBeTruthy();
      expect(s.textContent?.trim()).toBe('');
    }
  });

  it('no inline event handler attributes (onload=, onclick=, ...)', () => {
    for (const el of doc().querySelectorAll('*')) {
      for (const a of el.getAttributeNames()) expect(a.startsWith('on'), `${el.tagName} ${a}`).toBe(false);
    }
  });

  it('no javascript: URLs', () => {
    expect(indexHtml).not.toMatch(/javascript:/i);
  });

  it('the theme resolver runs as a plain blocking script in <head>', () => {
    const head = [...doc().head.querySelectorAll('script')].map((s) => s.outerHTML);
    const theme = head.find((h) => h.includes('src="/theme-init.js"'));
    expect(theme).toBeTruthy();
    // No async/defer/module: it must run before first paint, or a light-mode visitor sees a dark flash.
    expect(theme).not.toMatch(/async|defer|type="module"/);
  });
});

describe('theme-init.js still resolves the theme before paint', () => {
  const run = () => new Function(themeInit)();
  const clearCookie = () => {
    document.cookie = 'ev_theme=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  };
  const isDark = () => document.documentElement.classList.contains('dark');

  beforeEach(() => {
    document.documentElement.className = '';
    localStorage.clear();
    clearCookie();
  });

  it('defaults to dark when the visitor never chose', () => {
    run();
    expect(isDark()).toBe(true);
  });

  it('honours a light choice from the cross-app ev_theme cookie', () => {
    document.cookie = 'ev_theme=light; path=/';
    run();
    expect(isDark()).toBe(false);
  });

  it('honours a light choice from localStorage when there is no cookie', () => {
    localStorage.setItem('ev:color-scheme', 'light');
    run();
    expect(isDark()).toBe(false);
  });

  it('reads the cookie first: a dark cookie wins over a light localStorage value', () => {
    document.cookie = 'ev_theme=dark; path=/';
    localStorage.setItem('ev:color-scheme', 'light');
    run();
    expect(isDark()).toBe(true);
  });
});
