import { getAnalytics } from './api.js';
import { getLanguage, t, tCategory } from './i18n.js';
import { enableTooltips, esc, formatHours, formatNumber, icon } from './ui.js';

let period = 90;

function tile(label, value, detail = '', tone = '') {
  return '<article class="kpi' + (tone ? ' ' + tone : '') + '"><p>' + esc(label) + '</p><strong>' + esc(value) + '</strong>' + (detail ? '<small>' + esc(detail) + '</small>' : '') + '</article>';
}

function monthLabel(month) {
  const [year, m] = month.split('-').map(Number);
  return new Intl.DateTimeFormat({ fr: 'fr-FR', en: 'en-GB', ar: 'ar-TN' }[getLanguage()], { month: 'short' }).format(new Date(year, m - 1, 1));
}

// Grouped columns: submitted vs resolved per month. One y-scale; heights are set
// through the CSSOM after rendering because the CSP forbids inline style attributes.
function monthly(rows) {
  const max = Math.max(1, ...rows.flatMap(r => [r.submitted, r.resolved]));
  const step = Math.max(1, Math.ceil(max / 4));
  const top = step * 4;
  const grid = [4, 3, 2, 1, 0].map(i => '<span data-pos="' + (i * step / top * 100) + '">' + formatNumber(i * step) + '</span>').join('');
  const groups = rows.map(r => '<div class="col-group"><div class="cols">'
    + '<i class="col submitted" data-h="' + (r.submitted / top * 100) + '" data-tip="' + esc(monthLabel(r.month) + ' · ' + t('submittedSeries') + ': ' + r.submitted) + '" tabindex="0"></i>'
    + '<i class="col resolved" data-h="' + (r.resolved / top * 100) + '" data-tip="' + esc(monthLabel(r.month) + ' · ' + t('resolvedSeries') + ': ' + r.resolved) + '" tabindex="0"></i>'
    + '</div><span class="col-label">' + esc(monthLabel(r.month)) + '</span></div>').join('');
  const table = '<details class="data-table"><summary>' + esc(t('showTable')) + '</summary><table><thead><tr><th>' + esc(t('month')) + '</th><th>' + esc(t('submittedSeries')) + '</th><th>' + esc(t('resolvedSeries')) + '</th></tr></thead><tbody>' + rows.map(r => '<tr><td>' + esc(r.month) + '</td><td>' + r.submitted + '</td><td>' + r.resolved + '</td></tr>').join('') + '</tbody></table></details>';
  return '<div class="legend"><span><i class="swatch submitted"></i>' + esc(t('submittedSeries')) + '</span><span><i class="swatch resolved"></i>' + esc(t('resolvedSeries')) + '</span></div>'
    + '<div class="column-chart" role="img" aria-label="' + esc(t('monthlyChartLabel')) + '"><div class="y-axis">' + grid + '</div><div class="plot"><div class="gridlines">' + [4,3,2,1].map(i => '<b data-pos="' + (i * 25) + '"></b>').join('') + '</div>' + groups + '</div></div>' + table;
}

// Horizontal bars for one measure: every bar the same hue, value labels in text ink.
function bars(rows, { label, value, detail }) {
  const max = Math.max(1, ...rows.map(value));
  return '<ul class="bar-list">' + rows.map(r => '<li><span class="bar-label">' + esc(label(r)) + (detail ? '<small>' + esc(detail(r)) + '</small>' : '') + '</span><span class="bar-track" data-tip="' + esc(label(r) + ': ' + value(r)) + '"><i class="bar" data-w="' + (value(r) / max * 100) + '"></i></span><span class="bar-value">' + formatNumber(value(r)) + '</span></li>').join('') + '</ul>';
}

function panel(glyph, title, body, extra = '') {
  return '<section class="panel analytics-panel' + extra + '"><div class="panel-title"><span class="section-glyph">' + icon(glyph) + '</span><h2>' + esc(title) + '</h2></div><div class="panel-body">' + body + '</div></section>';
}

