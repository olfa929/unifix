// Quality management screens: KPI dashboard, assets (equipment and maintenance),
// corrective actions, audit log, registers, ISO map and the management review report.
import {
  getWorkspace, getKpis, saveKpiTarget, getAssets, saveEquipment, savePlan, getPlan, recordMaintenance,
  listCorrectiveActions, createCorrectiveAction, getCorrectiveAction, changeCorrectiveAction, getAuditLog,
  getManagementReview, downloadRegister,
} from './api.js';
import { getLanguage, hasKey, t, tCategory, tRole, tStatus } from './i18n.js';
import { enableTooltips, esc, formatDate, formatHours, formatNumber, icon, relativeTime } from './ui.js';
import { createDialog, formError, head, openDetailById, show } from './dialogs.js';

const isAdmin = () => getWorkspace()?.person?.role === 'Administrator';
const today = () => new Date().toISOString().slice(0, 10);
const yearAgo = () => new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
const loading = () => '<section class="gate loading"><span class="spinner"></span><p>' + esc(t('loading')) + '</p></section>';
const failure = error => '<section class="gate"><span class="gate-mark">' + icon('alert') + '</span><p>' + esc(error.message) + '</p></section>';
const opt = (value, label, current) => '<option value="' + esc(value) + '"' + (String(current ?? '') === String(value) ? ' selected' : '') + '>' + esc(label) + '</option>';
const emptyState = (glyph, title, body) => '<div class="empty"><span class="empty-graphic">' + icon(glyph) + '</span><h3>' + esc(title) + '</h3><p>' + esc(body) + '</p></div>';

export function tabs(base, current, items) {
  return '<nav class="tabs" aria-label="' + esc(t('sections')) + '">' + items.map(([key, label, glyph]) =>
    '<a href="#' + base + '/' + key + '"' + (key === current ? ' aria-current="page"' : '') + '>' + icon(glyph) + esc(label) + '</a>').join('') + '</nav>';
}

// ------------------------------------------------------------------ KPI dashboard

const groups = ['responsiveness', 'backlog', 'quality', 'infrastructure', 'prevention', 'improvement'];
let kpiDays = 90;

function formatKpi(unit, value) {
  if (value == null) return '—';
  if (unit === 'hours') return formatHours(value);
  if (unit === 'percent') return formatNumber(value, 1) + ' %';
  if (unit === 'days') return t('daysShort', { n: formatNumber(value, 1) });
  return formatNumber(value);
}
const statusIcon = { ok: 'check', off: 'alert', info: 'activity', nodata: 'clock' };

