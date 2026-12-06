'use strict';

const STORAGE_KEY = 'work-log-records-v1';
const LEVELS = ['l1', 'l2', 'l3', 'l4', 'l5'];

// 表示中のログが持つ最も深いレベル +1 までを表示対象にする（L5 は上限）
function visibleLevels() {
  let max = 0;
  for (const r of filteredRecords()) {
    for (let i = 0; i < LEVELS.length; i++) {
      if (r[LEVELS[i]] && String(r[LEVELS[i]]).trim()) max = Math.max(max, i + 1);
    }
  }
  const n = Math.min(LEVELS.length, max + 1);
  return LEVELS.slice(0, Math.max(n, 1));
}
function editableFields(levels) {
  return ['date', 'start', 'end', ...levels, 'title', 'note'];
}

// ---------- utils ----------
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function pad2(n) { return String(n).padStart(2, '0'); }
function parseTime(s) {
  if (!s) return null;
  const m = s.trim().match(/^(\d{1,2}):?(\d{2})$/);
  if (!m) return null;
  const h = +m[1], min = +m[2];
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}
function fmtTime(min) {
  if (min == null) return '';
  return `${pad2(Math.floor(min / 60))}${pad2(min % 60)}`;
}
function fmtTimeColon(min) {
  if (min == null) return '';
  if (min >= 1440) return '24:00';
  return `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`;
}
function fmtDuration(min) {
  if (min == null) return '—';
  const abs = Math.abs(min);
  const h = Math.floor(abs / 60), m = abs % 60;
  return h > 0 ? `${h}h ${pad2(m)}m` : `${m}m`;
}
function shiftDate(d, days) {
  const dt = new Date(d + 'T00:00:00');
  dt.setDate(dt.getDate() + days);
  return toStr(dt);
}

