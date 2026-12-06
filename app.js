'use strict';

const LEVELS = ['l1', 'l2', 'l3', 'l4', 'l5'];

// 記録テーブルの編集ステップ（パンクズ列は L1〜L5 を順に編集可能）
const EDITABLE_STEPS = ['date', 'start', 'end', ...LEVELS.map(l => `punk:${l}`), 'title', 'note'];
function stepField(step) { return step.startsWith('punk:') ? 'punk' : step; }
function stepLevel(step) { return step.startsWith('punk:') ? step.slice(5) : undefined; }

// ---------- utils ----------
const todayStr = Time.todayStr;
const parseTime = Time.parseTime;
const fmtTime = Time.fmtTime;
const fmtTimeColon = Time.fmtTimeColon;
const fmtDuration = Time.fmtDuration;
const shiftDate = Time.shiftDate;
const fmtDateLabel = Time.fmtDateLabel;
const uid = Util.uid;
const escapeHtml = Util.escapeHtml;
const colorForValue = Util.colorForValue;


// ---------- state ----------
const parseTimeFull = s => Time.parseTime(s, { allowEndOfDay: true });

function load() { return Store.loadRecords(localStorage); }
function save() { Store.saveRecords(localStorage, records); }
function savePrefs() { Store.savePrefs(localStorage, { aggPeriod, filterDate, colorLevel }); }
function saveTimelineRange() { Store.saveTimelineRange(localStorage, timelineRange, Time.fmtTime); }

let records = load();
let selectedId = null;
let editing = null; // { id, field, level }
let lastStep = null; // 'date' | 'start' | ... | 'punk:l1' | ... 最後に編集したステップ
let aggPeriod = Store.loadAggPeriod(localStorage);
let colorLevel = Store.loadColorLevel(localStorage, LEVELS);
let expanded = new Set(); // ツリー表示で展開中のノードキー `level:value`
let filterDate = Store.loadFilterDate(localStorage); // '' = 全期間
let searchQuery = ''; // '' = 全件
let page = 1;
const PAGE_SIZE = 20;
let tableWide = Store.loadTableWide(localStorage);
let timelineRange = Store.loadTimelineRange(localStorage, parseTimeFull);
let view = localStorage.getItem('work-log-view') || 'list'; // 'list' | 'agg'

// ---------- theme ----------
let theme = localStorage.getItem('work-log-theme') || 'dark';
function applyTheme() {
  document.documentElement.dataset.theme = theme;
  const btn = $('btn-theme');
  if (btn) {
    btn.textContent = theme === 'dark' ? '☾' : '☀';
    btn.title = theme === 'dark' ? 'ライトテーマに切替' : 'ダークテーマに切替';
  }
}

// ---------- DOM ----------
const $ = id => document.getElementById(id);

function focusCell(id, field, { select = false } = {}) {
  const row = document.querySelector(`#record-tbody tr[data-id="${id}"]`);
  const tdField = (field === 'title' || field === 'note') ? 'title-note' : field;
  const cell = row && row.querySelector(`td[data-field="${tdField}"] input`);
  if (cell) { cell.focus(); if (select) cell.select?.(); }
  return row;
}

function scrollRowIntoView(id) {
  const row = document.querySelector(`#record-tbody tr[data-id="${id}"]`);
  if (row) row.scrollIntoView({ block: 'nearest' });
}

// ---------- view switching ----------
function setView(v) {
  view = v;
  localStorage.setItem('work-log-view', v);
  $('list-section').hidden = v !== 'list';
  $('agg-section').hidden = v !== 'agg';
  $('btn-view-list').classList.toggle('active', v === 'list');
  $('btn-view-agg').classList.toggle('active', v === 'agg');
}

// ---------- rendering ----------
function matchesSearch(r) {
  if (!searchQuery) return true;
  const q = searchQuery.toLowerCase();
  const hay = [r.date, r.title, r.note, ...LEVELS.map(l => r[l])].filter(Boolean).join(' ').toLowerCase();
  return hay.includes(q);
}

function filteredRecords() {
  return records.filter(r => (!filterDate || r.date === filterDate) && matchesSearch(r));
}