function sparkline(k) {
  const points = k.trend.filter(p => p.value != null);
  if (points.length < 2) return '<p class="kpi-spark-empty">' + esc(t('trendPending')) + '</p>';
  const values = points.map(p => p.value);
  if (k.target != null) values.push(k.target);
  const max = Math.max(...values, 1), min = Math.min(...values, 0);
  const x = i => 4 + i * (112 / (points.length - 1));
  const y = v => 28 - ((v - min) / (max - min || 1)) * 24;
  const line = points.map((p, i) => x(i).toFixed(1) + ',' + y(p.value).toFixed(1)).join(' ');
  const target = k.target != null ? '<line class="spark-target" x1="2" x2="118" y1="' + y(k.target).toFixed(1) + '" y2="' + y(k.target).toFixed(1) + '"/>' : '';
  const dots = points.map((p, i) => '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p.value).toFixed(1) + '" r="2.6" tabindex="0" data-tip="' + esc(p.month + ' · ' + formatKpi(k.unit, p.value) + (p.target != null ? ' · ' + t('targetShort') + ' ' + formatKpi(k.unit, p.target) : '')) + '"/>').join('');
  return '<svg class="kpi-spark" viewBox="0 0 120 32" role="img" aria-label="' + esc(t('trendLabel', { n: points.length })) + '">' + target + '<polyline points="' + line + '"/>' + dots + '</svg>';
}

function kpiCard(k) {
  const comparator = k.better === 'lower' ? '≤' : '≥';
  const target = k.target != null ? t('targetValue', { v: comparator + ' ' + formatKpi(k.unit, k.target) }) : t('noTarget');
  let delta = '';
  if (k.value != null && k.previous != null && k.value !== k.previous) {
    const improved = k.better === 'lower' ? k.value < k.previous : k.value > k.previous;
    delta = t(improved ? 'deltaBetter' : 'deltaWorse', { v: formatKpi(k.unit, k.previous) });
  } else if (k.previous != null && k.value === k.previous) delta = t('deltaSame');
  const clauses = k.clauses.map(c => '<span class="clause-chip">ISO ' + esc(c.replace(' ', ' §')) + '</span>').join('');
  return '<article class="kpi-card" data-kpi="' + esc(k.key) + '"><header><h3>' + esc(t('kpi_' + k.key)) + '</h3><span class="kpi-status ' + k.status + '">' + icon(statusIcon[k.status]) + esc(t('kpiStatus_' + k.status)) + '</span></header>'
    + '<p class="kpi-desc">' + esc(t('kpiDesc_' + k.key)) + (k.live ? ' ' + esc(t('liveNote')) : '') + '</p>'
    + '<div class="kpi-main"><strong>' + esc(formatKpi(k.unit, k.value)) + '</strong><span class="kpi-target">' + esc(target) + '</span></div>'
    + (delta ? '<p class="kpi-delta">' + esc(delta) + '</p>' : '') + sparkline(k)
    + '<footer><span class="clauses">' + clauses + '</span>' + (isAdmin() ? '<button type="button" class="text-btn" data-edit-target="' + esc(k.key) + '">' + esc(t('editTarget')) + '</button>' : '') + '</footer>'
    + '<form class="target-form" data-target-form="' + esc(k.key) + '" hidden><label>' + esc(t('targetLabel')) + '<input type="number" min="0" step="0.1" value="' + esc(k.target ?? '') + '" required></label><button class="primary small" type="submit">' + esc(t('save')) + '</button><button type="button" class="text-btn" data-reset-target="' + esc(k.key) + '">' + esc(t('resetDefault', { v: k.defaultTarget == null ? '—' : formatKpi(k.unit, k.defaultTarget) })) + '</button><p class="error-text" role="alert"></p></form></article>';
}

export async function renderKpis(container) {
  container.innerHTML = loading();
  try {
    const data = await getKpis(kpiDays);
    if (!container.isConnected) return;
    const counts = { ok: 0, off: 0 };
    for (const k of data.kpis) if (k.status in counts) counts[k.status]++;
    container.innerHTML = '<div class="kpi-toolbar"><p class="kpi-summary">' + icon('check') + esc(t('kpiSummary', { ok: counts.ok, off: counts.off, total: counts.ok + counts.off })) + '</p>'
      + '<label class="select"><span class="visually-hidden">' + esc(t('period')) + '</span><select id="kpi-days">' + [[30, t('last30')], [90, t('last90')], [365, t('last365')]].map(([v, l]) => opt(v, l, kpiDays)).join('') + '</select>' + icon('down') + '</label></div>'
      + '<p class="hint kpi-note">' + esc(t('snapshotNote')) + '</p>'
      + groups.map(g => '<section class="kpi-group"><h2>' + esc(t('kpiGroup_' + g)) + '</h2><div class="kpi-grid">' + data.kpis.filter(k => k.group === g).map(kpiCard).join('') + '</div></section>').join('');
    enableTooltips(container);
    container.querySelector('#kpi-days').addEventListener('change', event => { kpiDays = Number(event.target.value); renderKpis(container); });
    container.addEventListener('click', async event => {
      const edit = event.target.closest('[data-edit-target]');
      if (edit) { const form = container.querySelector('[data-target-form="' + edit.dataset.editTarget + '"]'); form.hidden = !form.hidden; form.querySelector('input').focus(); }
      const reset = event.target.closest('[data-reset-target]');
      if (reset) { try { await saveKpiTarget(reset.dataset.resetTarget, null); renderKpis(container); } catch (error) { reset.closest('form').querySelector('[role=alert]').textContent = error.message; } }
    });
    for (const form of container.querySelectorAll('[data-target-form]')) {
      form.addEventListener('submit', async event => {
        event.preventDefault();
        try { await saveKpiTarget(form.dataset.targetForm, Number(form.querySelector('input').value)); renderKpis(container); }
        catch (error) { form.querySelector('[role=alert]').textContent = error.message; }
      });
    }
  } catch (error) { container.innerHTML = failure(error); }
}

// ------------------------------------------------------------------ Equipment

const equipmentStatuses = ['In service', 'Out of service', 'Retired'];
const statusTone = { 'In service': 'green', 'Out of service': 'rose', Retired: '' };
const tEquipStatus = s => t('equip_' + s.replace(/ /g, ''));
let assetsCache;

async function loadAssets() { assetsCache = await getAssets(); return assetsCache; }

function roomOptions(current, allowEmpty = false) {
  const rooms = getWorkspace().rooms || [];
  return (allowEmpty ? opt('', t('chooseSalle'), current) : '') + rooms.map(r => opt(r.number, t('salle', { n: r.number }) + (r.building ? ' · ' + r.building : '') + (r.label ? ' · ' + r.label : ''), current)).join('');
}

export async function renderEquipment(container) {
  container.innerHTML = loading();
  try {
    const data = await loadAssets();
    if (!container.isConnected) return;
    const draw = () => {
      const q = (container.querySelector('#eq-search')?.value || '').toLowerCase();
      const status = container.querySelector('#eq-status')?.value || '';
      const rows = data.equipment.filter(e => (!status || e.status === status) && (!q || [e.id, e.name, e.room, e.building, e.inventoryCode, e.manufacturer, e.model, e.serial].join(' ').toLowerCase().includes(q)));
      container.querySelector('#eq-results').innerHTML = rows.length ? '<ul class="register">' + rows.map(e => '<li><button type="button" data-equipment="' + esc(e.id) + '"><span class="room-number">' + esc(e.room) + '</span><span class="member-name"><b>' + esc(e.name) + '</b><small>' + esc([e.id, e.inventoryCode, tCategory(e.category), [e.manufacturer, e.model].filter(Boolean).join(' ')].filter(Boolean).join(' · ')) + '</small></span><span class="register-side"><span class="status ' + statusTone[e.status] + '">' + esc(tEquipStatus(e.status)) + '</span>' + (e.calibrationRequired ? '<small>' + icon('sliders') + esc(t('calibrated')) + '</small>' : '') + (e.openReports ? '<small>' + esc(t('openCount', { n: e.openReports })) + '</small>' : '') + '</span></button></li>').join('') + '</ul>'
        : emptyState('wrench', t('noEquipment'), t('noEquipmentDetail'));
    };
    container.innerHTML = '<section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('wrench') + '</span><h2>' + esc(t('equipmentRegister')) + '</h2><span class="count">' + data.equipment.length + '</span>' + (isAdmin() ? '<button class="primary small push" data-new-equipment>' + icon('plus') + esc(t('addEquipment')) + '</button>' : '') + '</div>'
      + '<div class="filters"><label class="search">' + icon('search') + '<input type="search" id="eq-search" placeholder="' + esc(t('searchEquipment')) + '" aria-label="' + esc(t('searchEquipment')) + '"></label><label class="select"><span class="visually-hidden">' + esc(t('status')) + '</span><select id="eq-status">' + opt('', t('allStatuses'), '') + equipmentStatuses.map(s => opt(s, tEquipStatus(s), '')).join('') + '</select>' + icon('down') + '</label></div><div id="eq-results"></div></section>';
    draw();
    container.querySelector('#eq-search').addEventListener('input', draw);
    container.querySelector('#eq-status').addEventListener('change', draw);
    container.addEventListener('click', event => {
      if (event.target.closest('[data-new-equipment]')) openEquipment(null, () => renderEquipment(container));
      const row = event.target.closest('[data-equipment]');
      if (row) openEquipment(data.equipment.find(e => e.id === row.dataset.equipment), () => renderEquipment(container));
    });
  } catch (error) { container.innerHTML = failure(error); }
}

function openEquipment(item, onSaved) {
  const dialog = createDialog();
  const e = item || { status: 'In service', category: 'Equipment' };
  const plans = item ? (assetsCache?.plans || []).filter(p => p.equipmentId === item.id) : [];
  const readOnly = !isAdmin();
  const field = (name, label, value, attrs = '') => '<label class="uf-field">' + esc(label) + '<input name="' + name + '" value="' + esc(value || '') + '" ' + attrs + (readOnly ? ' disabled' : '') + '></label>';
  dialog.innerHTML = head('ticket', item ? item.name : t('addEquipment'), item ? item.id : t('equipmentIntro')) + `<form class="uf-create"><div class="uf-body">
    ${field('name', t('equipmentName'), e.name, 'required maxlength="120"')}
    <div class="uf-fields-pair"><label class="uf-field">${esc(t('salleNumber'))}<select name="room" required ${readOnly ? 'disabled' : ''}>${roomOptions(e.room, true)}</select></label>
    <label class="uf-field">${esc(t('category'))}<select name="category" ${readOnly ? 'disabled' : ''}>${(getWorkspace().categories || []).map(c => opt(c, tCategory(c), e.category)).join('')}</select></label></div>
    <div class="uf-fields-pair">${field('inventoryCode', t('inventoryCode'), e.inventoryCode, 'maxlength="60"')}${field('serial', t('serialNumber'), e.serial, 'maxlength="80"')}</div>
    <div class="uf-fields-pair">${field('manufacturer', t('manufacturer'), e.manufacturer, 'maxlength="80"')}${field('model', t('model'), e.model, 'maxlength="80"')}</div>
    <div class="uf-fields-pair"><label class="uf-field">${esc(t('status'))}<select name="status" ${readOnly ? 'disabled' : ''}>${equipmentStatuses.map(s => opt(s, tEquipStatus(s), e.status)).join('')}</select></label>
    <label class="uf-check"><input type="checkbox" name="calibrationRequired" ${e.calibrationRequired ? 'checked' : ''} ${readOnly ? 'disabled' : ''}>${esc(t('calibrationRequired'))}</label></div>
    <label class="uf-field">${esc(t('notes'))}<textarea name="notes" rows="2" maxlength="1000" ${readOnly ? 'disabled' : ''}>${esc(e.notes || '')}</textarea></label>
    ${item ? '<section class="uf-section"><h3>' + esc(t('maintenancePlans')) + '</h3>' + (plans.length ? '<ul class="uf-mini-list">' + plans.map(p => '<li>' + esc(p.title) + ' · ' + esc(t('kind_' + p.kind)) + ' · ' + esc(t('nextDueOn', { date: formatDate(p.nextDue) })) + '</li>').join('') + '</ul>' : '<p class="uf-muted">' + esc(t('noPlansForEquipment')) + '</p>') + (isAdmin() ? '<button type="button" class="uf-secondary" data-plan-for="' + esc(item.id) + '">' + esc(t('addPlan')) + '</button>' : '') + '</section>' : ''}
    <p class="uf-error" role="alert"></p></div>
    <footer class="uf-footer"><button type="button" class="uf-secondary" data-dismiss>${esc(t('close'))}</button>${readOnly ? '' : '<button type="submit" class="uf-primary">' + esc(t('save')) + '</button>'}</footer></form>`;
  const form = dialog.querySelector('form');
  dialog.querySelector('[data-plan-for]')?.addEventListener('click', () => { dialog.close(); openPlan({ equipmentId: item.id, kind: item.calibrationRequired ? 'Calibration' : 'Preventive' }, onSaved); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    try {
      await saveEquipment({ ...values, id: item?.id, calibrationRequired: form.elements.calibrationRequired.checked });
      dialog.close();
      onSaved();
    } catch (error) { formError(form, error.message); }
  });
  show(dialog);
}

// ------------------------------------------------------------------ Maintenance plans

const kinds = ['Preventive', 'Calibration', 'Inspection'];

export async function renderMaintenance(container) {
  container.innerHTML = loading();
  try {
    const data = await loadAssets();
    if (!container.isConnected) return;
    const mine = getWorkspace().person.role === 'Technician';
    const overdue = data.plans.filter(p => p.active && p.overdue).length;
    const soon = data.plans.filter(p => p.active && p.dueSoon && !p.overdue).length;
    const draw = () => {
      const kind = container.querySelector('#pm-kind').value;
      const scope = container.querySelector('#pm-scope').value;
      const rows = data.plans.filter(p => (!kind || p.kind === kind) && (scope === 'all' || (scope === 'active' && p.active) || (scope === 'mine' && p.active && (!p.technicianId || p.technicianId === getWorkspace().person.id)) || (scope === 'due' && p.active && p.dueSoon)));
      container.querySelector('#pm-results').innerHTML = rows.length ? '<ul class="register">' + rows.map(p => '<li' + (p.active ? '' : ' class="is-deactivated"') + '><button type="button" data-plan="' + esc(p.id) + '"><span class="due-chip ' + (p.overdue ? 'late' : p.dueSoon ? 'soon' : '') + '">' + esc(formatDate(p.nextDue)) + '</span><span class="member-name"><b>' + esc(p.title) + '</b><small>' + esc([t('kind_' + p.kind), p.equipmentName, t('salle', { n: p.room }), p.technicianName || t('anyTechnician'), t('everyDays', { n: p.intervalDays })].filter(Boolean).join(' · ')) + '</small></span><span class="register-side">' + (p.overdue ? '<span class="status overdue">' + icon('alert') + esc(t('overdue')) + '</span>' : p.dueSoon ? '<span class="status amber">' + esc(t('dueSoon')) + '</span>' : '') + (p.lastDoneAt ? '<small>' + esc(t('lastDone', { when: formatDate(p.lastDoneAt), outcome: t('outcome_' + p.lastOutcome) })) + '</small>' : '<small>' + esc(t('neverDone')) + '</small>') + '</span></button></li>').join('') + '</ul>'
        : emptyState('calendar', t('noPlans'), t('noPlansDetail'));
    };
    container.innerHTML = '<div class="chip-row">' + (overdue ? '<span class="status overdue">' + icon('alert') + esc(t('plansOverdue', { n: overdue })) + '</span>' : '<span class="status green">' + icon('check') + esc(t('noPlansOverdue')) + '</span>') + (soon ? '<span class="status amber">' + esc(t('plansDueSoon', { n: soon })) + '</span>' : '') + '</div>'
      + '<section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('calendar') + '</span><h2>' + esc(t('maintenancePlans')) + '</h2><span class="count">' + data.plans.length + '</span>' + (isAdmin() ? '<button class="primary small push" data-new-plan>' + icon('plus') + esc(t('addPlan')) + '</button>' : '') + '</div>'
      + '<div class="filters"><label class="select"><span class="visually-hidden">' + esc(t('maintenanceType')) + '</span><select id="pm-kind">' + opt('', t('allTypes'), '') + kinds.map(k => opt(k, t('kind_' + k), '')).join('') + '</select>' + icon('down') + '</label>'
      + '<label class="select"><span class="visually-hidden">' + esc(t('show')) + '</span><select id="pm-scope">' + (mine ? opt('mine', t('scopeMine'), 'mine') : '') + opt('active', t('scopeActive'), mine ? '' : 'active') + opt('due', t('scopeDue'), '') + opt('all', t('scopeAll'), '') + '</select>' + icon('down') + '</label></div><div id="pm-results"></div></section>';
    draw();
    container.querySelector('#pm-kind').addEventListener('change', draw);
    container.querySelector('#pm-scope').addEventListener('change', draw);
    container.addEventListener('click', event => {
      if (event.target.closest('[data-new-plan]')) openPlan({}, () => renderMaintenance(container));
      const row = event.target.closest('[data-plan]');
      if (row) openPlanDetail(row.dataset.plan, () => renderMaintenance(container));
    });
  } catch (error) { container.innerHTML = failure(error); }
}

function openPlan(plan, onSaved) {
  const dialog = createDialog();
  const p = { kind: 'Preventive', intervalDays: 90, nextDue: today(), active: true, ...plan };
  const equipment = (assetsCache?.equipment || []).filter(e => e.status !== 'Retired');
  dialog.innerHTML = head('calendar', p.id ? p.title : t('addPlan'), p.id || t('planIntro')) + `<form class="uf-create"><div class="uf-body">
    <label class="uf-field">${esc(t('planTitle'))}<input name="title" required maxlength="120" value="${esc(p.title || '')}" placeholder="${esc(t('planTitlePlaceholder'))}"></label>
    <div class="uf-fields-pair"><label class="uf-field">${esc(t('maintenanceType'))}<select name="kind">${kinds.map(k => opt(k, t('kind_' + k), p.kind)).join('')}</select></label>
    <label class="uf-field">${esc(t('intervalDays'))}<input name="intervalDays" type="number" min="1" max="1825" required value="${esc(p.intervalDays)}" list="interval-presets"></label></div>
    <datalist id="interval-presets"><option value="7"><option value="30"><option value="90"><option value="180"><option value="365"></datalist>
    <div class="uf-fields-pair"><label class="uf-field">${esc(t('equipment'))} <span class="uf-muted">(${esc(t('optional'))})</span><select name="equipmentId">${opt('', t('noEquipmentRoomPlan'), p.equipmentId)}${equipment.map(e => opt(e.id, e.name + ' · ' + t('salle', { n: e.room }), p.equipmentId)).join('')}</select></label>
    <label class="uf-field">${esc(t('salleNumber'))}<select name="room">${roomOptions(p.equipmentId ? '' : p.room, true)}</select></label></div>
    <div class="uf-fields-pair"><label class="uf-field">${esc(t('nextDue'))}<input name="nextDue" type="date" required value="${esc(p.nextDue)}"></label>
    <label class="uf-field">${esc(t('technician'))}<select name="technicianId">${opt('', t('anyTechnician'), p.technicianId)}${(assetsCache?.technicians || []).map(u => opt(u.id, u.name, p.technicianId)).join('')}</select></label></div>
    <label class="uf-field">${esc(t('instructions'))}<textarea name="instructions" rows="3" maxlength="2000">${esc(p.instructions || '')}</textarea></label>
    <label class="uf-check"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}>${esc(t('planActive'))}</label>
    <p class="uf-error" role="alert"></p></div>
    <footer class="uf-footer"><button type="button" class="uf-secondary" data-dismiss>${esc(t('cancel'))}</button><button type="submit" class="uf-primary">${esc(t('save'))}</button></footer></form>`;
  const form = dialog.querySelector('form');
  const sync = () => { form.elements.room.disabled = Boolean(form.elements.equipmentId.value); };
  form.elements.equipmentId.addEventListener('change', sync);
  sync();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    try {
      await savePlan({ ...values, id: p.id, intervalDays: Number(values.intervalDays), active: form.elements.active.checked, room: values.room || null, equipmentId: values.equipmentId || null, technicianId: values.technicianId || null });
      dialog.close();
      onSaved();
    } catch (error) { formError(form, error.message); }
  });
  show(dialog);
}