function fmtDateLabel(d) {
  const dt = new Date(d + 'T00:00:00');
  return `${dt.getFullYear()}/${pad2(dt.getMonth() + 1)}/${pad2(dt.getDate())} (${['日','月','火','水','木','金','土'][dt.getDay()]})`;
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

function toStr(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// ---------- state ----------
let records = load();
let selectedId = null;
let editing = null; // { id, field }
function loadAggPeriod() {
  const v = localStorage.getItem('work-log-agg-period');
  return ['day', 'week', 'month'].includes(v) ? v : 'week';
}
function loadFilterDate() {
  const v = localStorage.getItem('work-log-filter-date');
  return /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '';
}
function savePrefs() {
  localStorage.setItem('work-log-agg-period', aggPeriod);
  localStorage.setItem('work-log-filter-date', filterDate);
  localStorage.setItem('work-log-color-level', colorLevel);
}
let aggPeriod = loadAggPeriod();
function loadColorLevel() {
  const v = localStorage.getItem('work-log-color-level');
  return LEVELS.includes(v) ? v : 'l1';
}
let colorLevel = loadColorLevel();
let expanded = new Set(); // ツリー表示で展開中のノードキー `level:value`
let filterDate = loadFilterDate(); // '' = 全期間
let page = 1;
const PAGE_SIZE = 20;
let tableWide = localStorage.getItem('work-log-table-wide') === '1';
const TIMELINE_KEY = 'work-log-timeline-range';

function parseTimeFull(s) {
  if (!s) return null;
  const m = s.trim().match(/^(\d{1,2}):?(\d{2})$/);
  if (!m) return null;
  const h = +m[1], min = +m[2];
  if (min > 59) return null;
  if (h === 24 && min === 0) return 1440;
  if (h > 23) return null;
  return h * 60 + min;
}
function loadTimelineRange() {
  try {
    const raw = localStorage.getItem(TIMELINE_KEY);
    if (!raw) return { start: 0, end: 1440 };
    const d = JSON.parse(raw);
    const st = parseTimeFull(d.start), en = parseTimeFull(d.end);
    if (st == null || en == null || st >= en) return { start: 0, end: 1440 };
    return { start: st, end: en };
  } catch { return { start: 0, end: 1440 }; }
}
let timelineRange = loadTimelineRange();
function saveTimelineRange() {
  localStorage.setItem(TIMELINE_KEY, JSON.stringify({ start: fmtTime(timelineRange.start), end: fmtTime(timelineRange.end) }));
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : (data.records || []);
  } catch { return []; }
}
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

// ---------- DOM ----------
const $ = id => document.getElementById(id);

// ---------- rendering ----------
function filteredRecords() {
  return filterDate ? records.filter(r => r.date === filterDate) : records;
}

function sortedRecords() {
  if (filterDate) {
    return [...filteredRecords()].sort((a, b) => (parseTime(a.start) ?? Infinity) - (parseTime(b.start) ?? Infinity));
  }
  return [...filteredRecords()].sort((a, b) => b.date.localeCompare(a.date) || (parseTime(b.start) ?? 0) - (parseTime(a.start) ?? 0));
}

function renderHeader(levels) {
  const colgroup = $('record-colgroup');
  colgroup.innerHTML = '<col class="col-date" style="width:100px"><col style="width:50px"><col style="width:50px"><col style="width:80px">' + levels.map(() => '<col>').join('') + '<col><col>';
  const thead = $('record-thead');
  thead.innerHTML = `<tr><th>Date</th><th>Start</th><th>End</th><th>時間</th>${levels.map(lv => `<th>${lv.toUpperCase()}</th>`).join('')}<th>Title</th><th>Note</th></tr>`;
}

function renderList() {
  const levels = visibleLevels();
  renderHeader(levels);
  const tbody = $('record-tbody');
  tbody.innerHTML = '';
  const sorted = sortedRecords();
  const total = records.length;
  $('list-count').textContent = filterDate ? `(${sorted.length}件 / ${total}件)` : `(${sorted.length}件)`;
  $('filter-date').value = filterDate;
  $('btn-filter-clear').hidden = !filterDate;
  $('record-table').classList.toggle('filtering', !!filterDate);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  if (page > totalPages) page = totalPages;
  if (page < 1) page = 1;
  const paged = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  $('list-empty').hidden = sorted.length > 0;
  $('page-info').textContent = sorted.length ? `ページ ${page} / ${totalPages}（全${sorted.length}件）` : '';
  $('btn-page-prev').disabled = page <= 1;
  $('btn-page-next').disabled = page >= totalPages;

  for (const r of paged) {
    const tr = document.createElement('tr');
    tr.dataset.id = r.id;
    if (r.id === selectedId) tr.classList.add('selected');
    if (editing && editing.id === r.id) tr.classList.add('editing');

    const dur = durationMin(r);
    const durText = dur == null ? '—' : fmtDuration(dur);
    const durClass = dur != null && dur < 0 ? 'negative' : '';

    const tdDate = tdEditable(r, 'date', r.date || '');
    const tdStart = tdEditable(r, 'start', r.start ? fmtTime(parseTime(r.start)) : '');
    const tdEnd = tdEditable(r, 'end', r.end ? fmtTime(parseTime(r.end)) : '');
    const tdDur = document.createElement('td');
    tdDur.innerHTML = `<span class="${durClass}">${durText}</span>`;

    const tds = [tdDate, tdStart, tdEnd, tdDur];
    for (const lv of levels) tds.push(tdEditable(r, lv, r[lv] || ''));
    tds.push(tdEditable(r, 'title', r.title || ''));
    tds.push(tdEditable(r, 'note', r.note || ''));
    for (const td of tds) tr.appendChild(td);

    tr.addEventListener('click', e => {
      if (e.target.closest('input')) return;
      if (e.target.closest('td.editable')) return; // handled by cell
      selectedId = r.id;
      renderList();
    });
    tbody.appendChild(tr);
  }
}

function tdEditable(rec, field, value) {
  const td = document.createElement('td');
  td.dataset.field = field;
  if (editing && editing.id === rec.id && editing.field === field) {
    td.appendChild(buildEditor(rec, field, value));
  } else {
    td.classList.add('editable');
    td.textContent = value || '';
    td.title = value || '（クリックして編集）';
    td.addEventListener('click', () => {
      selectedId = rec.id;
      editing = { id: rec.id, field };
      renderList();
      const row = document.querySelector(`#record-tbody tr[data-id="${rec.id}"]`);
      const cell = row && row.querySelector(`td[data-field="${field}"] input`);
      if (cell) { cell.focus(); cell.select?.(); }
    });
  }
  return td;
}

function buildEditor(rec, field, value) {
  const input = document.createElement('input');
  if (field === 'date') {
    input.type = 'date';
    input.value = rec.date || todayStr();
  } else if (field === 'start' || field === 'end') {
    input.type = 'text';
    input.placeholder = '0945';
    input.maxLength = 5;
    input.value = rec[field] ? fmtTime(parseTime(rec[field])) : '';
  } else {
    input.type = 'text';
    input.value = value || '';
    if (field === 'note') input.placeholder = '備考';
    if (field === 'title') input.placeholder = '作業タイトル';
  }
  if (field.startsWith('l') && LEVELS.includes(field)) input.setAttribute('list', `dl-${field}`);
  input.className = 'cell-editor';

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commitEdit(rec, field, input.value); }
    else if (e.key === 'Escape') { e.preventDefault(); editing = null; renderList(); }
    else if (e.key === 'Tab') { e.preventDefault(); commitEdit(rec, field, input.value); moveToNextCell(rec, field, e.shiftKey); }
  });
  input.addEventListener('blur', () => {
    if (editing && editing.id === rec.id && editing.field === field) {
      commitEdit(rec, field, input.value);
    }
  });
  return input;
}

