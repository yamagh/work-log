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

  // lockedLevelsFor(rec, lv) — upper levels (before lv) that are empty.
  function lockedLevelsFor(rec, lv) {
    const idx = LEVELS.indexOf(lv);
    return idx < 0 ? [] : LEVELS.slice(0, idx).filter(u => !(rec[u] || '').trim());
  }

  // lockedAlertMessage(rec, lv) — the standard locked-level alert wording.
  function lockedAlertMessage(rec, lv) {
    const missing = lockedLevelsFor(rec, lv).map(u => u.toUpperCase()).join(', ');
    return `${lv.toUpperCase()} は上位レベル（${missing}）が未入力のため編集できません`;
  }

  // applyValue(rec, step, raw, { parseTime, fmtTime }) — validate + apply a cell value to
  // rec in place. Returns { ok: true, field, level, normalized } on success, or
  // { ok: false, reason: 'invalid'|'locked', error?, level? } otherwise.
  function applyValue(rec, step, raw, { parseTime, fmtTime }) {
    const field = stepField(step);
    const level = stepLevel(step);
    const result = validateEdit(field, raw, { parseTime, fmtTime });
    if (!result.ok) return { ok: false, reason: 'invalid', error: result.error, field, level };
    if (field === 'punk') {
      if (levelLocked(rec, level)) return { ok: false, reason: 'locked', level, field };
      rec[level] = result.normalized;
    } else {
      rec[field] = result.normalized;
    }
    return { ok: true, field, level, normalized: result.normalized };
  }

  return { LEVELS, EDITABLE_STEPS, stepField, stepLevel, navSteps, navStepsFor, defaultStep, hidesDateColumn, stepValue, nextStep, nextUnlockedStep, levelLocked, validateEdit, lockedLevelsFor, lockedAlertMessage, applyValue };
})();

globalThis.EditFlow = EditFlow;

if (typeof module !== 'undefined' && module.exports) module.exports = EditFlow;