async function openPlanDetail(id, onChange) {
  const dialog = createDialog();
  dialog.innerHTML = head('calendar', id, t('loading')) + '<div class="uf-body">' + loading() + '</div>';
  show(dialog);
  try {
    const { plan } = await getPlan(id);
    const outcomes = plan.kind === 'Preventive' ? ['Done', 'Failed'] : ['Passed', 'Failed'];
    const summary = (assetsCache?.plans || []).find(p => p.id === id) || plan;
    dialog.innerHTML = head('calendar', plan.title, plan.id + ' · ' + t('kind_' + plan.kind)) + `<div class="uf-body">
      <dl class="uf-facts"><div><dt>${esc(t('equipment'))}</dt><dd>${esc(plan.equipmentName || '—')}</dd></div><div><dt>${esc(t('salleNumber'))}</dt><dd>${esc(plan.room || '—')}</dd></div>
      <div><dt>${esc(t('nextDue'))}</dt><dd>${esc(formatDate(plan.nextDue))} (${esc(relativeTime(plan.nextDue + 'T12:00:00'))})</dd></div><div><dt>${esc(t('intervalDays'))}</dt><dd>${esc(t('everyDays', { n: plan.intervalDays }))}</dd></div></dl>
      ${plan.instructions ? '<section class="uf-section"><h3>' + esc(t('instructions')) + '</h3><p class="uf-description">' + esc(plan.instructions) + '</p></section>' : ''}
      ${plan.active ? `<section class="uf-section"><h3>${esc(t('recordCompletion'))}</h3><form class="uf-action" data-record>
        <div class="uf-fields-pair"><label class="uf-field">${esc(t('outcome'))}<select name="outcome">${outcomes.map(o => opt(o, t('outcome_' + o), outcomes[0])).join('')}</select></label>
        ${plan.kind === 'Preventive' ? '' : '<label class="uf-field">' + esc(t('certificate')) + '<input name="certificate" maxlength="120" placeholder="CAL-2026-001"></label>'}</div>
        <label class="uf-field">${esc(t('notes'))}<textarea name="notes" rows="2" maxlength="2000" placeholder="${esc(t('recordNotesPlaceholder'))}"></textarea></label>
        <button type="submit" class="uf-primary">${esc(t('saveRecord'))}</button><p class="uf-hint">${esc(t('recordImmutable'))}</p><p class="uf-error" role="alert"></p></form></section>` : '<p class="uf-muted">' + esc(t('planInactive')) + '</p>'}
      <section class="uf-section"><h3>${esc(t('maintenanceHistory'))}</h3>${plan.records.length ? '<div class="table-scroll"><table class="tech-table"><thead><tr><th>' + esc(t('date')) + '</th><th>' + esc(t('outcome')) + '</th><th>' + esc(t('dueOn')) + '</th><th>' + esc(t('performedBy')) + '</th><th>' + esc(t('certificate')) + '</th></tr></thead><tbody>' + plan.records.map(r => '<tr><td>' + esc(formatDate(r.performedAt, true)) + '</td><td>' + esc(t('outcome_' + r.outcome)) + (r.onTime ? '' : ' · <span class="warn-text">' + esc(t('late')) + '</span>') + (r.notes ? '<small class="cell-note">' + esc(r.notes) + '</small>' : '') + '</td><td>' + esc(formatDate(r.dueDate)) + '</td><td>' + esc(r.performedBy) + '</td><td>' + esc(r.certificate || '—') + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="uf-muted">' + esc(t('noRecords')) + '</p>'}</section>
      ${isAdmin() ? '<div><button type="button" class="uf-secondary" data-edit-plan>' + esc(t('editPlan')) + '</button></div>' : ''}
    </div>`;
    dialog.querySelector('[data-edit-plan]')?.addEventListener('click', () => { dialog.close(); openPlan({ ...summary, ...plan, technicianId: summary.technicianId }, onChange); });
    const form = dialog.querySelector('[data-record]');
    form?.addEventListener('submit', async event => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      const button = form.querySelector('[type=submit]');
      button.disabled = true;
      try {
        await recordMaintenance(id, values);
        dialog.close();
        onChange();
      } catch (error) { formError(form, error.message); button.disabled = false; }
    });
  } catch (error) { dialog.querySelector('.uf-body').innerHTML = failure(error); }
}

