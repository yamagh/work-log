'use strict';
// Pure tree-chart model: recursive chart max and node-tree construction, plus a
// thin HTML renderer. No DOM — takes records and a read-only expanded Set.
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

  // buildTreeModel({ level, recs, expanded }) → { max, rows: [{ nodeKey, level, label, value, depth, canDrill, isOpen, children }] }
  function buildTreeModel({ level, recs, expanded }) {
    const max = Math.max(1, chartMax(level, recs));
    function build(lvl, src, depth) {
      const rows = Aggregate.byDuration(src, lvl);
      if (!rows.length) return [];
      const idx = LEVELS.indexOf(lvl);
      const nextLevel = LEVELS[idx + 1] || null;
      return rows.map(([k, v]) => {
        const nodeKey = `${lvl}:${k}`;
        const isOpen = expanded.has(nodeKey);
        const canDrill = !!nextLevel;
        const node = { nodeKey, level: lvl, label: k, value: v, depth, canDrill, isOpen, children: [] };
        if (canDrill && isOpen) {
          const childRecs = src.filter(r => (r[lvl] || '(未分類)') === k);
          node.children = build(nextLevel, childRecs, depth + 1);
        }
        return node;
      });
    }
    return { max, rows: build(level, recs, 0) };
  }

  // renderTreeHtml(model) → html string
  function renderTreeHtml({ max, rows }) {
    function renderRows(nodes) {
      let html = '';
      for (const n of nodes) {
        html += `
      <div class="bar-row${n.canDrill ? ' drillable' : ''}" data-key="${Util.escapeHtml(n.nodeKey)}" data-depth="${n.depth}" style="--ind:${n.depth * 28}px">
        <span class="tree-toggle">${n.canDrill ? (n.isOpen ? '▾' : '▸') : '·'}</span>
        <div class="bar-label" style="padding-left:var(--ind)" title="${Util.escapeHtml(n.label)}">${Util.escapeHtml(n.label)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, n.value / max * 100)}%;background:${Util.colorForValue(n.level, n.label)}"></div></div>
        <div class="bar-value">${Time.fmtDuration(n.value)}</div>
      </div>`;
        if (n.canDrill && n.isOpen) {
          html += `<div class="tree-children">${renderRows(n.children)}</div>`;
        }
      }
      return html;
    }
    return renderRows(rows);
  }

  // buildTreeHtml({ level, recs, expanded }) — returns { max, html }.
  function buildTreeHtml({ level, recs, expanded }) {
    const model = buildTreeModel({ level, recs, expanded });
    return { max: model.max, html: renderTreeHtml(model) };
  }

  return { LEVELS, chartMax, buildTreeModel, renderTreeHtml, buildTreeHtml };
})();

globalThis.Tree = Tree;

if (typeof module !== 'undefined' && module.exports) module.exports = Tree;
