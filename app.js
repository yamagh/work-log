'use strict';

const LEVELS = EditFlow.LEVELS;

// ---------- utils ----------
const todayStr = Time.todayStr;
const parseTime = Time.parseTime;
const fmtTime = Time.fmtTime;
const fmtTimeColon = Time.fmtTimeColon;
const fmtDuration = Time.fmtDuration;
const shiftDate = Time.shiftDate;
const fmtDateLabel = Time.fmtDateLabel;
const fmtDate = Time.fmtDate;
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
let selectedStep = null; // セル選択（スプレッドシート風）: 'date'|'start'|'end'|'punk:l1'..'punk:l5'|'title'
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
let view = Store.loadView(localStorage); // 'list' | 'agg'

// ---------- theme ----------
let theme = Store.loadTheme(localStorage);
function applyTheme() {
  document.documentElement.dataset.theme = theme;
  const btn = $('btn-theme');
  if (btn) {
    btn.textContent = theme === 'dark' ? '☾ ダークテーマ' : '☀ ライトテーマ';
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


const navSteps = () => EditFlow.navSteps({ filterDate, searchQuery });
const defaultStep = () => EditFlow.defaultStep({ filterDate, searchQuery });
function currentStep(rec) {
  const steps = rec ? EditFlow.navStepsFor(rec, { filterDate, searchQuery }) : navSteps();
  return steps.includes(selectedStep) ? selectedStep : defaultStep();
}
function setCellSelection(step, rec) {
  const steps = rec ? EditFlow.navStepsFor(rec, { filterDate, searchQuery }) : navSteps();
  selectedStep = steps.includes(step) ? step : defaultStep();
}
function lockedLevelsFor(rec, lv) {
  const idx = LEVELS.indexOf(lv);
  return idx < 0 ? [] : LEVELS.slice(0, idx).filter(u => !(rec[u] || '').trim());
}

function scrollRowIntoView(id) {
  const row = document.querySelector(`#record-tbody tr[data-id="${id}"]`);
  if (row) row.scrollIntoView({ block: 'nearest' });
}

// ---------- view switching ----------
function setView(v) {
  view = v;
  Store.saveView(localStorage, v);
  $('list-section').hidden = v !== 'list';
  $('agg-section').hidden = v !== 'agg';
  $('btn-view-list').classList.toggle('active', v === 'list');
  $('btn-view-agg').classList.toggle('active', v === 'agg');
}

// ---------- rendering ----------
function sortedRecords() {
  return Records.filterAndSort(records, { filterDate, searchQuery });
}

function renderHeader() {
  const colgroup = $('record-colgroup');
  colgroup.innerHTML = '<col class="col-date" style="width:110px"><col style="width:70px"><col style="width:70px"><col style="width:90px"><col><col>';
  const thead = $('record-thead');
  thead.innerHTML = '<tr><th>Date</th><th>Start</th><th>End</th><th>時間</th><th>L1〜L5</th><th>Title / Note</th></tr>';
}

function renderList() {
  renderDatalists();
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
  $('record-table').classList.toggle('filtering', EditFlow.hidesDateColumn({ filterDate, searchQuery }));

  const overlapIds = Aggregate.overlappingIds(sorted);
  const banner = $('overlap-banner');
  if (overlapIds.size > 0) {
    banner.hidden = false;
    banner.textContent = `⚠ 時間が重複する記録が ${overlapIds.size} 件あります`;
  } else {
    banner.hidden = true;
  }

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
    if (overlapIds.has(r.id)) tr.classList.add('overlap');

    const dur = durationMin(r);
    const durText = dur == null ? '—' : fmtDuration(dur);
    const durClass = dur != null && dur < 0 ? 'negative' : '';

    const tdDate = tdEditable(r, 'date', fmtDate(r.date));
    const tdStart = tdEditable(r, 'start', r.start ? fmtTimeColon(parseTime(r.start)) : '');
    const tdEnd = tdEditable(r, 'end', r.end ? fmtTimeColon(parseTime(r.end)) : '');
    const tdDur = document.createElement('td');
    tdDur.innerHTML = `<span class="${durClass}">${durText}</span>`;

    const tds = [tdDate, tdStart, tdEnd, tdDur, tdPunk(r), tdTitleNote(r)];
    for (const td of tds) tr.appendChild(td);

    tr.addEventListener('click', e => {
      if (e.target.closest('input')) return;
      if (e.target.closest('td.editable')) return; // handled by cell
      selectedId = r.id;
      if (!selectedStep) selectedStep = defaultStep();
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
    if (rec.id === selectedId && currentStep(rec) === field) td.classList.add('cell-selected');
    td.textContent = value || '';
    td.title = value || '（クリックして編集）';
    td.addEventListener('click', () => {
      selectedId = rec.id;
      setCellSelection(field);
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
  if (rec.id === selectedId && currentStep(rec) === 'title' && !editing) td.classList.add('cell-selected');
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
        setCellSelection('title');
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
    setCellSelection('title');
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
      const locked = EditFlow.levelLocked(rec, lv);
      if (locked) seg.classList.add('punk-locked');
      if (rec.id === selectedId && currentStep(rec) === `punk:${lv}` && !editing) seg.classList.add('cell-selected');
      seg.title = locked ? `${lv.toUpperCase()}: （上位レベルが未入力のためロック中）` : `${lv.toUpperCase()}: ${rec[lv] || '（空）'}（クリックして編集）`;
      seg.addEventListener('click', e => {
        e.stopPropagation();
        if (EditFlow.levelLocked(rec, lv)) {
          const missing = lockedLevelsFor(rec, lv).map(u => u.toUpperCase()).join(', ');
          alert(`${lv.toUpperCase()} は上位レベル（${missing}）が未入力のため編集できません`);
          return;
        }
        selectedId = rec.id;
        setCellSelection(`punk:${lv}`, rec);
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
      setCellSelection('punk:l1');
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
  const next = EditFlow.nextUnlockedStep(current, backwards, rec);
  if (next) {
    editing = { id: rec.id, field: EditFlow.stepField(next), level: EditFlow.stepLevel(next) };
    lastStep = next;
    selectedStep = next === 'note' ? 'title' : next;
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
  const result = EditFlow.validateEdit(field, raw, { parseTime, fmtTime });
  if (!result.ok) {
    alert(result.error);
    refocusEditor(rec.id, field);
    return;
  }
  const level0 = (editing && editing.id === rec.id && editing.level) || 'l1';
  if (field === 'punk' && EditFlow.levelLocked(rec, level0)) {
    const missing = lockedLevelsFor(rec, level0).map(u => u.toUpperCase()).join(', ');
    alert(`${level0.toUpperCase()} は上位レベル（${missing}）が未入力のため編集できません`);
    refocusEditor(rec.id, field, level0);
    return;
  }
  const value = result.normalized;
  if (field === 'punk') {
    const level = (editing && editing.id === rec.id && editing.level) || 'l1';
    lastStep = `punk:${level}`;
    selectedStep = lastStep;
    rec[level] = value;
    save();
    editing = null;
    selectedId = rec.id;
    renderList();
    renderAggregation();
    return;
  }
  rec[field] = value;
  lastStep = field;
  selectedStep = field === 'title' || field === 'note' ? 'title' : field;
  save();
  editing = null;
  selectedId = rec.id;
  renderList();
  renderAggregation();
}

function renderDatalists() {
  const editingRec = editing && editing.field === 'punk' ? records.find(r => r.id === editing.id) : null;
  for (const lv of LEVELS) {
    const dl = $(`dl-${lv}`);
    dl.innerHTML = '';
    let vals;
    if (editingRec && editing.level === lv) {
      // 編集中のレベルは、上位レベルの組み合わせが編集対象レコードと一致する記録の値のみ候補にする
      const idx = LEVELS.indexOf(lv);
      const upper = LEVELS.slice(0, idx);
      vals = [...new Set(records
        .filter(r => upper.every(u => (r[u] || '') === (editingRec[u] || '')))
        .map(r => r[lv])
        .filter(Boolean))].sort();
    } else {
      vals = [...new Set(records.map(r => r[lv]).filter(Boolean))].sort();
    }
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
  const { html: chartHtml } = Tree.buildTreeHtml({ level: colorLevel, recs: inRange, expanded });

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
  renderAggregation();
}



// ---------- trend chart ----------

function renderTrend(start, end, inRange, avgPerDay = 0, baseline = 0) {
  const el = $('agg-trend');
  el.innerHTML = '';
  const raw = Trend.trendBuckets(inRange, start, end, aggPeriod);
  const { empty, svg, notes } = Trend.buildTrend({ raw, period: aggPeriod, today: todayStr(), avgPerDay, baseline });
  if (empty) {
    el.innerHTML = '<p class="footer-note">該当する記録がありません</p>';
    return;
  }
  el.innerHTML = svg;
  for (const text of notes) {
    const note = document.createElement('p');
    note.className = 'trend-note';
    note.textContent = text;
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
    tr.innerHTML = `<td class="ds-date">${fmtDate(row.day)} (${Time.dayOfWeek(row.day)})</td>` +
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
  const model = Gantt.buildGanttModel({ start, end, inRange, range: timelineRange, colorLevel });

  // axis header
  const axis = document.createElement('div');
  axis.className = 'gantt-axis';
  axis.innerHTML = '<div class="gantt-label-spacer"></div><div class="gantt-axis-track">' + model.axisTicks.map(t => `<span style="left:${t.leftPct}%">${t.label}</span>`).join('') + '</div>';
  el.appendChild(axis);

  if (model.empty) {
    const note = document.createElement('p');
    note.className = 'footer-note';
    note.textContent = '該当する記録がありません';
    el.appendChild(note);
    return;
  }

  for (const row of model.rows) {
    const div = document.createElement('div');
    div.className = 'gantt-row';
    div.style.height = row.heightPx + 'px';

    const label = document.createElement('div');
    label.className = 'gantt-label';
    label.textContent = row.label;

    const track = document.createElement('div');
    track.className = 'gantt-track';
    track.title = row.trackTitle;
    for (const leftPct of row.gridLefts) {
      const gl = document.createElement('div');
      gl.className = 'gantt-gridline';
      gl.style.left = leftPct + '%';
      track.appendChild(gl);
    }
    for (const bar of row.bars) {
      const el2 = document.createElement('div');
      el2.className = 'gantt-bar';
      el2.style.left = bar.leftPct + '%';
      el2.style.width = bar.widthPct + '%';
      el2.style.top = bar.topPx + 'px';
      el2.style.background = bar.background;
      el2.title = bar.title;
      track.appendChild(el2);
    }

    div.appendChild(label);
    div.appendChild(track);
    el.appendChild(div);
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
  selectedStep = initialField;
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
  selectedStep = 'start';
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
  const blob = new Blob([exportJsonText()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `work-log-${todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function exportJsonText() {
  return Transfer.serializeRecords(records);
}

function importFromText(text) {
  try {
    const { records: merged, count } = Transfer.mergeImported(records, text);
    records = merged;
    save();
    render();
    alert(`${count}件のインポート処理を行いました`);
  } catch (err) {
    alert('JSON の読み込みに失敗しました: ' + err.message);
  }
}

function importJson(file) {
  const reader = new FileReader();
  reader.onload = () => importFromText(reader.result);
  reader.readAsText(file);
}

async function copyJsonToClipboard() {
  const text = exportJsonText();
  try {
    await navigator.clipboard.writeText(text);
    alert('JSON をクリップボードにコピーしました');
  } catch (err) {
    alert('クリップボードへのコピーに失敗しました: ' + err.message);
  }
}

async function readJsonFromClipboard() {
  let text;
  try {
    text = await navigator.clipboard.readText();
  } catch (err) {
    text = prompt('クリップボードへのアクセスが拒否されました。JSON を貼り付けてください:');
    if (text == null) return;
  }
  if (!text.trim()) { alert('クリップボードは空です'); return; }
  importFromText(text);
}


// ---------- cell copy/paste ----------
const cellValueFor = (rec, step) => EditFlow.stepValue(rec, step);

async function copyCellValue() {
  const rec = records.find(r => r.id === selectedId);
  if (!rec) return;
  const step = currentStep(rec);
  const value = cellValueFor(rec, step);
  try {
    await navigator.clipboard.writeText(value);
  } catch (err) {
    alert('クリップボードへのコピーに失敗しました: ' + err.message);
  }
}

async function pasteCellValue() {
  const rec = records.find(r => r.id === selectedId);
  if (!rec) return;
  const step = currentStep(rec);
  const field = EditFlow.stepField(step);
  const level = EditFlow.stepLevel(step);
  let text;
  try {
    text = await navigator.clipboard.readText();
  } catch (err) {
    alert('クリップボードの読み取りに失敗しました: ' + err.message);
    return;
  }
  const result = EditFlow.validateEdit(field, text, { parseTime, fmtTime });
  if (!result.ok) { alert(result.error); return; }
  if (field === 'punk' && EditFlow.levelLocked(rec, level)) {
    const missing = lockedLevelsFor(rec, level).map(u => u.toUpperCase()).join(', ');
    alert(`${level.toUpperCase()} は上位レベル（${missing}）が未入力のため編集できません`);
    return;
  }
  if (field === 'punk') rec[level] = result.normalized;
  else rec[field] = result.normalized;
  save();
  renderList();
  renderAggregation();
}

// ---------- events ----------
$('btn-new').addEventListener('click', newRecord);
$('btn-export').addEventListener('click', exportJson);
$('btn-import').addEventListener('click', () => $('file-import').click());
$('btn-clip-export').addEventListener('click', copyJsonToClipboard);
$('btn-clip-import').addEventListener('click', readJsonFromClipboard);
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
$('btn-clear-data').addEventListener('click', () => {
  if (!confirm('全ての記録と設定を削除しますか？\nこの操作は取り消せません。')) return;
  Store.clearAll(localStorage);
  records = [];
  selectedId = null;
  editing = null;
  lastStep = null;
  expanded = new Set();
  aggPeriod = 'week';
  colorLevel = LEVELS[0];
  filterDate = '';
  searchQuery = '';
  page = 1;
  tableWide = false;
  timelineRange = { start: 540, end: 1080 };
  view = 'list';
  theme = 'light';
  $('search-input').value = '';
  $('filter-date').value = '';
  $('settings-modal').hidden = true;
  applyTheme();
  setTableWide(false);
  setView('list');
  render();
  // render/setView/setTableWide re-save defaults; wipe them so storage is truly empty
  Store.clearAll(localStorage);
});

$('btn-theme').addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  Store.saveTheme(localStorage, theme);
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
  if (mod && (e.key.toLowerCase() === 'c' || e.key.toLowerCase() === 'v') && view === 'list' && selectedId && !isTypingTarget(e)) {
    const rec = records.find(r => r.id === selectedId);
    if (rec) {
      e.preventDefault();
      if (e.key.toLowerCase() === 'c') copyCellValue();
      else pasteCellValue();
      return;
    }
  }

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
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && view === 'list') {
    e.preventDefault();
    const sorted = sortedRecords();
    if (!sorted.length) return;
    if (!selectedId || !sorted.some(r => r.id === selectedId)) {
      selectedId = sorted[0].id;
      selectedStep = defaultStep();
    }
    const rec = records.find(r => r.id === selectedId);
    const steps = rec ? EditFlow.navStepsFor(rec, { filterDate, searchQuery }) : navSteps();
    const cur = currentStep(rec);
    const idx = steps.indexOf(cur);
    const next = e.key === 'ArrowLeft' ? idx - 1 : idx + 1;
    if (next >= 0 && next < steps.length) selectedStep = steps[next];
    renderList();
    return;
  }
  if (e.key === 'Tab' && selectedId && view === 'list') {
    e.preventDefault();
    const rec = records.find(r => r.id === selectedId);
    if (rec) {
      const step = lastStep && lastStep.startsWith('punk:') ? lastStep : (lastStep || 'date');
      const field = EditFlow.stepField(step);
      const level = EditFlow.stepLevel(step);
      moveToNextCell(rec, field, e.shiftKey, level);
    }
    return;
  }
  if (e.key === 'Enter') {
    if (selectedId) {
      const rec = records.find(r => r.id === selectedId);
      const step = currentStep(rec);
      const field = EditFlow.stepField(step);
      const level = EditFlow.stepLevel(step);
      editing = { id: selectedId, field, level };
      lastStep = step;
      renderList();
      focusCell(selectedId, field);
    } else {
      newRecord();
    }
    return;
  }
  if ((e.key === 'n' || e.key === 'N') && !mod) { e.preventDefault(); newRecord(); return; }
  if ((e.key === 'd' || e.key === 'D') && !mod) { if (selectedId) { e.preventDefault(); duplicateRecord(selectedId); } return; }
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