// ------------------------------------------------------------------ Corrective actions

const capaSources = ['Recurring problem', 'Safety', 'Calibration', 'Audit finding', 'Other'];
const capaTone = { Open: 'purple', 'In progress': 'amber', Implemented: 'blue', Closed: 'green', Cancelled: '' };
const tSource = s => t('source_' + s.replace(/ /g, ''));
const tCapa = s => t('capa_' + s.replace(/ /g, ''));

export async function renderActions(container) {
  container.innerHTML = loading();
  try {
    const data = await listCorrectiveActions();
    if (!container.isConnected) return;
    const admin = isAdmin();
    const suggestions = data.suggestions.map((s, i) => '<li><span class="suggest-source">' + esc(tSource(s.source)) + '</span><span class="member-name"><b>' + esc(s.source === 'Recurring problem' ? t('suggestRecurring', { n: s.count, c: tCategory(s.category), room: s.room }) : s.source === 'Safety' ? t('suggestSafety', { title: s.title, room: s.room }) : t('suggestCalibration', { title: s.title, room: s.room })) + '</b><small>' + esc(s.reportIds.join(', ')) + '</small></span><button type="button" class="text-btn" data-suggest="' + i + '">' + esc(t('openAction')) + '</button></li>').join('');
    container.innerHTML = (admin && data.suggestions.length ? '<section class="panel suggestions"><div class="panel-title"><span class="section-glyph">' + icon('flag') + '</span><h2>' + esc(t('suggestedActions')) + '</h2><span class="count">' + data.suggestions.length + '</span></div><p class="hint panel-hint">' + esc(t('suggestedActionsHint')) + '</p><ul class="register">' + suggestions + '</ul></section>' : '')
      + '<section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('check') + '</span><h2>' + esc(t('correctiveActions')) + '</h2><span class="count">' + data.actions.length + '</span>' + (admin ? '<button class="primary small push" data-new-action>' + icon('plus') + esc(t('newAction')) + '</button>' : '') + '</div>'
      + (data.actions.length ? '<ul class="register">' + data.actions.map(a => '<li><button type="button" data-action-id="' + esc(a.id) + '"><span class="room-number">' + esc(a.id) + '</span><span class="member-name"><b>' + esc(a.title) + '</b><small>' + esc([tSource(a.source), a.room ? t('salle', { n: a.room }) : '', a.ownerName || t('noOwner'), a.dueDate ? t('dueOn') + ' ' + formatDate(a.dueDate) : ''].filter(Boolean).join(' · ')) + '</small></span><span class="register-side"><span class="status ' + capaTone[a.status] + '">' + esc(tCapa(a.status)) + '</span>' + (a.overdue ? '<span class="status overdue">' + icon('alert') + esc(t('overdue')) + '</span>' : '') + (a.reopenCount ? '<small>' + esc(t('reopened', { n: a.reopenCount })) + '</small>' : '') + '</span></button></li>').join('') + '</ul>'
        : emptyState('check', t('noActions'), t(admin ? 'noActionsDetail' : 'noActionsTech')))
      + '</section>';
    container.addEventListener('click', event => {
      if (event.target.closest('[data-new-action]')) openNewAction({}, data.owners, () => renderActions(container));
      const suggest = event.target.closest('[data-suggest]');
      if (suggest) {
        const s = data.suggestions[Number(suggest.dataset.suggest)];
        const title = s.source === 'Recurring problem' ? t('suggestRecurring', { n: s.count, c: tCategory(s.category), room: s.room }) : s.title;
        openNewAction({ source: s.source, room: s.room, category: s.category, equipmentId: s.equipmentId, reportIds: s.reportIds, title }, data.owners, () => renderActions(container));
      }
      const row = event.target.closest('[data-action-id]');
      if (row) openAction(row.dataset.actionId, data.owners, () => renderActions(container));
    });
  } catch (error) { container.innerHTML = failure(error); }
}