function refocusEditor(id, field) {
  editing = { id, field };
  renderList();
  const row = document.querySelector(`#record-tbody tr[data-id="${id}"]`);
  const cell = row && row.querySelector(`td[data-field="${field}"] input`);
  if (cell) { cell.focus(); cell.select?.(); }
}

function moveToNextCell(rec, field, backwards) {
  const fields = editableFields(visibleLevels());
  const idx = fields.indexOf(field);
  const next = fields[backwards ? idx - 1 : idx + 1];
  if (next) {
    editing = { id: rec.id, field: next };
    renderList();
    const row = document.querySelector(`#record-tbody tr[data-id="${rec.id}"]`);
    const cell = row && row.querySelector(`td[data-field="${next}"] input`);
    if (cell) { cell.focus(); cell.select?.(); }
  } else {
    editing = null;
    renderList();
  }
}

function durationMin(r) {
  const s = parseTime(r.start), e = parseTime(r.end);
  if (s == null || e == null) return null;
  return e - s;
}

function commitEdit(rec, field, raw) {
  const value = field === 'date' ? raw : raw.trim();
  // validation
  if (field === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    alert('Date を正しく入力してください');
    refocusEditor(rec.id, field);
    return;
  }
  if (field === 'start' || field === 'end') {
    const parsed = parseTime(value);
    if (value && parsed == null) {
      alert('Start/End は 0945 または 09:45 形式で入力してください');
      refocusEditor(rec.id, field);
      return;
    }
    rec[field] = parsed == null ? '' : fmtTime(parsed);
  } else {
    rec[field] = value;
  }
  save();
  editing = null;
  selectedId = rec.id;
  renderList();
  renderAggregation();
  renderDatalists();
}

function renderDatalists() {
  for (const lv of LEVELS) {
    const dl = $(`dl-${lv}`);
    dl.innerHTML = '';
    const vals = [...new Set(records.map(r => r[lv]).filter(Boolean))].sort();
    for (const v of vals) {
      const o = document.createElement('option');
      o.value = v;
      dl.appendChild(o);
    }
  }
}

// ---------- aggregation ----------
function periodRange(period, anchor) {
  const d = new Date(anchor + 'T00:00:00');
  if (period === 'day') return { start: anchor, end: anchor };
  if (period === 'week') {
    const day = d.getDay();
    const diff = (day + 6) % 7;
    const start = new Date(d); start.setDate(d.getDate() - diff);
    const end = new Date(start); end.setDate(start.getDate() + 6);
    return { start: toStr(start), end: toStr(end) };
  }
  const start = `${anchor.slice(0, 7)}-01`;
  const endD = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { start, end: toStr(endD) };
}

