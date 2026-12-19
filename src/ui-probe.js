/* ui-probe: read-only measurements of the rendered page.
 * Loading this file defines window.uiProbe(). Calling it returns compact JSON for
 * the current width and UI state; keys with nothing to report are omitted.
 * It does not click, focus, submit, edit the DOM or send anything.
 * Source file. The skill ships the minified build; see README for the command.
 */
globalThis.uiProbe = () => {
  const MAX = 8;
  const all = [...document.body.querySelectorAll('*')];
  const vw = document.documentElement.clientWidth;
  const cs = (el) => getComputedStyle(el);
  // Merge repeats ("div.card > p 1.99<4.5 x3") and cap the list to keep output short.
  const list = (items) => {
    const counts = new Map();
    items.forEach((i) => counts.set(i, (counts.get(i) || 0) + 1));
    const out = [...counts].slice(0, MAX).map(([i, n]) => (n > 1 ? `${i} x${n}` : i));
    if (counts.size > MAX) out.push(`+${counts.size - MAX} more`);
    return out;
  };
  const round = (n) => Math.round(n * 100) / 100;

  const where = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.body && parts.length < 3; e = e.parentElement) {
      if (e.id) { parts.unshift('#' + e.id); break; }
      const cls = typeof e.className === 'string' && e.className.trim().split(/\s+/)[0];
      parts.unshift(e.localName + (cls ? '.' + cls : ''));
    }
    return parts.join(' > ');
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false; // also skips 1px sr-only text
    return el.checkVisibility
      ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      : cs(el).visibility !== 'hidden' && cs(el).display !== 'none';
  };
  const ownText = (el) => [...el.childNodes]
    .filter((n) => n.nodeType === 3).map((n) => n.data).join(' ').replace(/\s+/g, ' ').trim();

  // Let the browser convert any CSS colour (oklch, color-mix...) to sRGB.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const cache = new Map();
  const rgba = (color) => {
    if (!cache.has(color)) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      cache.set(color, [d[0], d[1], d[2], d[3] / 255]);
    }
    return cache.get(color);
  };
  const over = (top, under) => top.slice(0, 3)
    .map((c, i) => c * top[3] + under[i] * (1 - top[3])).concat(1);
  const luminance = (c) => {
    const [r, g, b] = c.slice(0, 3).map((v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  let assumedWhite = 0;
  // null = cannot be measured from styles (image, gradient, opacity, blend).
  const backdrop = (el) => {
    const layers = [];
    let opaque = false;
    for (let e = el; e; e = e.parentElement) {
      const s = cs(e);
      if (s.backgroundImage !== 'none' || s.opacity !== '1' || s.mixBlendMode !== 'normal') return null;
      const c = rgba(s.backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) { opaque = true; break; }
    }
    if (!opaque) {
      // Nothing paints behind this text. Browsers show white unless the page opts into dark.
      if (/dark/.test(cs(document.documentElement).colorScheme)) return null;
      assumedWhite += 1;
    }
    return layers.reduceRight((under, top) => over(top, under), [255, 255, 255, 1]);
  };

  const lowContrast = [], smallText = [], clippedText = [], unmeasured = [];
  for (const el of all) {
    const text = ownText(el);
    if (!text || !visible(el) || /^(script|style|noscript|option)$/.test(el.localName)) continue;
    const s = cs(el);
    const size = parseFloat(s.fontSize);
    const sample = text.slice(0, 30);
    if (size < 12) smallText.push(`${where(el)} ${round(size)}px`);
    if (el.scrollWidth > el.clientWidth + 1 && /hidden|clip/.test(s.overflowX)) {
      clippedText.push(`${where(el)} "${sample}"`);
    }
    if (el.closest(':disabled, [aria-disabled="true"]')) continue; // exempt in WCAG 1.4.3
    const bg = backdrop(el);
    if (!/[\p{L}\p{N}]/u.test(text)) continue; // punctuation around a link
    if (!bg) { unmeasured.push(where(el)); continue; }
    const r = ratio(over(rgba(s.color), bg), bg);
    const large = size >= 24 || (size >= 18.66 && parseInt(s.fontWeight, 10) >= 700);
    const need = large ? 3 : 4.5;
    if (r < need) lowContrast.push(`${where(el)} ${round(r)}<${need}`);
  }

  const controls = all.filter((el) => visible(el) && el.matches(
    'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=switch], [role=checkbox], [tabindex]:not([tabindex="-1"])'));
  const nameOf = (el) => {
    const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
    const fromIds = ids.map((id) => document.getElementById(id)?.textContent || '').join(' ');
    const labels = [...(el.labels || [])].map((l) => l.textContent).join(' ');
    const inner = [...el.querySelectorAll('img[alt], [aria-label], [title], svg title')]
      .map((n) => n.getAttribute('alt') || n.getAttribute('aria-label') || n.getAttribute('title') || n.textContent).join(' ');
    const isField = el.matches('input, select, textarea');
    const value = el.matches('input[type=submit], input[type=reset], input[type=button]') ? el.value || el.type : '';
    const alt = el.matches('input[type=image]') ? el.alt : '';
    return [fromIds, el.getAttribute('aria-label'), labels, isField ? '' : el.innerText ?? el.textContent, inner, value, alt, el.title]
      .map((t) => (t || '').trim()).find(Boolean) || '';
  };
  const unnamedControls = controls
    .filter((el) => !nameOf(el) && !(el.hasAttribute('tabindex') && !el.matches('a, button, input, select, textarea, [role]')))
    .map((el) => where(el) + (el.placeholder ? ' (placeholder only)' : ''));

  const targetSize = (el) => {
    const rects = [el, ...(el.labels || [])].filter(visible).map((n) => n.getBoundingClientRect());
    return { w: Math.max(...rects.map((r) => r.width)), h: Math.max(...rects.map((r) => r.height)) };
  };
  const boxes = controls.map((el) => {
    const r = el.getBoundingClientRect();
    return { el, r, cx: r.x + r.width / 2, cy: r.y + r.height / 2, ...targetSize(el) };
  });
  const inSentence = ({ el }) => el.localName === 'a' && cs(el).display === 'inline' && ownText(el.parentElement);
  const targets = boxes.filter((t) => !inSentence(t));
  const isUnder = (n) => (t) => t.w < n || t.h < n;
  // WCAG 2.5.8 spacing: a 24px circle on a small target must clear every neighbour.
  const crowded = (t) => boxes.some((o) => {
    if (o === t || o.el.contains(t.el) || t.el.contains(o.el)) return false;
    if (isUnder(24)(o)) return Math.hypot(o.cx - t.cx, o.cy - t.cy) < 24;
    const dx = Math.max(o.r.left - t.cx, 0, t.cx - o.r.right);
    const dy = Math.max(o.r.top - t.cy, 0, t.cy - o.r.bottom);
    return Math.hypot(dx, dy) < 12;
  });
  const small = targets.filter(isUnder(24)).map((t) => ({ t, tight: crowded(t) }))
    .sort((a, b) => b.tight - a.tight)
    .map(({ t, tight }) => `${where(t.el)} ${round(t.w)}x${round(t.h)}${tight ? ' crowded' : ''}`);

  const contained = (el) => {
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      if (cs(e).overflowX !== 'visible') return true;
    }
    return false;
  };
  const beyond = all.filter((el) => visible(el) && el.getBoundingClientRect().right > vw + 1 && !contained(el));
  const overflowCulprits = beyond.filter((el) => ![...el.children].some((c) => beyond.includes(c)))
    .map((el) => `${where(el)} +${Math.round(el.getBoundingClientRect().right - vw)}px`);

  const headings = all.filter((el) => /^h[1-6]$/.test(el.localName) && visible(el)).map((el) => +el.localName[1]);
  const isPanel = (el) => {
    const s = cs(el);
    return parseFloat(s.borderTopLeftRadius) >= 6 && el.getBoundingClientRect().width > 120
      && !el.matches('button, a, input, select, textarea, img, video, canvas')
      && (parseFloat(s.borderTopWidth) > 0 || s.boxShadow !== 'none');
  };
  const panels = new Set(all.filter((el) => visible(el) && isPanel(el)));
  const inPanel = (el) => {
    for (let e = el.parentElement; e; e = e.parentElement) if (panels.has(e)) return true;
    return false;
  };
  const viewport = document.querySelector('meta[name=viewport]')?.content || '';
  const some = (test) => list(all.filter((el) => visible(el) && test(el)).map(where));

  const root = document.documentElement;
  const result = {
    width: vw,
    missing: [!root.lang && 'lang', !document.title && 'title', !viewport && 'viewport meta',
      !headings.includes(1) && 'h1'].filter(Boolean),
    zoomBlocked: /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0*)?\s*(,|$)/.test(viewport),
    widerThanPage: root.scrollWidth > vw + 1,
    overflowMaskedOnRoot: [root, document.body].some((e) => /hidden|clip/.test(cs(e).overflowX)),
    overflow: list(overflowCulprits),
    lowContrast: list(lowContrast),
    contrastUnmeasured: list(unmeasured),
    contrastAssumedWhite: assumedWhite,
    under12px: list(smallText),
    clipped: list(clippedText),
    unnamed: list(unnamedControls),
    under24px: list(small),
    under44pxCount: targets.filter(isUnder(44)).length,
    headingSkips: headings.filter((h, i) => i && h > headings[i - 1] + 1).length,
    imgNoAlt: list(all.filter((el) => el.localName === 'img' && !el.hasAttribute('alt')).map(where)),
    // Signals for the reviewer to judge against the brief, not defects.
    signals: {
      gradientText: some((el) => (cs(el).backgroundClip || cs(el).webkitBackgroundClip) === 'text'),
      backdropBlur: some((el) => /blur/.test(cs(el).backdropFilter || '')),
      nestedPanels: list([...panels].filter(inPanel).map(where)),
      emoji: some((el) => el.matches('h1, h2, h3, h4, button, a') && /\p{Extended_Pictographic}/u.test(ownText(el))),
    },
    notInspected: {
      iframes: document.querySelectorAll('iframe').length,
      shadowRoots: all.filter((el) => el.shadowRoot).length,
    },
  };
  return JSON.stringify(result, (key, v) => {
    const empty = !v || (typeof v === 'object' && !Object.values(v).some((x) => (Array.isArray(x) ? x.length : x)));
    return key && empty ? undefined : v;
  });
};