function openNewAction(prefill, owners, onSaved) {
  const dialog = createDialog();
  const equipment = getWorkspace().equipment || [];
  dialog.innerHTML = head('flag', t('newAction'), t('newActionIntro')) + `<form class="uf-create"><div class="uf-body">
    <label class="uf-field">${esc(t('actionTitle'))}<input name="title" required maxlength="160" value="${esc(prefill.title || '')}"></label>
    <label class="uf-field">${esc(t('nonconformity'))}<textarea name="description" rows="3" required maxlength="3000" placeholder="${esc(t('nonconformityPlaceholder'))}"></textarea></label>
    <div class="uf-fields-pair"><label class="uf-field">${esc(t('source'))}<select name="source">${capaSources.map(s => opt(s, tSource(s), prefill.source || 'Other')).join('')}</select></label>
    <label class="uf-field">${esc(t('owner'))}<select name="ownerId">${opt('', t('noOwner'), '')}${owners.map(o => opt(o.id, o.name + ' · ' + tRole(o.role), '')).join('')}</select></label></div>
    <div class="uf-fields-pair"><label class="uf-field">${esc(t('salleNumber'))}<select name="room">${roomOptions(prefill.room, true)}</select></label>
    <label class="uf-field">${esc(t('category'))}<select name="category">${opt('', '—', prefill.category)}${(getWorkspace().categories || []).map(c => opt(c, tCategory(c), prefill.category)).join('')}</select></label></div>
    <div class="uf-fields-pair"><label class="uf-field">${esc(t('equipment'))}<select name="equipmentId">${opt('', '—', prefill.equipmentId)}${equipment.map(e => opt(e.id, e.name + ' · ' + t('salle', { n: e.room }), prefill.equipmentId)).join('')}</select></label>
    <label class="uf-field">${esc(t('dueDate'))}<input name="dueDate" type="date" value="${esc(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10))}"></label></div>
    <label class="uf-field">${esc(t('linkedReports'))}<input name="reportIds" value="${esc((prefill.reportIds || []).join(', '))}" placeholder="UF-12, UF-15"></label>
    <label class="uf-field">${esc(t('rootCause'))} <span class="uf-muted">(${esc(t('canCompleteLater'))})</span><textarea name="rootCause" rows="2" maxlength="3000"></textarea></label>
    <label class="uf-field">${esc(t('actionPlan'))} <span class="uf-muted">(${esc(t('canCompleteLater'))})</span><textarea name="actionPlan" rows="2" maxlength="3000"></textarea></label>
    <p class="uf-error" role="alert"></p></div>
    <footer class="uf-footer"><button type="button" class="uf-secondary" data-dismiss>${esc(t('cancel'))}</button><button type="submit" class="uf-primary">${esc(t('createAction'))}</button></footer></form>`;
  const form = dialog.querySelector('form');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    try {
      const { action } = await createCorrectiveAction({ ...v, room: v.room || null, category: v.category || null, equipmentId: v.equipmentId || null, ownerId: v.ownerId || null, dueDate: v.dueDate || null,
        reportIds: v.reportIds.split(/[\s,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean) });
      dialog.close();
      onSaved();
      openAction(action.id, owners, onSaved);
    } catch (error) { formError(form, error.message); }
  });
  show(dialog);
}