function sortedRecords() {
  if (filterDate) {
    return [...filteredRecords()].sort((a, b) => (parseTime(a.start) ?? Infinity) - (parseTime(b.start) ?? Infinity));
  }
  return [...filteredRecords()].sort((a, b) => b.date.localeCompare(a.date) || (parseTime(b.start) ?? 0) - (parseTime(a.start) ?? 0));
}

function renderHeader() {
  const colgroup = $('record-colgroup');
  colgroup.innerHTML = '<col class="col-date" style="width:100px"><col style="width:50px"><col style="width:50px"><col style="width:80px"><col><col>';
  const thead = $('record-thead');
  thead.innerHTML = '<tr><th>Date</th><th>Start</th><th>End</th><th>時間</th><th>L1〜L5</th><th>Title / Note</th></tr>';
}

function renderList() {
  renderHeader();
  const tbody = $('record-tbody');
  tbody.innerHTML = '';
  const sorted = sortedRecords();
  const total = records.length;
  const filtering = !!filterDate || !!searchQuery;
  $('list-count').textContent = filtering ? `(${sorted.length}件 / ${total}件)` : `(${sorted.length}件)`;
  $('filter-date').value = filterDate;
  const si = $('search-input'); if (si.value !== searchQuery) si.value = searchQuery;
  $('btn-filter-clear').hidden = !filterDate;
  $('record-table').classList.toggle('filtering', !!filterDate && !searchQuery);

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

    const tds = [tdDate, tdStart, tdEnd, tdDur, tdPunk(r), tdTitleNote(r)];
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
      lastStep = field;
      renderList();
      focusCell(rec.id, field, { select: true });
    });
  }
  return td;
}

function tdTitleNote(rec) {
  const td = document.createElement('td');
  td.dataset.field = 'title-note';
  td.classList.add('editable', 'title-note-cell');
  const isEditing = editing && editing.id === rec.id && (editing.field === 'title' || editing.field === 'note');
  for (const field of ['title', 'note']) {
    const isActive = isEditing && editing.field === field;
    // NOTE は未入力かつ編集中でない場合は非表示（タブでTITLEから到達できる）
    if (field === 'note' && !isActive && !rec.note) continue;
    const line = document.createElement('div');
    line.className = 'tn-line';
    line.dataset.field = field;
    if (isActive) {
      line.appendChild(buildEditor(rec, field, rec[field] || ''));
    } else {
      const value = rec[field] || '';
      line.textContent = value || (field === 'title' ? '（タイトル）' : '（備考）');
      if (!value) line.classList.add('tn-empty');
      line.title = value || '（クリックして編集）';
      line.addEventListener('click', e => {
        e.stopPropagation();
        selectedId = rec.id;
        editing = { id: rec.id, field };
        lastStep = field;
        renderList();
        focusCell(rec.id, field, { select: true });
      });
    }
    td.appendChild(line);
  }
  td.title = '（クリックして編集）';
  td.addEventListener('click', e => {
    if (e.target.closest('.tn-line') || e.target.closest('input')) return;
    selectedId = rec.id;
    editing = { id: rec.id, field: 'title' };
    lastStep = 'title';
    renderList();
    focusCell(rec.id, 'title', { select: true });
  });
  return td;
}

function tdPunk(rec) {
  const td = document.createElement('td');
  td.dataset.field = 'punk';
  td.classList.add('editable', 'punk-cell');
  const isEditing = editing && editing.id === rec.id && editing.field === 'punk';
  if (isEditing) {
    const level = editing.level || 'l1';
    td.appendChild(buildEditor(rec, 'punk', rec[level] || '', level));
  } else {
    const wrap = document.createElement('span');
    wrap.className = 'punk-wrap';
    LEVELS.forEach((lv, i) => {
      if (i > 0) {
        const sep = document.createElement('span');
        sep.className = 'punk-sep';
        sep.textContent = ' / ';
        wrap.appendChild(sep);
      }
      const seg = document.createElement('span');
      seg.className = 'punk-seg' + (rec[lv] ? '' : ' punk-empty');
      seg.dataset.level = lv;
      seg.textContent = rec[lv] || '—';
      seg.title = `${lv.toUpperCase()}: ${rec[lv] || '（空）'}（クリックして編集）`;
      seg.addEventListener('click', e => {
        e.stopPropagation();
        selectedId = rec.id;
        editing = { id: rec.id, field: 'punk', level: lv };
        lastStep = `punk:${lv}`;
        renderList();
        focusCell(rec.id, 'punk', { select: true });
      });
      wrap.appendChild(seg);
    });
    td.appendChild(wrap);
    td.title = '（クリックして編集）';
    td.addEventListener('click', e => {
      if (e.target.closest('.punk-seg')) return;
      selectedId = rec.id;
      editing = { id: rec.id, field: 'punk', level: 'l1' };
      lastStep = 'punk:l1';
      renderList();
      focusCell(rec.id, 'punk', { select: true });
    });
  }
  return td;
}