function renderAggregation() {
  savePrefs();
  const anchor = filterDate || todayStr();
  const { start, end } = periodRange(aggPeriod, anchor);
  $('agg-period').value = aggPeriod;
  $('agg-color-level').value = colorLevel;
  $('agg-range').textContent = `${fmtDateLabel(start)} 〜 ${fmtDateLabel(end)}`;

  const inRange = records.filter(r => r.date >= start && r.date <= end);
  let totalMin = 0, count = 0, bad = 0;
  for (const r of inRange) {
    const d = durationMin(r);
    if (d == null) continue;
    count++;
    if (d < 0) bad++;
    totalMin += d;
  }
  $('agg-total').innerHTML = `${fmtDuration(totalMin)} <small>${count}件</small>${bad ? ` <small class="negative">(${bad}件は終了<開始)</small>` : ''}`;

  const lvIdx = LEVELS.indexOf(colorLevel);
  const validLevels = new Set(LEVELS.slice(lvIdx));
  for (const k of [...expanded]) {
    const lv = k.split(':')[0];
    if (!validLevels.has(lv)) expanded.delete(k);
  }

  const byDuration = (recs, level) => {
    const m = new Map();
    for (const r of recs) {
      const d = durationMin(r);
      if (d == null) continue;
      const key = r[level] || '(未分類)';
      m.set(key, (m.get(key) || 0) + d);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  };

  const renderTreeLevel = (level, recs, depth) => {
    const idx = LEVELS.indexOf(level);
    const nextLevel = LEVELS[idx + 1] || null;
    const rows = byDuration(recs, level);
    if (!rows.length) return '';
    const max = Math.max(...rows.map(x => x[1]), 1);
    let html = '';
    for (const [k, v] of rows) {
      const nodeKey = `${level}:${k}`;
      const isOpen = expanded.has(nodeKey);
      const canDrill = !!nextLevel;
      html += `
      <div class="bar-row${canDrill ? ' drillable' : ''}" data-key="${escapeHtml(nodeKey)}" data-depth="${depth}" style="padding-left:${depth * 28}px">
        <span class="tree-toggle">${canDrill ? (isOpen ? '▾' : '▸') : '·'}</span>
        <div class="bar-label" title="${escapeHtml(k)}">${escapeHtml(k)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, v / max * 100)}%;background:${colorForValue(level, k)}"></div></div>
        <div class="bar-value">${fmtDuration(v)}</div>
      </div>`;
      if (canDrill && isOpen) {
        const childRecs = recs.filter(r => (r[level] || '(未分類)') === k);
        html += `<div class="tree-children">${renderTreeLevel(nextLevel, childRecs, depth + 1)}</div>`;
      }
    }
    return html;
  };

  renderDaySummary(inRange);
  renderGantt(start, end, inRange);
  renderLegend(inRange);

  const chartHtml = renderTreeLevel(colorLevel, inRange, 0);
  const resetBtn = expanded.size ? '<button id="btn-tree-collapse" type="button">展開をすべて閉じる</button>' : '';
  $('agg-chart').innerHTML = resetBtn + (chartHtml || '<p class="footer-note">該当する記録がありません</p>');

  const collapseBtn = $('btn-tree-collapse');
  if (collapseBtn) collapseBtn.addEventListener('click', () => { expanded.clear(); renderAggregation(); });
  $('agg-chart').querySelectorAll('.bar-row.drillable').forEach(row => {
    row.addEventListener('click', () => {
      const key = row.dataset.key;
      if (expanded.has(key)) expanded.delete(key); else expanded.add(key);
      renderAggregation();
    });
  });

}

function setTableWide(v) {
  tableWide = v;
  localStorage.setItem('work-log-table-wide', v ? '1' : '0');
  $('list-section').classList.toggle('wide', v);
}

function render() {
  savePrefs();
  renderList();
  renderDatalists();
  renderAggregation();
}


// ---------- gantt chart ----------

function renderDaySummary(inRange) {
  const el = $('agg-day-summary');
  el.innerHTML = '';
  const days = [...new Set(inRange.map(r => r.date))].sort();
  if (!days.length) {
    el.innerHTML = '<p class="footer-note">該当する記録がありません</p>';
    return;
  }
  const table = document.createElement('table');
  table.className = 'day-summary-table';
  table.innerHTML = '<thead><tr><th>日付</th><th>START</th><th>END</th><th>合計時間</th><th>タイトル</th></tr></thead><tbody></tbody>';
  const tb = table.querySelector('tbody');
  for (const day of days) {
    const recs = inRange.filter(r => r.date === day);
    const starts = recs.map(r => parseTime(r.start)).filter(v => v != null);
    const ends = recs.map(r => parseTime(r.end)).filter(v => v != null);
    const total = recs.reduce((a, r) => a + (durationMin(r) ?? 0), 0);
    const titles = recs.map(r => r.title || '(無題)').join(' / ');
    const dt = new Date(day + 'T00:00:00');
    const tr = document.createElement('tr');
    tr.innerHTML = `<td class="ds-date">${day} (${['日','月','火','水','木','金','土'][dt.getDay()]})</td>` +
      `<td class="ds-time">${starts.length ? fmtTimeColon(Math.min(...starts)) : '—'}</td>` +
      `<td class="ds-time">${ends.length ? fmtTimeColon(Math.max(...ends)) : '—'}</td>` +
      `<td class="ds-total">${fmtDuration(total)}</td>` +
      `<td class="ds-titles" title="${escapeHtml(titles)}">${escapeHtml(titles)}</td>`;
    tb.appendChild(tr);
  }
  el.appendChild(table);
}

function renderGantt(start, end, inRange) {
  const el = $('agg-gantt');
  el.innerHTML = '';
  const range = timelineRange;
  const span = range.end - range.start;
  const pct = t => ((t - range.start) / span * 100);

  // axis labels: every 60 min (hourly); gridlines: every 15 min
  const axisTicks = [];
  for (let t = Math.ceil(range.start / 60) * 60; t < range.end; t += 60) axisTicks.push(t);
  axisTicks.push(range.end);
  const gridTicks = [];
  for (let t = Math.ceil(range.start / 15) * 15; t < range.end; t += 15) gridTicks.push(t);

  // axis header
  const axis = document.createElement('div');
  axis.className = 'gantt-axis';
  axis.innerHTML = '<div class="gantt-label-spacer"></div><div class="gantt-axis-track">' + axisTicks.map(t => `<span style="left:${pct(t)}%">${fmtTimeColon(t)}</span>`).join('') + '</div>';
  el.appendChild(axis);

  const days = [];
  const d = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  while (d <= e) { days.push(toStr(d)); d.setDate(d.getDate() + 1); }

  if (!inRange.length) {
    const note = document.createElement('p');
    note.className = 'footer-note';
    note.textContent = '該当する記録がありません';
    el.appendChild(note);
    return;
  }

  for (const day of days) {
    const recs = inRange.filter(r => r.date === day).map(r => ({ r, s: parseTime(r.start), e: parseTime(r.end) }))
      .filter(x => x.s != null && x.e != null && x.e > x.s && x.e > range.start && x.s < range.end)
      .map(x => ({ ...x, s: Math.max(x.s, range.start), e: Math.min(x.e, range.end) }))
      .sort((a, b) => a.s - b.s);

    // lane assignment (greedy)
    const lanes = [];
    for (const x of recs) {
      let placed = false;
      for (let i = 0; i < lanes.length; i++) {
        if (lanes[i] <= x.s) { lanes[i] = x.e; x.lane = i; placed = true; break; }
      }
      if (!placed) { x.lane = lanes.length; lanes.push(x.e); }
    }
    const laneCount = Math.max(1, lanes.length);

    const row = document.createElement('div');
    row.className = 'gantt-row';
    row.style.height = (laneCount * 12 + 8) + 'px';

    const dt = new Date(day + 'T00:00:00');
    const label = document.createElement('div');
    label.className = 'gantt-label';
    label.textContent = `${dt.getMonth() + 1}/${dt.getDate()}(${['日','月','火','水','木','金','土'][dt.getDay()]})`;

    const track = document.createElement('div');
    track.className = 'gantt-track';
    track.title = recs.length ? `${fmtDateLabel(day)}: 記録 ${recs.length}件` : `${fmtDateLabel(day)}: 未記録`;
    for (const t of gridTicks) {
      const gl = document.createElement('div');
      gl.className = 'gantt-gridline';
      gl.style.left = pct(t) + '%';
      track.appendChild(gl);
    }
    for (const x of recs) {
      const bar = document.createElement('div');
      bar.className = 'gantt-bar';
      bar.style.left = pct(x.s) + '%';
      bar.style.width = ((x.e - x.s) / span * 100) + '%';
      bar.style.top = (x.lane * 12 + 4) + 'px';
      const lvVal = x.r[colorLevel] || '(未設定)';
      bar.style.background = colorForValue(colorLevel, lvVal);
      bar.title = `${fmtDateLabel(day)} ${fmtTimeColon(x.s)}–${fmtTimeColon(x.e)} ${fmtDuration(x.e - x.s)}\n${x.r.title || '(無題)'}\n${colorLevel.toUpperCase()}: ${lvVal}`;
      track.appendChild(bar);
    }

    row.appendChild(label);
    row.appendChild(track);
    el.appendChild(row);
  }
}

function renderLegend(inRange) {
  const el = $('agg-legend');
  el.innerHTML = '';
  const vals = [...new Set(inRange.map(r => r[colorLevel] || '(未設定)'))].sort();
  if (!vals.length) return;
  const h = document.createElement('span');
  h.className = 'legend-title';
  h.textContent = colorLevel.toUpperCase();
  el.appendChild(h);
  for (const v of vals) {
    const item = document.createElement('span');
    item.className = 'legend-item';
    item.innerHTML = `<span class="legend-swatch" style="background:${colorForValue(colorLevel, v)}"></span>${escapeHtml(v)}`;
    el.appendChild(item);
  }
}

// ---------- actions ----------
function newRecord() {
  const selected = selectedId ? records.find(r => r.id === selectedId) : null;
  const startInit = selected && selected.end ? (parseTime(selected.end) != null ? fmtTime(parseTime(selected.end)) : '') : '';
  const rec = {
    id: uid(),
    date: filterDate || todayStr(),
    start: startInit, end: '',
    l1: '', l2: '', l3: '', l4: '', l5: '',
    title: '', note: '',
  };
  records.push(rec);
  save();
  selectedId = rec.id;
  page = 1;
  const initialField = startInit ? 'end' : 'start';
  editing = { id: rec.id, field: initialField };
  render();
  const row = document.querySelector(`#record-tbody tr[data-id="${rec.id}"]`);
  const cell = row && row.querySelector(`td[data-field="${initialField}"] input`);
  if (cell) cell.focus();
  row && row.scrollIntoView({ block: 'nearest' });
}

function duplicateRecord(id) {
  const src = records.find(r => r.id === id);
  if (!src) return;
  const copy = { ...src, id: uid(), date: todayStr(), start: '', end: '', title: src.title ? src.title + ' (複製)' : '' };
  records.push(copy);
  save();
  selectedId = copy.id;
  page = 1;
  editing = { id: copy.id, field: 'start' };
  render();
  const row = document.querySelector(`#record-tbody tr[data-id="${copy.id}"]`);
  const cell = row && row.querySelector('td[data-field="start"] input');
  if (cell) cell.focus();
  row && row.scrollIntoView({ block: 'nearest' });
}

function deleteRecord(id) {
  const src = records.find(r => r.id === id);
  if (!src) return;
  if (!confirm(`削除しますか？\n${src.date} ${src.title}`)) return;
  records = records.filter(r => r.id !== id);
  if (selectedId === id) selectedId = null;
  if (editing && editing.id === id) editing = null;
  save();
  render();
}

// ---------- export / import ----------
function exportJson() {
  const data = { version: 1, exportedAt: new Date().toISOString(), records };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `work-log-${todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function importJson(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const arr = Array.isArray(data) ? data : data.records;
      if (!Array.isArray(arr)) throw new Error('records が見つかりません');
      const map = new Map(records.map(r => [r.id, r]));
      for (const r of arr) {
        if (!r || !r.date) continue;
        map.set(r.id || uid(), { ...r, id: r.id || uid() });
      }
      records = [...map.values()];
      save();
      render();
      alert(`${arr.length}件のインポート処理を行いました`);
    } catch (err) {
      alert('JSON の読み込みに失敗しました: ' + err.message);
    }
  };
  reader.readAsText(file);
}

// ---------- events ----------
$('btn-new').addEventListener('click', newRecord);
$('btn-export').addEventListener('click', exportJson);
$('btn-import').addEventListener('click', () => $('file-import').click());
$('file-import').addEventListener('change', e => {
  if (e.target.files[0]) importJson(e.target.files[0]);
  e.target.value = '';
});
$('btn-settings').addEventListener('click', openSettings);
$('btn-settings-cancel').addEventListener('click', () => $('settings-modal').hidden = true);
$('btn-settings-save').addEventListener('click', saveSettings);
$('settings-modal').addEventListener('click', e => { if (e.target === $('settings-modal')) $('settings-modal').hidden = true; });
function openSettings() {
  $('set-start').value = fmtTimeColon(timelineRange.start);
  $('set-end').value = fmtTimeColon(timelineRange.end);
  $('settings-error').hidden = true;
  $('settings-modal').hidden = false;
  $('set-start').focus(); $('set-start').select?.();
}
function saveSettings() {
  const st = parseTimeFull($('set-start').value), en = parseTimeFull($('set-end').value);
  const err = $('settings-error');
  if (st == null || en == null) {
    err.textContent = '時刻の形式が不正です（例: 06:00）'; err.hidden = false; return;
  }
  if (st >= en) {
    err.textContent = '終了時刻は開始時刻より後にしてください'; err.hidden = false; return;
  }
  timelineRange = { start: st, end: en };
  saveTimelineRange();
  $('settings-modal').hidden = true;
  renderAggregation();
}
$('btn-help').addEventListener('click', () => $('help-modal').hidden = false);
$('btn-help-close').addEventListener('click', () => $('help-modal').hidden = true);
$('help-modal').addEventListener('click', e => { if (e.target === $('help-modal')) $('help-modal').hidden = true; });
$('agg-period').addEventListener('change', e => { aggPeriod = e.target.value; expanded = new Set(); renderAggregation(); });
$('agg-color-level').addEventListener('change', e => { colorLevel = e.target.value; expanded = new Set(); renderAggregation(); });
$('filter-date').addEventListener('change', e => { filterDate = e.target.value || ''; selectedId = null; page = 1; render(); });
$('btn-filter-clear').addEventListener('click', () => { filterDate = ''; selectedId = null; page = 1; render(); });
$('btn-page-prev').addEventListener('click', () => { if (page > 1) { page--; renderList(); } });
$('btn-page-next').addEventListener('click', () => { page++; renderList(); });

function isTypingTarget(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
}

document.addEventListener('keydown', e => {
  if (!$('help-modal').hidden) {
    if (e.key === 'Escape' || e.key === '?') $('help-modal').hidden = true;
    return;
  }
  if (!$('settings-modal').hidden) {
    if (e.key === 'Escape') $('settings-modal').hidden = true;
    else if (e.key === 'Enter') saveSettings();
    return;
  }
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'e') { e.preventDefault(); exportJson(); return; }
  if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); $('file-import').click(); return; }
  if (e.key === '?' && !isTypingTarget(e)) { $('help-modal').hidden = false; return; }
  if (editing) return; // let cell editor handle keys
  if (isTypingTarget(e)) return;

  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const sorted = sortedRecords();
    if (!sorted.length) return;
    let idx = sorted.findIndex(r => r.id === selectedId);
    if (e.key === 'ArrowDown') idx = idx < 0 ? 0 : Math.min(idx + 1, sorted.length - 1);
    else idx = idx < 0 ? 0 : Math.max(idx - 1, 0);
    selectedId = sorted[idx].id;
    page = Math.floor(idx / PAGE_SIZE) + 1;
    renderList();
    const row = document.querySelector(`#record-tbody tr[data-id="${selectedId}"]`);
    if (row) row.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (e.key === 'Enter') {
    if (selectedId) {
      editing = { id: selectedId, field: 'date' };
      renderList();
      const row = document.querySelector(`#record-tbody tr[data-id="${selectedId}"]`);
      const cell = row && row.querySelector('td[data-field="date"] input');
      if (cell) cell.focus();
    } else {
      newRecord();
    }
    return;
  }
  if ((e.key === 'n' || e.key === 'N') && !mod) { newRecord(); return; }
  if ((e.key === 'd' || e.key === 'D') && !mod) { if (selectedId) duplicateRecord(selectedId); return; }
  if (e.key === 'f' || e.key === 'F') { $('filter-date').focus(); $('filter-date').select?.(); return; }
  if (e.key === 't' || e.key === 'T') { filterDate = todayStr(); selectedId = null; page = 1; render(); return; }
  if (e.key === 'c' || e.key === 'C') { filterDate = ''; selectedId = null; page = 1; render(); return; }
  if (e.key === '[' || e.key === ']') {
    e.preventDefault();
    const base = filterDate || todayStr();
    filterDate = shiftDate(base, e.key === '[' ? -1 : 1);
    selectedId = null;
    page = 1;
    render();
    return;
  }
  if (e.key === '<' || e.key === ',' || e.key === 'PageUp') { e.preventDefault(); if (page > 1) { page--; renderList(); } return; }
  if (e.key === '>' || e.key === '.' || e.key === 'PageDown') { e.preventDefault(); page++; renderList(); return; }
  if (e.key === 'w' || e.key === 'W') { setTableWide(!tableWide); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (selectedId) { e.preventDefault(); deleteRecord(selectedId); }
    return;
  }
});

// ---------- init ----------
setTableWide(tableWide);
render();