async function openAction(id, owners, onChange) {
  const dialog = createDialog();
  dialog.innerHTML = head('flag', id, t('loading')) + '<div class="uf-body">' + loading() + '</div>';
  show(dialog);
  const render = a => {
    const admin = isAdmin();
    const finished = ['Closed', 'Cancelled'].includes(a.status);
    const editable = !finished;
    const lifecycle = [];
    if (a.status === 'Open') lifecycle.push('<form class="uf-action" data-capa="start"><button class="uf-primary" type="submit">' + esc(t('startAction')) + '</button><p class="uf-error" role="alert"></p></form>');
    if (['Open', 'In progress'].includes(a.status)) lifecycle.push('<form class="uf-action" data-capa="implement"><label class="uf-field">' + esc(t('implementedNote')) + '<textarea name="note" rows="2" required maxlength="2000"></textarea></label><button class="uf-primary" type="submit">' + esc(t('markImplemented')) + '</button><p class="uf-error" role="alert"></p></form>');
    if (a.status === 'Implemented' && admin) lifecycle.push('<form class="uf-action" data-capa="verify"><label class="uf-field">' + esc(t('effectivenessCheck')) + '<textarea name="note" rows="2" required maxlength="2000" placeholder="' + esc(t('effectivenessPlaceholder')) + '"></textarea></label><div class="uf-action-row"><button class="uf-primary" type="submit" name="effective" value="true">' + esc(t('effective')) + '</button><button class="uf-danger" type="submit" name="effective" value="false">' + esc(t('notEffective')) + '</button></div><p class="uf-error" role="alert"></p></form>');
    if (a.status === 'Implemented' && !admin) lifecycle.push('<p class="uf-muted">' + esc(t('awaitingVerification')) + '</p>');
    const timeline = [...a.events].reverse().map(e => '<li><div class="uf-timeline-dot"></div><div><p><b>' + esc(t('capaEvent_' + e.kind)) + (e.kind === 'verify' ? ' · ' + esc(t(e.data.effective ? 'effective' : 'notEffective')) : '') + '</b>' + (e.note ? '<br>' + esc(e.note) : '') + '</p><small>' + esc(e.actorName) + ' · ' + esc(formatDate(e.at, true)) + '</small></div></li>').join('');
    dialog.innerHTML = head('flag', a.title, a.id + ' · ' + tSource(a.source)) + `<div class="uf-body">
      <div class="uf-state-row"><span class="uf-state uf-state-${esc(a.status.toLowerCase().replace(/ /g, '-'))}">${esc(tCapa(a.status))}</span>${a.overdue ? '<span class="uf-state uf-state-overdue">' + esc(t('overdue')) + '</span>' : ''}${a.reopenCount ? '<span class="uf-state">' + esc(t('reopened', { n: a.reopenCount })) + '</span>' : ''}</div>
      <dl class="uf-facts"><div><dt>${esc(t('owner'))}</dt><dd>${esc(a.ownerName || t('noOwner'))}</dd></div><div><dt>${esc(t('dueDate'))}</dt><dd>${esc(a.dueDate ? formatDate(a.dueDate) : '—')}</dd></div>
      <div><dt>${esc(t('salleNumber'))}</dt><dd>${esc(a.room || '—')}</dd></div><div><dt>${esc(t('category'))}</dt><dd>${esc(a.category ? tCategory(a.category) : '—')}</dd></div>
      ${a.equipmentName ? '<div><dt>' + esc(t('equipment')) + '</dt><dd>' + esc(a.equipmentName) + '</dd></div>' : ''}</dl>
      <section class="uf-section"><h3>${esc(t('nonconformity'))}</h3><p class="uf-description">${esc(a.description)}</p>
      ${a.reports.length ? '<div class="uf-linked">' + a.reports.map(r => '<button type="button" class="uf-tab" data-open-report="' + esc(r.id) + '">' + esc(r.id + ' · ' + r.title + ' · ' + tStatus(r.status)) + '</button>').join('') + '</div>' : ''}</section>
      <form class="uf-action" data-capa="update"><label class="uf-field">${esc(t('rootCause'))}<textarea name="rootCause" rows="3" maxlength="3000" ${editable ? '' : 'disabled'}>${esc(a.rootCause)}</textarea></label>
      <label class="uf-field">${esc(t('actionPlan'))}<textarea name="actionPlan" rows="3" maxlength="3000" ${editable ? '' : 'disabled'}>${esc(a.actionPlan)}</textarea></label>
      ${admin && editable ? '<div class="uf-fields-pair"><label class="uf-field">' + esc(t('owner')) + '<select name="ownerId">' + opt('', t('noOwner'), a.ownerId) + owners.map(o => opt(o.id, o.name, a.ownerId)).join('') + '</select></label><label class="uf-field">' + esc(t('dueDate')) + '<input type="date" name="dueDate" value="' + esc(a.dueDate || '') + '"></label></div>' : ''}
      ${editable ? '<button type="submit" class="uf-secondary">' + esc(t('saveAnalysis')) + '</button>' : ''}<p class="uf-error" role="alert"></p></form>
      ${lifecycle.length ? '<section class="uf-section"><h3>' + esc(t('lifecycle')) + '</h3>' + lifecycle.join('') + '</section>' : ''}
      <section class="uf-section"><h3>${esc(t('history'))}</h3><ol class="uf-timeline">${timeline}</ol></section>
      <form class="uf-action" data-capa="comment"><label class="uf-field">${esc(t('addComment'))}<textarea name="note" rows="2" required maxlength="2000"></textarea></label><button type="submit" class="uf-secondary">${esc(t('postComment'))}</button><p class="uf-error" role="alert"></p></form>
      ${admin && editable ? '<form class="uf-action" data-capa="cancel"><details><summary class="uf-text-button">' + esc(t('cancelAction')) + '</summary><label class="uf-field">' + esc(t('reason')) + '<textarea name="note" rows="2" required maxlength="2000"></textarea></label><button type="submit" class="uf-danger">' + esc(t('confirmCancel')) + '</button></details><p class="uf-error" role="alert"></p></form>' : ''}
    </div>`;
    for (const button of dialog.querySelectorAll('[data-open-report]')) button.addEventListener('click', () => { dialog.close(); openDetailById(getWorkspace().person.id, button.dataset.openReport, () => {}); });
    for (const form of dialog.querySelectorAll('[data-capa]')) {
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(form));
        const payload = { ...values, action: form.dataset.capa };
        if (form.dataset.capa === 'verify') payload.effective = event.submitter?.value === 'true';
        if (form.dataset.capa === 'update' && admin) { payload.ownerId = values.ownerId || null; payload.dueDate = values.dueDate || null; }
        try {
          const { action } = await changeCorrectiveAction(a.id, payload);
          render(action);
          onChange();
        } catch (error) { formError(form, error.message); }
      });
    }
  };
  try { render((await getCorrectiveAction(id)).action); }
  catch (error) { dialog.querySelector('.uf-body').innerHTML = failure(error); }
}

// ------------------------------------------------------------------ Audit log

export async function renderAudit(container) {
  container.innerHTML = loading();
  try {
    const first = await getAuditLog();
    if (!container.isConnected) return;
    const integrity = first.integrity;
    const rows = entries => entries.map(e => '<tr><td>' + esc(formatDate(e.at, true)) + '</td><td>' + esc(e.actorName || '—') + '</td><td>' + esc(hasKey('audit_' + e.action.replace(/\./g, '_')) ? t('audit_' + e.action.replace(/\./g, '_')) : e.action) + '</td><td>' + esc(e.target) + '</td><td><code title="' + esc(e.hash) + '">' + esc(e.hash.slice(0, 10)) + '…</code></td></tr>').join('');
    container.innerHTML = '<section class="integrity ' + (integrity.ok ? 'ok' : 'broken') + '" role="status">' + icon(integrity.ok ? 'check' : 'alert') + '<div><b>' + esc(t(integrity.ok ? 'integrityOk' : 'integrityBroken', { n: integrity.entries, seq: integrity.brokenAt })) + '</b><small>' + esc(t('integrityDetail')) + (integrity.ok ? ' ' + esc(t('lastHash')) + ' <code>' + esc(integrity.lastHash.slice(0, 16)) + '…</code>' : '') + '</small></div></section>'
      + '<section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('key') + '</span><h2>' + esc(t('auditLog')) + '</h2></div><p class="hint panel-hint">' + esc(t('auditLogHint')) + '</p><div class="table-scroll"><table class="tech-table audit-table"><thead><tr><th>' + esc(t('date')) + '</th><th>' + esc(t('actor')) + '</th><th>' + esc(t('auditAction')) + '</th><th>' + esc(t('auditTarget')) + '</th><th>' + esc(t('hash')) + '</th></tr></thead><tbody id="audit-rows">' + rows(first.entries) + '</tbody></table></div>'
      + (first.entries.length === 100 ? '<div class="panel-body"><button class="text-btn" id="audit-more">' + esc(t('loadMore')) + '</button></div>' : '') + '</section>';
    let last = first.entries.at(-1)?.seq;
    container.querySelector('#audit-more')?.addEventListener('click', async event => {
      const next = await getAuditLog(last);
      container.querySelector('#audit-rows').insertAdjacentHTML('beforeend', rows(next.entries));
      last = next.entries.at(-1)?.seq;
      if (next.entries.length < 100) event.target.remove();
    });
  } catch (error) { container.innerHTML = failure(error); }
}

// ------------------------------------------------------------------ Registers and review

const registers = ['reports', 'history', 'corrective-actions', 'maintenance', 'equipment', 'kpis', 'audit-log'];