function buildEditor(rec, field, value, level) {
  const input = document.createElement('input');
  if (field === 'date') {
    input.type = 'date';
    input.value = rec.date || todayStr();
  } else if (field === 'punk') {
    input.type = 'text';
    input.value = value || '';
    input.placeholder = `${(level || 'l1').toUpperCase()} の要素`;
    input.setAttribute('list', `dl-${level || 'l1'}`);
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
  input.className = 'cell-editor';

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commitEdit(rec, field, input.value); }
    else if (e.key === 'Escape') { e.preventDefault(); editing = null; renderList(); }
    else if (e.key === 'Tab') { e.preventDefault(); commitEdit(rec, field, input.value); moveToNextCell(rec, field, e.shiftKey, level); }
  });
  input.addEventListener('blur', () => {
    if (editing && editing.id === rec.id && editing.field === field) {
      commitEdit(rec, field, input.value);
    }
  });
  input.addEventListener('click', e => e.stopPropagation());
  return input;
}

function refocusEditor(id, field, level) {
  editing = { id, field, level };
  renderList();
  focusCell(id, field, { select: true });
}

function moveToNextCell(rec, field, backwards, level) {
  const current = field === 'punk' ? `punk:${level || 'l1'}` : field;
  const idx = EDITABLE_STEPS.indexOf(current);
  const next = EDITABLE_STEPS[backwards ? idx - 1 : idx + 1];
  if (next) {
    editing = { id: rec.id, field: stepField(next), level: stepLevel(next) };
    lastStep = next;
    renderList();
    focusCell(rec.id, editing.field, { select: true });
  } else {
    lastStep = null;
    editing = null;
    renderList();
  }
}

const durationMin = Aggregate.durationOf;

