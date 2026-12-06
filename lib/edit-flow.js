'use strict';
// Pure editing-flow logic: step order, step field/level derivation, next-step
// navigation, and commit-time validation. No DOM, no state — unit-testable.
const EditFlow = (() => {
  const LEVELS = ['l1', 'l2', 'l3', 'l4', 'l5'];
  const EDITABLE_STEPS = ['date', 'start', 'end', ...LEVELS.map(l => `punk:${l}`), 'title', 'note'];

  function stepField(step) { return step.startsWith('punk:') ? 'punk' : step; }
  function stepLevel(step) { return step.startsWith('punk:') ? step.slice(5) : undefined; }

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

  return { LEVELS, EDITABLE_STEPS, stepField, stepLevel, nextStep, validateEdit };
})();

globalThis.EditFlow = EditFlow;

if (typeof module !== 'undefined' && module.exports) module.exports = EditFlow;