export function renderRegisters(container) {
  container.innerHTML = '<section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('file') + '</span><h2>' + esc(t('managementReview')) + '</h2></div><div class="panel-body review-form"><p class="hint">' + esc(t('managementReviewHint')) + '</p>'
    + '<div class="pair"><label class="date-filter">' + esc(t('from')) + '<input type="date" id="reg-from" value="' + yearAgo() + '"></label><label class="date-filter">' + esc(t('to')) + '<input type="date" id="reg-to" value="' + today() + '"></label></div>'
    + '<button class="primary" id="make-review">' + icon('file') + esc(t('generateReview')) + '</button></div></section>'
    + '<section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('down') + '</span><h2>' + esc(t('registers')) + '</h2></div><p class="hint panel-hint">' + esc(t('registersHint')) + '</p><ul class="register">'
    + registers.map(name => '<li><div class="register-row"><span class="member-name"><b>' + esc(t('register_' + name.replace(/-/g, '_'))) + '</b><small>' + esc(t('registerDesc_' + name.replace(/-/g, '_'))) + '</small></span><button class="text-btn" data-register="' + name + '">' + icon('down') + esc(t('downloadCsv')) + '</button></div></li>').join('')
    + '</ul><p id="reg-status" class="panel-body hint" role="status"></p></section>';
  container.querySelector('#make-review').addEventListener('click', () => {
    location.hash = 'review/' + container.querySelector('#reg-from').value + '/' + container.querySelector('#reg-to').value;
  });
  container.addEventListener('click', async event => {
    const button = event.target.closest('[data-register]');
    if (!button) return;
    const status = container.querySelector('#reg-status');
    button.disabled = true;
    try {
      const file = await downloadRegister(button.dataset.register, container.querySelector('#reg-from').value, container.querySelector('#reg-to').value);
      status.textContent = t('downloaded', { file });
    } catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  });
}

// ISO 21001 requirements maintained with UniFix evidence, and ISO 41001 preparation.
const isoMap = [
  { std: '21001', clause: '7.1.3', key: 'facilities', kpis: ['resolution_hours', 'on_target_pct'], link: 'reports' },
  { std: '21001', clause: '7.1.4', key: 'environment', kpis: ['safety_response_hours', 'repeat_pct'], link: 'reports' },
  { std: '21001', clause: '7.1.5', key: 'measuring', kpis: ['calibration_compliance_pct'], link: 'assets/maintenance' },
  { std: '21001', clause: '7.5', key: 'documented', integrity: true, link: 'quality/audit' },
  { std: '21001', clause: '9.1.2', key: 'satisfaction', notCovered: true },
  { std: '21001', clause: '9.1', key: 'monitoring', kpis: ['on_target_pct', 'aged_open'], link: 'analytics/kpis' },
  { std: '21001', clause: '9.2', key: 'internalAudit', link: 'quality/registers' },
  { std: '21001', clause: '9.3', key: 'review', link: 'quality/registers' },
  { std: '21001', clause: '10.1', key: 'corrective', kpis: ['capa_overdue', 'capa_effective_pct'], link: 'quality/actions' },
  { std: '21001', clause: '10.2', key: 'improvement', kpis: ['preventive_ratio_pct', 'repeat_pct'], link: 'analytics/kpis' },
  { std: '41001', clause: '4.3', key: 'fmScope', link: 'assets/rooms' },
  { std: '41001', clause: '6.2', key: 'fmObjectives', link: 'analytics/kpis' },
  { std: '41001', clause: '7.5', key: 'documented', integrity: true, link: 'quality/audit' },
  { std: '41001', clause: '8.1', key: 'operations', kpis: ['pm_on_time_pct', 'overdue_tasks', 'review_hours'], link: 'assets/maintenance' },
  { std: '41001', clause: '9.1', key: 'monitoring', kpis: ['on_target_pct', 'out_of_service'], link: 'analytics/kpis' },
  { std: '41001', clause: '9.3', key: 'review', link: 'quality/registers' },
  { std: '41001', clause: '10.1', key: 'corrective', kpis: ['capa_overdue', 'capa_effective_pct'], link: 'quality/actions' },
];

export async function renderIsoMap(container) {
  container.innerHTML = loading();
  let kpiData = null, integrity = null;
  try { [kpiData, integrity] = await Promise.all([getKpis(90), getAuditLog().then(r => r.integrity)]); } catch { /* the map still renders without live values */ }
  if (!container.isConnected) return;
  const byKey = new Map((kpiData?.kpis || []).map(k => [k.key, k]));
  const live = row => {
    if (row.notCovered) return '<span class="status">' + esc(t('notCovered')) + '</span>';
    if (row.integrity) return integrity ? '<span class="kpi-status ' + (integrity.ok ? 'ok' : 'off') + '">' + icon(integrity.ok ? 'check' : 'alert') + esc(t(integrity.ok ? 'chainIntact' : 'chainBroken')) + '</span>' : '';
    return (row.kpis || []).map(key => { const k = byKey.get(key); return k ? '<span class="kpi-status ' + k.status + '" title="' + esc(t('kpi_' + key)) + '">' + icon(statusIcon[k.status]) + esc(t('kpi_' + key) + ': ' + formatKpi(k.unit, k.value)) + '</span>' : ''; }).join('');
  };
  const table = std => '<div class="table-scroll"><table class="tech-table iso-table"><thead><tr><th>' + esc(t('clause')) + '</th><th>' + esc(t('requirement')) + '</th><th>' + esc(t('evidence')) + '</th><th>' + esc(t('liveStatus')) + '</th></tr></thead><tbody>'
    + isoMap.filter(r => r.std === std).map(r => '<tr><th scope="row">§' + esc(r.clause) + '</th><td><b>' + esc(t('iso_' + r.key)) + '</b></td><td>' + esc(t('isoEvidence_' + r.key)) + (r.link ? ' <a href="#' + r.link + '">' + esc(t('open')) + '</a>' : '') + '</td><td class="iso-live">' + live(r) + '</td></tr>').join('') + '</tbody></table></div>';
  container.innerHTML = '<p class="hint iso-caveat">' + icon('alert') + esc(t('isoCaveat')) + '</p>'
    + '<section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('check') + '</span><h2>' + esc(t('iso21001Title')) + '</h2></div><p class="hint panel-hint">' + esc(t('iso21001Hint')) + '</p>' + table('21001') + '</section>'
    + '<section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('building') + '</span><h2>' + esc(t('iso41001Title')) + '</h2></div><p class="hint panel-hint">' + esc(t('iso41001Hint')) + '</p>' + table('41001') + '</section>';
}

// ------------------------------------------------------------------ Management review report (printable)

