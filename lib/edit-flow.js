'use strict';
// Pure editing-flow logic: step order, step field/level derivation, next-step
// navigation, and commit-time validation. No DOM, no state — unit-testable.
const EditFlow = (() => {
  const LEVELS = ['l1', 'l2', 'l3', 'l4', 'l5'];
  const EDITABLE_STEPS = ['date', 'start', 'end', ...LEVELS.map(l => `punk:${l}`), 'title', 'note'];

  function stepField(step) { return step.startsWith('punk:') ? 'punk' : step; }
  function stepLevel(step) { return step.startsWith('punk:') ? step.slice(5) : undefined; }

  // The list of selectable steps. The date column is hidden (and thus not
  // navigable) when a date filter is active and no search query is present.
  function navSteps({ filterDate, searchQuery } = {}) {
    const steps = ['date', 'start', 'end', ...LEVELS.map(l => `punk:${l}`), 'title'];
    if (filterDate && !searchQuery) return steps.filter(s => s !== 'date');
    return steps;
  }

  function defaultStep({ filterDate, searchQuery } = {}) {
    return (filterDate && !searchQuery) ? 'start' : 'date';
  }

  function hidesDateColumn({ filterDate, searchQuery } = {}) {
    return !!(filterDate && !searchQuery);
  }

  function stepValue(rec, step) {
    if (step.startsWith('punk:')) return rec[step.slice(5)] || '';
    if (step === 'date' || step === 'start' || step === 'end' || step === 'title') return rec[step] || '';
    return '';
  }

  // A level is locked while any of its upper levels are empty.
  function levelLocked(rec, lv) {
    const idx = LEVELS.indexOf(lv);
    if (idx < 0) return false;
    return LEVELS.slice(0, idx).some(u => !((rec[u] || '') + '').trim());
  }

  // navSteps filtered so locked punk levels for this record are excluded.
  function navStepsFor(rec, { filterDate, searchQuery } = {}) {
    return navSteps({ filterDate, searchQuery }).filter(s =>
      !(s.startsWith('punk:') && levelLocked(rec, s.slice(5))));
  }

  // nextStep that skips punk levels locked for this record.
  function nextUnlockedStep(currentStep, backwards, rec) {
    let step = currentStep;
    for (let i = 0; i < LEVELS.length + 3; i++) {
      const next = nextStep(step, backwards);
      if (next == null) return null;
      if (!(next.startsWith('punk:') && levelLocked(rec, next.slice(5)))) return next;
      step = next;
    }
    return null;
  }

  function nextStep(currentStep, backwards) {
    const idx = EDITABLE_STEPS.indexOf(currentStep);
    if (idx < 0) return null;
    return EDITABLE_STEPS[backwards ? idx - 1 : idx + 1] ?? null;
  }

  // validateEdit(field, value, { parseTime, fmtTime }) — pure validation +
  // normalization for commitEdit. Returns { ok: true, normalized } or
  // { ok: false, error }.
  function validateEdit(field, value, { parseTime, fmtTime }) {
    const v = field === 'date' ? value : value.trim();
    if (field === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return { ok: false, error: 'Date を正しく入力してください' };
      return { ok: true, normalized: v };
    }
    if (field === 'start' || field === 'end') {
      const parsed = parseTime(v);
      if (v && parsed == null) return { ok: false, error: 'Start/End は 0945 または 09:45 形式で入力してください' };
      return { ok: true, normalized: parsed == null ? '' : fmtTime(parsed) };
    }
    return { ok: true, normalized: v };
  }

  return { LEVELS, EDITABLE_STEPS, stepField, stepLevel, navSteps, navStepsFor, defaultStep, hidesDateColumn, stepValue, nextStep, nextUnlockedStep, levelLocked, validateEdit };
})();

globalThis.EditFlow = EditFlow;

if (typeof module !== 'undefined' && module.exports) module.exports = EditFlow;
