'use strict';
// Pure visual-selection model. No DOM, no state.
const Visual = (() => {
  // visualInfo({ sorted, steps, visual }) — resolve anchor/focus against the sorted list
  // and steps; returns { rowSet, cellSet, steps, sorted, aIdx, fIdx } or null when
  // anchor/focus are not in the sorted list.
  function visualInfo({ sorted, steps, visual }) {
    if (!visual) return null;
    const aIdx = sorted.findIndex(r => r.id === visual.anchorId);
    const fIdx = sorted.findIndex(r => r.id === visual.focusId);
    if (aIdx < 0 || fIdx < 0) return null;
    const aStep = steps.includes(visual.anchorStep) ? visual.anchorStep : steps[0];
    const fStep = steps.includes(visual.focusStep) ? visual.focusStep : steps[0];
    const aI = steps.indexOf(aStep), fI = steps.indexOf(fStep);
    const rowSet = new Set(), cellSet = new Set();
    for (let i = Math.min(aIdx, fIdx); i <= Math.max(aIdx, fIdx); i++) {
      const r = sorted[i];
      if (!r) continue;
      if (visual.mode === 'row') { rowSet.add(r.id); }
      else {
        for (let j = Math.min(aI, fI); j <= Math.max(aI, fI); j++) cellSet.add(r.id + '|' + steps[j]);
      }
    }
    return { rowSet, cellSet, steps, sorted, aIdx, fIdx };
  }

  // moveFocus({ sorted, steps, visual, dRow, dStep }) — pure core of visual focus movement.
  // Returns { focusId, focusStep, idx } with idx clamped into [0, sorted.length-1].
  function moveFocus({ sorted, steps, visual, dRow, dStep }) {
    if (!visual || !sorted.length) return null;
    let idx = sorted.findIndex(r => r.id === visual.focusId);
    if (idx < 0) idx = 0;
    idx = Math.max(0, Math.min(sorted.length - 1, idx + dRow));
    let sIdx = steps.indexOf(visual.focusStep);
    if (sIdx < 0) sIdx = 0;
    sIdx = Math.max(0, Math.min(steps.length - 1, sIdx + dStep));
    return { focusId: sorted[idx].id, focusStep: steps[sIdx], idx };
  }

  // jumpTo({ sorted, target }) — pure core of jump-to-top/bottom. Returns { focusId, idx }.
  function jumpTo({ sorted, target }) {
    if (!sorted.length) return null;
    const idx = target === 'top' ? 0 : sorted.length - 1;
    return { focusId: sorted[idx].id, idx };
  }

  // visualCells(info) — flat [{ rec, step }] for every cell in the selection.
  function visualCells(info) {
    if (!info) return [];
    const out = [];
    for (const r of info.sorted) {
      for (const step of info.steps) {
        if (info.cellSet.has(r.id + '|' + step)) out.push({ rec: r, step });
      }
    }
    return out;
  }

  return { visualInfo, moveFocus, jumpTo, visualCells };
})();

globalThis.Visual = Visual;

if (typeof module !== 'undefined' && module.exports) module.exports = Visual;
