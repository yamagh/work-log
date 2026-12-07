'use strict';
// Pure tree-chart model: recursive chart max and HTML tree-row construction.
// No DOM — takes records and a read-only expanded Set.
const Tree = (() => {
  const Aggregate = (typeof module !== 'undefined' && module.exports) ? require('./aggregate.js') : globalThis.Aggregate;
  const Util = (typeof module !== 'undefined' && module.exports) ? require('./util.js') : globalThis.Util;
  const Time = (typeof module !== 'undefined' && module.exports) ? require('./time.js') : globalThis.Time;
  const EditFlow = (typeof module !== 'undefined' && module.exports) ? require('./edit-flow.js') : globalThis.EditFlow;

  const LEVELS = EditFlow.LEVELS;

  // Recursive max duration across all levels (one consistent scale).
  function chartMax(level, recs) {
    const rows = Aggregate.byDuration(recs, level);
    let m = rows.reduce((a, [, v]) => Math.max(a, v), 0);
    const idx = LEVELS.indexOf(level);
    const nextLevel = LEVELS[idx + 1] || null;
    if (nextLevel) {
      for (const [k] of rows) {
        const childRecs = recs.filter(r => (r[level] || '(未分類)') === k);
        m = Math.max(m, chartMax(nextLevel, childRecs));
      }
    }
    return m;
  }

  function renderTreeLevel(level, recs, depth, { expanded, max }) {
    const idx = LEVELS.indexOf(level);
    const nextLevel = LEVELS[idx + 1] || null;
    const rows = Aggregate.byDuration(recs, level);
    if (!rows.length) return '';
    let html = '';
    for (const [k, v] of rows) {
      const nodeKey = `${level}:${k}`;
      const isOpen = expanded.has(nodeKey);
      const canDrill = !!nextLevel;
      html += `
      <div class="bar-row${canDrill ? ' drillable' : ''}" data-key="${Util.escapeHtml(nodeKey)}" data-depth="${depth}" style="--ind:${depth * 28}px">
        <span class="tree-toggle">${canDrill ? (isOpen ? '▾' : '▸') : '·'}</span>
        <div class="bar-label" style="padding-left:var(--ind)" title="${Util.escapeHtml(k)}">${Util.escapeHtml(k)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, v / max * 100)}%;background:${Util.colorForValue(level, k)}"></div></div>
        <div class="bar-value">${Time.fmtDuration(v)}</div>
      </div>`;
      if (canDrill && isOpen) {
        const childRecs = recs.filter(r => (r[level] || '(未分類)') === k);
        html += `<div class="tree-children">${renderTreeLevel(nextLevel, childRecs, depth + 1, { expanded, max })}</div>`;
      }
    }
    return html;
  }

  // buildTreeHtml({ level, recs, expanded }) — returns { max, html }.
  function buildTreeHtml({ level, recs, expanded }) {
    const max = Math.max(1, chartMax(level, recs));
    const html = renderTreeLevel(level, recs, 0, { expanded, max });
    return { max, html };
  }

  return { LEVELS, chartMax, renderTreeLevel, buildTreeHtml };
})();

globalThis.Tree = Tree;

if (typeof module !== 'undefined' && module.exports) module.exports = Tree;
