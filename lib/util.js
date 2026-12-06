'use strict';
// Small pure helpers: id generation, HTML escaping, deterministic color.
const Util = (() => {
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function colorForValue(lv, value) {
    const hue = hashStr(lv + ':' + value) % 360;
    return `hsl(${hue}, 68%, 52%)`;
  }

  return { uid, escapeHtml, hashStr, colorForValue };
})();

globalThis.Util = Util;

if (typeof module !== 'undefined' && module.exports) module.exports = Util;
