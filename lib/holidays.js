'use strict';
// Pure holiday-rule model: rule kinds, validation, description and date
// matching. A matched date is 休み (off): excluded from trend prediction,
// visually marked in the day timeline. No DOM.
const Holidays = (() => {
  const KINDS = ['once', 'range', 'weekday', 'monthday', 'yearly'];
  const KIND_LABELS = { once: '日を指定', range: '期間指定', weekday: '曜日', monthday: '毎月', yearly: '毎年' };
  const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'];
  const FREQS = ['weekly', 'biweekly'];
  const FREQ_LABELS = { weekly: '毎週', biweekly: '隔週' };
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const MS_DAY = 86400000;

  // daysInMonth(y, m) — m is 1-based; year 2000 is a leap year so Feb = 29.
  function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }

  // matchesRule(rule, date) — true when the rule marks `date` as off.
  function matchesRule(rule, date) {
    if (!rule || typeof rule !== 'object' || !DATE_RE.test(date || '')) return false;
    if (rule.kind === 'once') return rule.date === date;
    if (rule.kind === 'range') {
      if (!DATE_RE.test(rule.start || '') || !DATE_RE.test(rule.end || '')) return false;
      return date >= rule.start && date <= rule.end;
    }
    if (!KINDS.includes(rule.kind)) return false;
    // recurring kinds honour the optional validity window
    if (rule.from && (!DATE_RE.test(rule.from) || date < rule.from)) return false;
    if (rule.to && (!DATE_RE.test(rule.to) || date > rule.to)) return false;
    if (rule.kind === 'weekday') {
      const wd = new Date(date + 'T00:00:00').getDay();
      const days = Array.isArray(rule.weekdays) ? rule.weekdays : [];
      if (!days.includes(wd)) return false;
      if (rule.freq === 'biweekly') {
        // anchored forward from `anchor`: week 0 = anchor week, parity must be even
        if (!DATE_RE.test(rule.anchor || '')) return false;
        const diff = Math.round((new Date(date + 'T00:00:00') - new Date(rule.anchor + 'T00:00:00')) / MS_DAY);
        if (diff < 0) return false;
        if (Math.floor(diff / 7) % 2 !== 0) return false;
      }
      return true;
    }
    if (rule.kind === 'monthday') {
      const dt = new Date(date + 'T00:00:00');
      const day = dt.getDate();
      if (rule.day === 'start') return day === 1;
      if (rule.day === 'end') return day === daysInMonth(dt.getFullYear(), dt.getMonth() + 1);
      return typeof rule.day === 'number' && rule.day >= 1 && rule.day <= 28 && day === rule.day;
    }
    if (rule.kind === 'yearly') {
      const dt = new Date(date + 'T00:00:00');
      if (rule.month !== dt.getMonth() + 1) return false;
      if (typeof rule.day !== 'number' || rule.day < 1 || rule.day > 31) return false;
      return dt.getDate() === rule.day && rule.day <= daysInMonth(dt.getFullYear(), rule.month);
    }
    return false;
  }

  function rulesForDate(date, rules) {
    return (rules || []).filter(r => matchesRule(r, date));
  }

  function isHoliday(date, rules) {
    return rulesForDate(date, rules).length > 0;
  }

  // mapByDay(days, rules) — Map date → array of matched rule names (names only).
  function mapByDay(days, rules) {
    const m = new Map();
    for (const d of days || []) {
      const matched = rulesForDate(d, rules);
      if (matched.length) m.set(d, matched.map(r => String(r.name || '').trim()).filter(Boolean));
    }
    return m;
  }

  // describeRule(rule) — one-line human summary for the rules list.
  function describeRule(rule) {
    if (!rule || !KINDS.includes(rule.kind)) return '（不明なルール）';
    let text;
    if (rule.kind === 'once') text = rule.date || '—';
    else if (rule.kind === 'range') text = `${rule.start || '—'} 〜 ${rule.end || '—'}`;
    else if (rule.kind === 'weekday') {
      const days = (Array.isArray(rule.weekdays) ? rule.weekdays : []).map(n => WEEKDAY_LABELS[n] ?? '?').join('・');
      text = `${FREQ_LABELS[rule.freq] || '毎週'} ${days}`;
      if (rule.freq === 'biweekly' && rule.anchor) text += `（基準 ${rule.anchor}）`;
    } else if (rule.kind === 'monthday') {
      text = `毎月 ${rule.day === 'start' ? '月初' : rule.day === 'end' ? '月末' : (rule.day ?? '?') + '日'}`;
    } else {
      text = `毎年 ${rule.month ?? '?'}/${rule.day ?? '?'}`;
    }
    if ((rule.kind === 'weekday' || rule.kind === 'monthday' || rule.kind === 'yearly') && (rule.from || rule.to)) {
      let span;
      if (rule.from && rule.to) span = `${rule.from}〜${rule.to}`;
      else if (rule.from) span = `${rule.from}〜`;
      else span = `〜${rule.to}`;
      text += `（${span}）`;
    }
    return text;
  }

  // validateRule(raw) — { ok: true, rule } with normalized fields,
  // or { ok: false, error } with a Japanese message. Recurring rules keep an
  // optional validity window (from/to); once/range never do.
  function validateRule(raw) {
    if (!raw || typeof raw !== 'object') return { ok: false, error: 'ルールが不正です' };
    const kind = raw.kind;
    if (!KINDS.includes(kind)) return { ok: false, error: 'ルールの種類が不正です' };
    const rule = { id: raw.id || '', kind, name: String(raw.name || '').trim() };
    const dateOk = v => DATE_RE.test(v || '');
    if (kind === 'once') {
      if (!dateOk(raw.date)) return { ok: false, error: '日付が不正です（YYYY-MM-DD）' };
      rule.date = raw.date;
    } else if (kind === 'range') {
      if (!dateOk(raw.start) || !dateOk(raw.end)) return { ok: false, error: '開始・終了日付が不正です' };
      if (raw.start > raw.end) return { ok: false, error: '終了日は開始日より後にしてください' };
      rule.start = raw.start;
      rule.end = raw.end;
    } else {
      const from = String(raw.from || '').trim(), to = String(raw.to || '').trim();
      if (from && !dateOk(from)) return { ok: false, error: '有効期間（開始）が不正です' };
      if (to && !dateOk(to)) return { ok: false, error: '有効期間（終了）が不正です' };
      if (from && to && from > to) return { ok: false, error: '有効期間の終了は開始より後にしてください' };
      if (from) rule.from = from;
      if (to) rule.to = to;
      if (kind === 'weekday') {
        const days = [...new Set((Array.isArray(raw.weekdays) ? raw.weekdays : []).map(Number))]
          .filter(n => Number.isInteger(n) && n >= 0 && n <= 6)
          .sort((a, b) => a - b);
        if (!days.length) return { ok: false, error: '曜日を1つ以上選択してください' };
        const freq = FREQS.includes(raw.freq) ? raw.freq : 'weekly';
        rule.weekdays = days;
        rule.freq = freq;
        if (freq === 'biweekly') {
          if (!dateOk(raw.anchor)) return { ok: false, error: '基準日が不正です（隔週ルールは基準日が必要です）' };
          rule.anchor = raw.anchor;
        }
      } else if (kind === 'monthday') {
        const d = raw.day;
        if (d === 'start' || d === 'end') rule.day = d;
        else {
          const n = Number(d);
          if (!Number.isInteger(n) || n < 1 || n > 28) return { ok: false, error: '月は1〜28日・月初・月末のいずれかを指定してください' };
          rule.day = n;
        }
      } else if (kind === 'yearly') {
        const m = Number(raw.month), d = Number(raw.day);
        if (!Number.isInteger(m) || m < 1 || m > 12) return { ok: false, error: '月が不正です' };
        if (!Number.isInteger(d) || d < 1 || d > 31) return { ok: false, error: '日が不正です' };
        if (d > daysInMonth(2000, m)) return { ok: false, error: 'その月日に該当する日はありません' };
        rule.month = m;
        rule.day = d;
      }
    }
    return { ok: true, rule };
  }

  return { KINDS, KIND_LABELS, WEEKDAY_LABELS, FREQS, FREQ_LABELS, matchesRule, rulesForDate, isHoliday, mapByDay, describeRule, validateRule };
})();

globalThis.Holidays = Holidays;

if (typeof module !== 'undefined' && module.exports) module.exports = Holidays;