function commitEdit(rec, field, raw) {
  const value = field === 'date' ? raw : raw.trim();
  if (field === 'punk') {
    const level = (editing && editing.id === rec.id && editing.level) || 'l1';
    lastStep = `punk:${level}`;
    rec[level] = value;
    save();
    editing = null;
    selectedId = rec.id;
    renderList();
    renderAggregation();
    renderDatalists();
    return;
  }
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
  lastStep = field;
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
const periodRange = Time.periodRange;

function renderAggregation() {
  savePrefs();
  const anchor = filterDate || todayStr();
  const { start, end } = periodRange(aggPeriod, anchor);
  $('agg-period').value = aggPeriod;
  $('agg-color-level').value = colorLevel;
  $('agg-range').textContent = `${fmtDateLabel(start)} 〜 ${fmtDateLabel(end)}`;

  const inRange = records.filter(r => r.date >= start && r.date <= end);
  const { totalMin, count, bad } = Aggregate.totals(inRange);
  $('agg-total').innerHTML = `${fmtDuration(totalMin)} <small>${count}件</small>${bad ? ` <small class="negative">(${bad}件は終了<開始)</small>` : ''}`;
  const avgEl = $('agg-avg');
  let avgPerDay = 0;
  if (aggPeriod !== 'day') {
    const workedDays = new Set(inRange.filter(r => Aggregate.durationOf(r) != null).map(r => r.date));
    if (workedDays.size > 0) {
      avgPerDay = Math.round(totalMin / workedDays.size);
      avgEl.hidden = false;
      avgEl.innerHTML = `<span class="agg-avg-label">1日あたり平均</span> <strong>${fmtDuration(avgPerDay)}</strong> <small>（${workedDays.size}日間）</small>`;
    } else { avgEl.hidden = true; }
  } else { avgEl.hidden = true; }

  const lvIdx = LEVELS.indexOf(colorLevel);
  const validLevels = new Set(LEVELS.slice(lvIdx));
  for (const k of [...expanded]) {
    const lv = k.split(':')[0];
    if (!validLevels.has(lv)) expanded.delete(k);
  }

  // レベルをまたいで一貫したスケールにするため、全階層の最大値を共通に使う
  const computeChartMax = (level, recs) => {
    const rows = Aggregate.byDuration(recs, level);
    let m = rows.reduce((a, [, v]) => Math.max(a, v), 0);
    const idx = LEVELS.indexOf(level);
    const nextLevel = LEVELS[idx + 1] || null;
    if (nextLevel) {
      for (const [k] of rows) {
        const childRecs = recs.filter(r => (r[level] || '(未分類)') === k);
        m = Math.max(m, computeChartMax(nextLevel, childRecs));
      }
    }
    return m;
  };
  const chartMax = Math.max(1, computeChartMax(colorLevel, inRange));

  const renderTreeLevel = (level, recs, depth) => {
    const idx = LEVELS.indexOf(level);
    const nextLevel = LEVELS[idx + 1] || null;
    const rows = Aggregate.byDuration(recs, level);
    if (!rows.length) return '';
    const max = chartMax;
    let html = '';
    for (const [k, v] of rows) {
      const nodeKey = `${level}:${k}`;
      const isOpen = expanded.has(nodeKey);
      const canDrill = !!nextLevel;
      html += `
      <div class="bar-row${canDrill ? ' drillable' : ''}" data-key="${escapeHtml(nodeKey)}" data-depth="${depth}" style="--ind:${depth * 28}px">
        <span class="tree-toggle">${canDrill ? (isOpen ? '▾' : '▸') : '·'}</span>
        <div class="bar-label" style="padding-left:var(--ind)" title="${escapeHtml(k)}">${escapeHtml(k)}</div>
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

  const trendSectionHidden = aggPeriod === 'day';
  $('trend-title').hidden = trendSectionHidden;
  $('agg-trend').hidden = trendSectionHidden;
  let weekBaseline = 0;
  if (aggPeriod === 'week') {
    const monthStart = start.slice(0, 7) + '-01';
    weekBaseline = records
      .filter(r => r.date >= monthStart && r.date < start)
      .reduce((a, r) => a + (Aggregate.durationOf(r) ?? 0), 0);
  }
  if (!trendSectionHidden) renderTrend(start, end, inRange, avgPerDay, weekBaseline);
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
  Store.saveTableWide(localStorage, v);
  $('list-section').classList.toggle('wide', v);
}

function render() {
  savePrefs();
  renderList();
  renderDatalists();
  renderAggregation();
}



// ---------- trend chart ----------

function renderTrend(start, end, inRange, avgPerDay = 0, baseline = 0) {
  const el = $('agg-trend');
  el.innerHTML = '';
  const raw = Aggregate.trendBuckets(inRange, start, end, aggPeriod);
  const today = todayStr();
  // 未来の日付は 1日あたり平均（平日のみ、土日は作業なし）を予測として加算
  const withPred = raw.map(b => {
    let pred = 0;
    if (aggPeriod !== 'day' && b.key > today && avgPerDay > 0) {
      const wd = new Date(b.key + 'T00:00:00').getDay();
      if (wd !== 0 && wd !== 6) pred = avgPerDay;
    }
    return { ...b, actual: b.minutes, pred, minutes: b.minutes + pred };
  });
  let run = baseline;
  const buckets = withPred.map(b => { run += b.minutes; return { ...b, cumulative: run }; });
  const max = buckets.length ? buckets[buckets.length - 1].cumulative : 0;
  if (max <= 0) {
    el.innerHTML = '<p class="footer-note">該当する記録がありません</p>';
    return;
  }

  const W = 760, H = 200, padL = 52, padR = 12, padT = 14, padB = 28;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const n = buckets.length;
  const slot = plotW / n;

  // y ticks: 4 gridlines
  const niceMax = (() => {
    const step = [60, 120, 180, 240, 360, 480, 720, 960, 1440, 2160, 2880].find(x => x >= max) || Math.ceil(max / 60) * 60;
    return step;
  })();
  const ticks = [0, 1, 2, 3, 4].map(i => Math.round(niceMax * i / 4));

  const x = i => padL + slot * i + slot / 2;
  const y = m => padT + plotH - (m / niceMax) * plotH;
  const labelEvery = Math.ceil(n / 12);

  let svg = `<svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="合計時間の推移（累計）">`;
  for (const t of ticks) {
    svg += `<line x1="${padL}" y1="${y(t)}" x2="${W - padR}" y2="${y(t)}" class="trend-grid"/>`;
    svg += `<text x="${padL - 6}" y="${y(t) + 3.5}" class="trend-tick" text-anchor="end">${t === 0 ? '0' : fmtDuration(t)}</text>`;
  }

  // area + line
  const pts = buckets.map((b, i) => `${x(i).toFixed(1)},${y(b.cumulative).toFixed(1)}`);
  const areaPath = `M ${x(0).toFixed(1)},${y(0).toFixed(1)} L ${pts.join(' L ')} L ${x(n - 1).toFixed(1)},${y(0).toFixed(1)} Z`;
  svg += `<path d="${areaPath}" class="trend-area"/>`;
  svg += `<polyline points="${pts.join(' ')}" class="trend-line"/>`;
  for (let i = 0; i < n; i++) {
    const b = buckets[i];
    const predNote = b.pred > 0 ? `（予測 ${fmtDuration(b.pred)} を含む）` : '';
    svg += `<circle cx="${x(i).toFixed(1)}" cy="${y(b.cumulative).toFixed(1)}" r="3.5" class="trend-dot${b.pred > 0 ? ' trend-dot-pred' : ''}"><title>${escapeHtml(b.label)}: 当日 ${fmtDuration(b.minutes)}${predNote} / 累計 ${fmtDuration(b.cumulative)}</title></circle>`;
    if (i % labelEvery === 0 || i === n - 1) {
      svg += `<text x="${x(i).toFixed(1)}" y="${H - 8}" class="trend-label" text-anchor="middle">${escapeHtml(b.label)}</text>`;
    }
  }
  svg += '</svg>';
  el.innerHTML = svg;
  if (baseline > 0) {
    const note = document.createElement('p');
    note.className = 'trend-note';
    note.textContent = `※ この週の前の週までの作業時間（${fmtDuration(baseline)}）を累計の基準に加算`;
    el.appendChild(note);
  }
  if (buckets.some(b => b.pred > 0)) {
    const note = document.createElement('p');
    note.className = 'trend-note';
    note.textContent = '※ 未来の日付は1日あたり平均を予測として加算（土日は作業なし）';
    el.appendChild(note);
  }
}

// ---------- gantt chart ----------

function renderDaySummary(inRange) {
  const el = $('agg-day-summary');
  el.innerHTML = '';
  const rows = Aggregate.daySummary(inRange);
  if (!rows.length) {
    el.innerHTML = '<p class="footer-note">該当する記録がありません</p>';
    return;
  }
  const table = document.createElement('table');
  table.className = 'day-summary-table';
  table.innerHTML = '<thead><tr><th>日付</th><th>START</th><th>END</th><th>合計時間</th><th>タイトル</th></tr></thead><tbody></tbody>';
  const tb = table.querySelector('tbody');
  for (const row of rows) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td class="ds-date">${row.day} (${Time.dayOfWeek(row.day)})</td>` +
      `<td class="ds-time">${row.start != null ? fmtTimeColon(row.start) : '—'}</td>` +
      `<td class="ds-time">${row.end != null ? fmtTimeColon(row.end) : '—'}</td>` +
      `<td class="ds-total">${fmtDuration(row.total)}</td>` +
      `<td class="ds-titles" title="${escapeHtml(row.titles)}">${escapeHtml(row.titles)}</td>`;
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
  const axisTicks = Aggregate.axisTicks(range);
  const gridTicks = Aggregate.gridTicks(range);

  // axis header
  const axis = document.createElement('div');
  axis.className = 'gantt-axis';
  axis.innerHTML = '<div class="gantt-label-spacer"></div><div class="gantt-axis-track">' + axisTicks.map(t => `<span style="left:${pct(t)}%">${fmtTimeColon(t)}</span>`).join('') + '</div>';
  el.appendChild(axis);

  const days = Aggregate.daysInRange(start, end);

  if (!inRange.length) {
    const note = document.createElement('p');
    note.className = 'footer-note';
    note.textContent = '該当する記録がありません';
    el.appendChild(note);
    return;
  }

  for (const day of days) {
    const recs = Aggregate.ganttBars(inRange.filter(r => r.date === day), range);
    const laneCount = Math.max(1, recs.reduce((m, x) => Math.max(m, x.lane + 1), 0));

    const row = document.createElement('div');
    row.className = 'gantt-row';
    row.style.height = (laneCount * 12 + 8) + 'px';

    const dt = new Date(day + 'T00:00:00');
    const label = document.createElement('div');
    label.className = 'gantt-label';
    label.textContent = `${dt.getMonth() + 1}/${dt.getDate()}(${Time.dayOfWeek(day)})`;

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
  focusCell(rec.id, initialField);
  scrollRowIntoView(rec.id);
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
  focusCell(copy.id, 'start');
  scrollRowIntoView(copy.id);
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
$('btn-theme').addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('work-log-theme', theme);
  applyTheme();
});
$('btn-help').addEventListener('click', () => $('help-modal').hidden = false);
$('btn-help-close').addEventListener('click', () => $('help-modal').hidden = true);
$('help-modal').addEventListener('click', e => { if (e.target === $('help-modal')) $('help-modal').hidden = true; });
$('btn-view-list').addEventListener('click', () => setView('list'));
$('btn-view-agg').addEventListener('click', () => setView('agg'));
$('agg-period').addEventListener('change' , e => { aggPeriod = e.target.value; expanded = new Set(); renderAggregation(); });
$('agg-color-level').addEventListener('change', e => { colorLevel = e.target.value; expanded = new Set(); renderAggregation(); });
$('filter-date').addEventListener('change', e => { filterDate = e.target.value || ''; selectedId = null; page = 1; render(); });
$('btn-filter-clear').addEventListener('click', () => { filterDate = ''; selectedId = null; page = 1; render(); });
$('search-input').addEventListener('input', e => { searchQuery = e.target.value.trim(); selectedId = null; page = 1; renderList(); });
$('search-input').addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); searchQuery = ''; $('search-input').value = ''; page = 1; renderList(); $('search-input').blur(); }
  else if (e.key === 'Enter') { e.preventDefault(); renderList(); }
});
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
  if (e.key === '1' && !isTypingTarget(e)) { setView('list'); return; }
  if (e.key === '2' && !isTypingTarget(e)) { setView('agg'); return; }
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
    scrollRowIntoView(selectedId);
    return;
  }
  if (e.key === 'Tab' && selectedId && view === 'list') {
    e.preventDefault();
    const rec = records.find(r => r.id === selectedId);
    if (rec) {
      const step = lastStep && lastStep.startsWith('punk:') ? lastStep : (lastStep || 'date');
      const field = step.startsWith('punk:') ? 'punk' : step;
      const level = step.startsWith('punk:') ? step.slice(5) : undefined;
      moveToNextCell(rec, field, e.shiftKey, level);
    }
    return;
  }
  if (e.key === 'Enter') {
    if (selectedId) {
      editing = { id: selectedId, field: 'date' };
      renderList();
      focusCell(selectedId, 'date');
    } else {
      newRecord();
    }
    return;
  }
  if ((e.key === 'n' || e.key === 'N') && !mod) { newRecord(); return; }
  if ((e.key === 'd' || e.key === 'D') && !mod) { if (selectedId) duplicateRecord(selectedId); return; }
  if (e.key === '/') { e.preventDefault(); $('search-input').focus(); $('search-input').select?.(); return; }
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
applyTheme();
setTableWide(tableWide);
setView(view);
render();