function view(data) {
  const s = data.summary;
  const sla = data.sla;
  const kpis = '<section class="kpis" aria-label="' + esc(t('keyFigures')) + '">'
    + tile(t('totalReports'), formatNumber(s.total), t('periodNote'))
    + tile(t('openReports'), formatNumber(s.open))
    + tile(t('overdueCount'), formatNumber(s.overdue), t('overdueNote'), s.overdue ? 'warn' : '')
    + tile(t('avgResolution'), formatHours(s.avgResolutionHours), t('medianValue', { v: formatHours(s.medianResolutionHours) }))
    + tile(t('avgAssign'), formatHours(s.avgAssignHours), t('reviewTarget', { v: formatHours(sla.reviewHours) }))
    + tile(t('slaCompliance'), s.slaCompliance == null ? '—' : s.slaCompliance + ' %', t('slaTargets', { high: formatHours(sla.resolveHours.High), medium: formatHours(sla.resolveHours.Medium), low: formatHours(sla.resolveHours.Low) }))
    + '</section>';
  const categories = data.byCategory.length ? bars(data.byCategory, { label: r => tCategory(r.category), value: r => r.total, detail: r => t('openAvg', { open: r.open, avg: formatHours(r.avgResolutionHours) }) }) : '<p class="muted-text">' + esc(t('noData')) + '</p>';
  const rooms = data.byRoom.length ? bars(data.byRoom, { label: r => t('salle', { n: r.room }), value: r => r.total, detail: r => [r.building, r.label, t('openCount', { n: r.open })].filter(Boolean).join(' · ') }) : '<p class="muted-text">' + esc(t('noData')) + '</p>';
  const techs = data.technicians.length ? '<div class="table-scroll"><table class="tech-table"><thead><tr><th>' + esc(t('technician')) + '</th><th>' + esc(t('readyToStart')) + '</th><th>' + esc(t('inProgressCount')) + '</th><th>' + esc(t('overdueCount')) + '</th><th>' + esc(t('resolvedCount')) + '</th><th>' + esc(t('avgResolution')) + '</th></tr></thead><tbody>'
    + data.technicians.map(tech => '<tr><th scope="row">' + esc(tech.name) + (tech.specialties?.length ? '<small>' + esc(tech.specialties.map(tCategory).join(', ')) + '</small>' : '') + '</th><td>' + tech.assigned + '</td><td>' + tech.inProgress + '</td><td' + (tech.overdue ? ' class="warn-text"' : '') + '>' + tech.overdue + '</td><td>' + tech.resolved + '</td><td>' + esc(formatHours(tech.avgResolutionHours)) + '</td></tr>').join('')
    + '</tbody></table></div>' : '<p class="muted-text">' + esc(t('noTechnicians')) + '</p>';
  return kpis
    + panel('activity', t('monthlyTrend'), monthly(data.byMonth), ' wide')
    + '<div class="analytics-grid">' + panel('file', t('byCategory'), categories) + panel('door', t('topRooms'), rooms) + '</div>'
    + panel('team', t('technicianWorkload'), techs, ' wide');
}

function applyGeometry(root) {
  for (const node of root.querySelectorAll('[data-w]')) node.style.width = Math.max(Number(node.dataset.w), 0.8) + '%';
  for (const node of root.querySelectorAll('[data-h]')) node.style.height = Number(node.dataset.h) + '%';
  for (const node of root.querySelectorAll('[data-pos]')) node.style.bottom = Number(node.dataset.pos) + '%';
}

export async function renderAnalytics(main) {
  const periods = [[30, t('last30')], [90, t('last90')], [365, t('last365')], [0, t('allTime')]];
  main.innerHTML = '<div class="kpi-toolbar"><p class="hint">' + esc(t('analyticsIntro')) + '</p>'
    + '<label class="select period"><span class="visually-hidden">' + esc(t('period')) + '</span><select id="period">' + periods.map(([v, l]) => '<option value="' + v + '"' + (v === period ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>' + icon('down') + '</label></div>'
    + '<div id="analytics-body" aria-live="polite"><section class="gate loading"><span class="spinner"></span><p>' + esc(t('loadingAnalytics')) + '</p></section></div>';
  const body = main.querySelector('#analytics-body');
  enableTooltips(body);
  main.querySelector('#period').addEventListener('change', event => { period = Number(event.target.value); renderAnalytics(main); });
  try {
    const data = await getAnalytics(period);
    if (!body.isConnected) return;
    body.innerHTML = view(data);
    applyGeometry(body);
  } catch (error) {
    if (body.isConnected) body.innerHTML = '<section class="gate"><span class="gate-mark">' + icon('alert') + '</span><p>' + esc(error.message) + '</p></section>';
  }
}