export async function renderReview(main, from, to) {
  main.innerHTML = loading();
  try {
    const r = await getManagementReview(from, to);
    if (!main.isConnected) return;
    const row = cells => '<tr>' + cells.map(c => '<td>' + c + '</td>').join('') + '</tr>';
    const kpiRows = r.indicators.map(k => row([esc(t('kpi_' + k.key)), esc(formatKpi(k.unit, k.value)), esc(k.target == null ? '—' : (k.better === 'lower' ? '≤ ' : '≥ ') + formatKpi(k.unit, k.target)), esc(formatKpi(k.unit, k.previous)), '<span class="kpi-status ' + k.status + '">' + icon(statusIcon[k.status]) + esc(t('kpiStatus_' + k.status)) + '</span>', esc(k.clauses.map(c => 'ISO ' + c).join(', '))])).join('');
    const capaRows = list => list.length ? '<table class="tech-table"><thead><tr><th>' + esc(t('reference')) + '</th><th>' + esc(t('actionTitle')) + '</th><th>' + esc(t('owner')) + '</th><th>' + esc(t('dueDate')) + '</th><th>' + esc(t('status')) + '</th></tr></thead><tbody>' + list.map(a => row([esc(a.id), esc(a.title), esc(a.ownerName || '—'), esc(a.dueDate ? formatDate(a.dueDate) : '—') + (a.overdue ? ' <b class="warn-text">' + esc(t('overdue')) + '</b>' : ''), esc(tCapa(a.status)) + (a.reopenCount ? ' · ' + esc(t('reopened', { n: a.reopenCount })) : '')])).join('') + '</tbody></table>' : '<p>' + esc(t('none')) + '</p>';
    const list = (items, render) => items.length ? '<ul>' + items.map(i => '<li>' + render(i) + '</li>').join('') + '</ul>' : '<p>' + esc(t('none')) + '</p>';
    const m = r.maintenance;
    main.innerHTML = '<div class="review-actions no-print"><a class="text-btn" href="#quality/registers">' + esc(t('back')) + '</a><button class="primary" id="print-review">' + icon('file') + esc(t('printPdf')) + '</button></div>'
      + '<article class="review-doc">'
      + '<header class="review-head"><img src="/symbol.png" alt=""><div><p class="review-kicker">Institut Supérieur des Technologies Médicales de Tunis · UniFix</p><h1>' + esc(t('reviewTitle')) + '</h1><p>' + esc(t('reviewPeriod', { from: formatDate(r.from), to: formatDate(r.to) })) + ' · ' + esc(t('reviewGenerated', { by: r.generatedBy, at: formatDate(r.generatedAt, true) })) + '</p><p class="review-ref">ISO 21001:2018 §9.3 · ' + esc(t('reviewPrepares41001')) + '</p></div></header>'
      + '<section><h2>1. ' + esc(t('reviewSummary')) + '</h2><p>' + esc(t('reviewSummaryText', { reports: r.reports.total, offTarget: r.offTarget.length, total: r.indicators.filter(k => k.target != null).length, open: r.capa.open.length, safety: r.reports.safety.length })) + '</p></section>'
      + '<section><h2>2. ' + esc(t('reviewPerformance')) + '</h2><p class="hint">' + esc(t('reviewPrevious', { from: formatDate(r.previousFrom) })) + '</p><table class="tech-table"><thead><tr><th>' + esc(t('indicator')) + '</th><th>' + esc(t('value')) + '</th><th>' + esc(t('targetLabel')) + '</th><th>' + esc(t('previousPeriod')) + '</th><th>' + esc(t('status')) + '</th><th>ISO</th></tr></thead><tbody>' + kpiRows + '</tbody></table></section>'
      + '<section><h2>3. ' + esc(t('reviewActivity')) + '</h2><div class="review-columns"><div><h3>' + esc(t('byCategory')) + '</h3>' + list(r.reports.byCategory, c => esc(tCategory(c.category)) + ' — ' + c.count) + '</div><div><h3>' + esc(t('building')) + '</h3>' + list(r.reports.byBuilding, b => esc(b.building) + ' — ' + b.count) + '</div><div><h3>' + esc(t('status')) + '</h3>' + list(r.reports.byStatus, s => esc(tStatus(s.status)) + ' — ' + s.count) + '</div></div>'
      + '<h3>' + esc(t('safetyIssues')) + '</h3>' + list(r.reports.safety, s => esc(s.id + ' · ' + s.title + ' · ' + t('salle', { n: s.room }) + ' · ' + tStatus(s.status)) + (s.responseHours != null ? ' · ' + esc(t('respondedIn', { v: formatHours(s.responseHours) })) : '')) + '</section>'
      + '<section><h2>4. ' + esc(t('reviewCorrective')) + '</h2><h3>' + esc(t('openedInPeriod', { n: r.capa.opened.length })) + '</h3>' + capaRows(r.capa.opened) + '<h3>' + esc(t('closedInPeriod', { n: r.capa.closed.length })) + '</h3>' + capaRows(r.capa.closed) + '<h3>' + esc(t('stillOpen', { n: r.capa.open.length })) + '</h3>' + capaRows(r.capa.open) + '</section>'
      + '<section><h2>5. ' + esc(t('reviewInfrastructure')) + '</h2><p>' + esc(t('maintenanceSummary', { total: m.records.total, onTime: m.records.onTime, failed: m.records.failed })) + '</p><h3>' + esc(t('overduePlans')) + '</h3>' + list(m.overduePlans, p => esc(p.id + ' · ' + p.title + ' · ' + t('kind_' + p.kind) + ' · ' + (p.equipment || t('salle', { n: p.room })) + ' · ' + t('dueOn') + ' ' + formatDate(p.nextDue))) + '<h3>' + esc(t('outOfServiceEquipment')) + '</h3>' + list(m.outOfService, e => esc(e.id + ' · ' + e.name + ' · ' + t('salle', { n: e.room }))) + '</section>'
      + '<section><h2>6. ' + esc(t('reviewResources')) + '</h2><table class="tech-table"><thead><tr><th>' + esc(t('technician')) + '</th><th>' + esc(t('openReports')) + '</th><th>' + esc(t('resolvedCount')) + '</th><th>' + esc(t('maintenanceDone')) + '</th></tr></thead><tbody>' + r.technicians.map(x => row([esc(x.name), x.open, x.resolved, x.maintenance])).join('') + '</tbody></table></section>'
      + '<section><h2>7. ' + esc(t('reviewOpportunities')) + '</h2>' + list([...r.offTarget.map(k => t('opportunityKpi', { kpi: t('kpi_' + k) })), ...r.suggestions.slice(0, 8).map(s => s.source === 'Recurring problem' ? t('suggestRecurring', { n: s.count, c: tCategory(s.category), room: s.room }) : tSource(s.source) + ': ' + (s.title || '') + ' (' + t('salle', { n: s.room }) + ')')], esc) + '<p class="hint">' + esc(t('satisfactionNotCovered')) + '</p></section>'
      + '<section><h2>8. ' + esc(t('reviewIntegrity')) + '</h2><p>' + esc(t(r.integrity.ok ? 'integrityStatementOk' : 'integrityStatementBroken', { n: r.integrity.entries, period: r.integrity.entriesInPeriod, seq: r.integrity.brokenAt })) + '</p><p class="hint">' + esc(t('lastHash')) + ' <code>' + esc(r.integrity.lastHash) + '</code></p></section>'
      + '<section class="review-decisions"><h2>9. ' + esc(t('reviewDecisions')) + '</h2><p class="hint">' + esc(t('reviewDecisionsHint')) + '</p><div class="write-lines"><span></span><span></span><span></span><span></span><span></span></div>'
      + '<div class="signatures"><div><span></span>' + esc(t('signatureDirector')) + '</div><div><span></span>' + esc(t('signatureQuality')) + '</div><div><span></span>' + esc(t('signatureMaintenance')) + '</div></div></section>'
      + '</article>';
    main.querySelector('#print-review').addEventListener('click', () => window.print());
  } catch (error) { main.innerHTML = failure(error); }
}

export { getLanguage };
