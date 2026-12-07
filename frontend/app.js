import { clearSession, refreshWorkspace, provisionMember, memberAction, saveRooms, signOut, updateAccount, changePassword } from './api.js';
import { openCreate, openDetail, openDetailById } from './dialogs.js';
import { openingAuthLink, renderAuthPage } from './auth.js';
import { renderAnalytics } from './analytics.js';
import { homeHeaderAction, renderHome } from './home.js';
import { renderActions, renderAudit, renderEquipment, renderIsoMap, renderKpis, renderMaintenance, renderRegisters, renderReview, tabs } from './quality-ui.js';
import { applyLanguage, getLanguage, languages, onLanguageChange, setLanguage, t, tCategory, tPriority, tRole, tStatus } from './i18n.js';
import { esc, eventText, formatDate, icon, isClosed, overdueBadge, relativeTime, roomLine, statusBadge } from './ui.js';

const config = {
  Administrator: {
    path:'/admin', label:'adminLabel', icon:'sliders', title:'adminTitle', description:'adminDescription',
    action:'manageAccess', queue:'reportQueue', all:'allReports', side:'recentActivity',
    empty:'adminEmpty', emptyDetail:'adminEmptyDetail',
    stats:[['awaitingReview','Submitted','inbox','violet'],['activeRepairs','active','wrench','teal'],['overdueCount','overdue','alert','rose'],['resolvedCount','Resolved','check','green']]
  },
  Professor: {
    path:'/professor', label:'professorLabel', icon:'presentation', title:'professorTitle', description:'professorDescription',
    action:'reportRoomIssue', queue:'teachingReports', all:'allMyReports', side:'myTeachingRooms',
    empty:'professorEmpty', emptyDetail:'professorEmptyDetail',
    stats:[['roomsReported','rooms','door','violet'],['openIssues','open','inbox','teal'],['resolvedCount','Resolved','check','green']]
  },
  Student: {
    path:'/student', label:'studentLabel', icon:'book', title:'studentTitle', description:'studentDescription',
    action:'reportIssue', queue:'myReports', all:'allMyReports', side:'recentUpdates',
    empty:'studentEmpty', emptyDetail:'studentEmptyDetail',
    stats:[['reportsSubmitted','all','file','violet'],['openReports','open','clock','teal'],['resolvedCount','Resolved','check','green']]
  },
  Technician: {
    path:'/technician', label:'technicianLabel', icon:'wrench', title:'technicianTitle', description:'technicianDescription',
    action:'viewAssignments', queue:'myAssignments', all:'allAssignments', side:'workInProgress',
    empty:'technicianEmpty', emptyDetail:'technicianEmptyDetail',
    stats:[['readyToStart','Assigned','inbox','violet'],['inProgressCount','In progress','wrench','teal'],['overdueCount','overdue','alert','rose'],['resolvedCount','Resolved','check','green']]
  }
};
const el = id => document.getElementById(id);
const byNewest = (a,b) => (new Date(b.updatedAt||b.createdAt) - new Date(a.updatedAt||a.createdAt)) || String(a.id).localeCompare(String(b.id));
const priorityOrder = {High:0, Medium:1, Low:2};
const statuses = ['Submitted','Assigned','In progress','Resolved','Rejected'];
const blankFilters = () => ({q:'', status:'', category:'', priority:'', building:'', technician:'', from:'', to:'', overdue:false, safety:false, sort:'newest'});
let state, sequence = 0, inView = '', filters = blankFilters(), pendingReport = new URLSearchParams(location.search).get('report');
const cfg = () => config[state.person.role];
const isAdmin = () => state.person.role === 'Administrator';
const canReport = () => ['Student','Professor'].includes(state.person.role);
const isTech = () => state.person.role === 'Technician';
const views = () => ['overview','reports', ...(isAdmin() ? ['analytics','assets','quality','access','review'] : []), ...(isTech() ? ['maintenance','actions'] : []), 'account'];
const hashParts = () => location.hash.slice(1).split('/');
const view = () => { let key = hashParts()[0]; if (key === 'rooms') key = 'assets'; return views().includes(key) ? key : 'overview'; };
const sub = (allowed, fallback) => { const key = location.hash === '#rooms' ? 'rooms' : hashParts()[1]; return allowed.includes(key) ? key : fallback; };
const url = key => cfg().path + (key === 'overview' ? '' : '#' + key);
const person = id => state.people?.find(p => p.id === id) || (state.person.id === id ? state.person : null);

function getMetrics(key) {
  const rows = state.reports;
  if (key === 'all') return rows.length;
  if (key === 'rooms') return new Set(rows.map(r => String(r.room))).size;
  if (key === 'open') return rows.filter(r => !isClosed(r.status)).length;
  if (key === 'active') return rows.filter(r => ['Assigned','In progress'].includes(r.status)).length;
  if (key === 'overdue') return rows.filter(r => r.overdue).length;
  return rows.filter(r => r.status === key).length;
}

function languagePicker() {
  const picker = el('language');
  picker.innerHTML = languages.map(([code, label]) => '<option value="' + code + '"' + (code === getLanguage() ? ' selected' : '') + '>' + esc(label) + '</option>').join('');
  picker.setAttribute('aria-label', t('language'));
}

function nav() {
  const options = [['overview','overview','dashboard'],['reports',cfg().queue,'inbox']];
  if (isAdmin()) options.push(['analytics','indicators','chart'],['assets','assets','building'],['quality','quality','check'],['access','manageAccess','team']);
  if (isTech()) options.push(['maintenance','maintenance','calendar'],['actions','correctiveActions','flag']);
  el('brand').href = cfg().path;
  el('navigation').innerHTML = options.map(([key,label,glyph]) => '<a href="' + url(key) + '" ' + (view() === key ? 'aria-current="page"' : '') + '>' + icon(glyph) + esc(t(label)) + '</a>').join('');
  const p = state.person;
  const name = p.name || p.email || p.role;
  const initials = name.trim().split(/\s+/).filter(Boolean).map(x => x[0]).slice(0,2).join('').toUpperCase();
  el('account').innerHTML = '<a class="account-link" href="' + url('account') + '" title="' + esc(t('myAccount')) + '"' + (view() === 'account' ? ' aria-current="page"' : '') + '><span class="avatar">' + esc(initials) + '</span><span class="account-name"><b>' + esc(name) + '</b><small>' + esc(tRole(p.role)) + '</small></span></a><button type="button" class="signout" data-signout aria-label="' + esc(t('signOut')) + '" title="' + esc(t('signOut')) + '">' + icon('logout') + '</button>';
}

function art() {
  return '<div class="hero-art" aria-hidden="true"><div class="drafting-board"><i class="draft-line"></i><span class="ring outer"></span><span class="ring middle"></span><span class="ring inner-ring"></span><span class="plate"></span><img src="/symbol.png" alt=""></div></div>';
}
function hero() {
  const c = cfg();
  const action = canReport() ? 'create' : isAdmin() ? 'access' : 'assignments';
  return '<section class="hero"><div class="hero-content"><span class="hero-kicker"><i></i>' + esc(t(c.label)) + '</span><h1>' + esc(t(c.title)) + '</h1><p>' + esc(t(c.description)) + '</p><button class="hero-action" data-action="' + action + '">' + icon(canReport() ? 'plus' : isAdmin() ? 'access' : 'wrench') + esc(t(c.action)) + '</button></div>' + art() + '</section>';
}
function metrics() {
  return '<section class="metrics" aria-label="' + esc(t('workspaceStats')) + '">' + cfg().stats.map(([label,key,id,tone]) => '<article class="metric' + (key === 'overdue' ? ' metric-button' : '') + '"' + (key === 'overdue' ? ' data-action="show-overdue" role="button" tabindex="0"' : '') + '><span class="metric-icon ' + tone + '">' + icon(id) + '</span><div><p>' + esc(t(label)) + '</p><strong>' + getMetrics(key) + '</strong></div></article>').join('') + '</section>';
}
function empty(iconName, title, body, button = '') {
  return '<div class="empty"><span class="empty-graphic">' + icon(iconName) + '</span><h3>' + esc(title) + '</h3><p>' + esc(body) + '</p>' + button + '</div>';
}

function matches(r) {
  const f = filters;
  const q = f.q.trim().toLowerCase();
  if (f.status && r.status !== f.status) return false;
  if (f.category && r.category !== f.category) return false;
  if (f.priority && r.priority !== f.priority) return false;
  if (f.building && (r.building || '') !== f.building) return false;
  if (f.technician && r.technicianId !== f.technician) return false;
  if (f.overdue && !r.overdue) return false;
  if (f.safety && !r.safety) return false;
  if (f.from && new Date(r.createdAt) < new Date(f.from + 'T00:00:00')) return false;
  if (f.to && new Date(r.createdAt) > new Date(f.to + 'T23:59:59')) return false;
  if (!q) return true;
  const text = [r.title, r.id, r.description, r.room, roomLine(r), tCategory(r.category), r.category, tStatus(r.status), person(r.technicianId)?.name].join(' ').toLowerCase();
  return q.split(/\s+/).every(word => text.includes(word));
}
function sorter(a, b) {
  const f = filters.sort;
  if (f === 'oldest') return -byNewest(a, b);
  if (f === 'priority') return ((priorityOrder[a.priority] ?? 3) - (priorityOrder[b.priority] ?? 3)) || byNewest(a, b);
  if (f === 'due') {
    const due = r => r.dueAt ? new Date(r.dueAt).getTime() : Infinity;
    return (due(a) - due(b)) || byNewest(a, b);
  }
  if (state.person.role === 'Technician') {
    const rank = s => s === 'Assigned' ? 0 : s === 'In progress' ? 1 : 2;
    const diff = rank(a.status) - rank(b.status) || ((priorityOrder[a.priority] ?? 3) - (priorityOrder[b.priority] ?? 3));
    if (diff) return diff;
  }
  return byNewest(a, b);
}
const activeFilterCount = () => ['category','priority','building','technician','from','to'].filter(k => filters[k]).length + (filters.overdue ? 1 : 0) + (filters.safety ? 1 : 0);

function reportRow(r) {
  const staff = isAdmin() || state.person.role === 'Technician';
  const due = !isClosed(r.status) && r.dueAt && !r.overdue && staff ? '<small>' + esc(t('dueIn', { when: relativeTime(r.dueAt) })) + '</small>' : '';
  const followers = r.followerCount ? '<span class="followers" title="' + esc(t('alsoAffectedCount', { n: r.followerCount })) + '">' + icon('users') + r.followerCount + '</span>' : '';
  return '<button class="report-row' + (r.overdue ? ' is-overdue' : '') + '" data-report="' + esc(r.id) + '"><span class="report-symbol' + (r.safety ? ' safety' : '') + '">' + icon(r.safety ? 'alert' : 'file') + '</span><span class="report-details"><b>' + (r.safety ? '<span class="safety-tag">' + esc(t('safetyShort')) + '</span> ' : '') + esc(r.title) + '</b><small>' + esc(roomLine(r)) + ' <span>·</span> ' + esc(tCategory(r.category)) + ' <span>·</span> ' + esc(r.id) + '</small></span><span class="row-status">' + statusBadge(r.status) + overdueBadge(r) + (staff && r.priority && !isClosed(r.status) ? '<small>' + esc(t('priorityLabel', { p: tPriority(r.priority) })) + '</small>' : '') + due + followers + '</span>' + icon('chevron') + '</button>';
}
function queueRows() {
  const rows = state.reports.filter(matches).sort(sorter);
  if (!rows.length) {
    if (filters.q || filters.status || activeFilterCount()) return empty('search', t('noMatches'), t('noMatchesDetail'), '<button class="text-btn" data-action="clear">' + esc(t('clearFilters')) + '</button>');
    return empty('inbox', t(cfg().empty), t(cfg().emptyDetail));
  }
  return '<p class="result-count" role="status">' + esc(t('resultCount', { n: rows.length, total: state.reports.length })) + '</p><div class="row-list">' + rows.map(reportRow).join('') + '</div>';
}
const opt = (value, label, current) => '<option value="' + esc(value) + '"' + (current === value ? ' selected' : '') + '>' + esc(label) + '</option>';
const select = (id, label, options, current) => '<label class="select"><span class="visually-hidden">' + esc(label) + '</span><select id="' + id + '" data-filter="' + id.replace('f-','') + '">' + options.map(([v,l]) => opt(v,l,current)).join('') + '</select>' + icon('down') + '</label>';

function queue() {
  const buildings = [...new Set([...(state.rooms || []).map(r => r.building), ...state.reports.map(r => r.building)].filter(Boolean))].sort();
  const technicians = (state.people || []).filter(p => p.role === 'Technician');
  const advanced = [
    select('f-category', t('category'), [['', t('allCategories')], ...state.categories.map(c => [c, tCategory(c)])], filters.category),
    state.person.role !== 'Student' && state.person.role !== 'Professor' ? select('f-priority', t('priority'), [['', t('allPriorities')], ...['High','Medium','Low'].map(p => [p, tPriority(p)])], filters.priority) : '',
    buildings.length ? select('f-building', t('building'), [['', t('allBuildings')], ...buildings.map(b => [b, b])], filters.building) : '',
    isAdmin() && technicians.length ? select('f-technician', t('technician'), [['', t('allTechnicians')], ...technicians.map(p => [p.id, p.name])], filters.technician) : '',
    '<label class="date-filter">' + esc(t('from')) + '<input type="date" data-filter="from" value="' + esc(filters.from) + '"></label>',
    '<label class="date-filter">' + esc(t('to')) + '<input type="date" data-filter="to" value="' + esc(filters.to) + '"></label>',
    state.person.role !== 'Student' && state.person.role !== 'Professor' ? '<label class="check-filter"><input type="checkbox" data-filter="overdue"' + (filters.overdue ? ' checked' : '') + '>' + esc(t('overdueOnly')) + '</label>' : '',
    '<label class="check-filter"><input type="checkbox" data-filter="safety"' + (filters.safety ? ' checked' : '') + '>' + esc(t('safetyOnly')) + '</label>',
  ].join('');
  const count = activeFilterCount();
  return '<section class="panel queue" aria-label="' + esc(t(cfg().queue)) + '"><div class="panel-title"><span class="section-glyph">' + icon('inbox') + '</span><h2>' + esc(t(cfg().queue)) + '</h2><span class="count">' + state.reports.length + '</span></div>'
    + '<div class="filters"><label class="search">' + icon('search') + '<input type="search" id="search" data-filter="q" placeholder="' + esc(t('searchPlaceholder')) + '" aria-label="' + esc(t('searchLabel')) + '" maxlength="150" value="' + esc(filters.q) + '"></label>'
    + select('f-status', t('status'), [['', t('allStatuses')], ...statuses.map(s => [s, tStatus(s)])], filters.status)
    + select('f-sort', t('sortBy'), [['newest', t('sortNewest')], ['oldest', t('sortOldest')], ['priority', t('sortPriority')], ['due', t('sortDue')]], filters.sort)
    + '</div><details class="more-filters"' + (count ? ' open' : '') + '><summary>' + icon('filter') + esc(t('moreFilters')) + (count ? ' <span class="count">' + count + '</span>' : '') + '</summary><div class="filter-grid">' + advanced + '</div></details>'
    + '<div id="results" aria-live="polite">' + queueRows() + '</div></section>';
}

function sidePanel() {
  const role = state.person.role;
  let id, content;
  if (role === 'Professor') {
    id = 'door';
    const byRoom = new Map();
    for (const r of state.reports) { const key = String(r.room); byRoom.set(key, [...(byRoom.get(key) || []), r]); }
    const sorted = [...byRoom.entries()].sort((a,b) => Number(a[0]) - Number(b[0]));
    content = sorted.length ? '<ul class="side-list">' + sorted.map(([room, rows]) => '<li><button data-room="' + esc(room) + '"><span class="side-icon">' + icon('door') + '</span><span><b>' + esc(roomLine(rows[0])) + '</b><small>' + esc(t('openOfTotal', { open: rows.filter(r => !isClosed(r.status)).length, total: rows.length })) + '</small></span></button></li>').join('') + '</ul>' : empty('door', t('noRooms'), t('noRoomsDetail'));
  } else if (role === 'Technician') {
    id = 'wrench';
    const jobs = state.reports.filter(r => r.status === 'In progress').sort(byNewest);
    content = jobs.length ? '<ul class="side-list">' + jobs.map(r => '<li><button data-report="' + esc(r.id) + '"><span class="side-icon">' + icon('wrench') + '</span><span><b>' + esc(r.title) + '</b><small>' + esc(roomLine(r)) + ' · ' + esc(t('priorityLabel', { p: tPriority(r.priority || 'Medium') })) + '</small></span></button></li>').join('') + '</ul>' : empty('wrench', t('noInProgress'), t('noInProgressDetail'));
  } else {
    id = 'activity';
    const activity = state.reports.flatMap(r => (r.history || []).map(h => ({r,h}))).sort((a,b) => new Date(b.h.at) - new Date(a.h.at)).slice(0,5);
    content = activity.length ? '<ul class="timeline">' + activity.map(({r,h}) => '<li><button data-report="' + esc(r.id) + '"><b>' + esc(r.title) + '</b><span>' + esc(eventText(h)) + '</span><time>' + esc(formatDate(h.at)) + '</time></button></li>').join('') + '</ul>' : empty('activity', t('noActivity'), t('noActivityDetail'));
  }
  return '<aside class="panel side-panel"><div class="panel-title"><span class="section-glyph">' + icon(id) + '</span><h2>' + esc(t(cfg().side)) + '</h2></div>' + content + '</aside>';
}

function pageIntro(glyph, label, title, text = '') {
  return '<div class="page-intro"><div class="page-label">' + icon(glyph) + esc(label) + '</div><h1>' + esc(title) + '</h1>' + (text ? '<p>' + esc(text) + '</p>' : '') + '</div>';
}

// ----- Manage access -----
function access() {
  const members = Array.isArray(state.members) ? state.members : [];
  const specialtyBoxes = state.categories.map(c => '<label class="chip-check"><input type="checkbox" name="specialty" value="' + esc(c) + '">' + esc(tCategory(c)) + '</label>').join('');
  const statusLabel = m => m.status === 'pending' ? t('awaitingActivation') : m.status === 'deactivated' ? t('deactivated') : '';
  const memberActions = m => {
    if (m.role === 'Administrator') return '';
    const buttons = ['<button type="button" class="text-btn" data-member-edit="' + esc(m.email) + '">' + esc(t('edit')) + '</button>'];
    if (m.status === 'active') buttons.push('<button type="button" class="text-btn" data-member-action="reset-link" data-email="' + esc(m.email) + '">' + esc(t('resetLink')) + '</button>', '<button type="button" class="text-btn danger" data-member-action="deactivate" data-email="' + esc(m.email) + '">' + esc(t('deactivate')) + '</button>');
    if (m.status === 'deactivated') buttons.push('<button type="button" class="text-btn" data-member-action="reactivate" data-email="' + esc(m.email) + '">' + esc(t('reactivate')) + '</button>');
    return '<span class="member-actions">' + buttons.join('') + '</span>';
  };
  const roleFilter = ['', 'Student', 'Professor', 'Technician', 'Administrator'];
  return pageIntro('key', t('administration'), t('manageAccess'), t('manageAccessIntro'))
    + '<div class="access-layout"><section class="panel access-form"><div class="panel-title"><span class="section-glyph">' + icon('access') + '</span><h2>' + esc(t('memberAccess')) + '</h2></div>'
    + '<form id="member-form"><label>' + esc(t('email')) + '<input type="email" id="member-email" required autocomplete="off" maxlength="254" placeholder="name@example.com"></label>'
    + '<label>' + esc(t('role')) + '<span class="select"><select id="member-role" required><option value="">' + esc(t('chooseRole')) + '</option>' + ['Student','Professor','Technician'].map(r => '<option value="' + r + '">' + esc(tRole(r)) + '</option>').join('') + '</select>' + icon('down') + '</span></label>'
    + '<fieldset id="specialties" hidden><legend>' + esc(t('specialties')) + '</legend><p class="hint">' + esc(t('specialtiesHint')) + '</p><div class="chips">' + specialtyBoxes + '</div></fieldset>'
    + '<button type="submit" class="primary" id="grant">' + icon('access') + esc(t('saveAccess')) + '</button><p id="member-result" role="status"></p></form>'
    + '<div class="invite-copy" id="member-invite" hidden><label for="invite-url" id="invite-label">' + esc(t('activationLink')) + '</label><input type="text" id="invite-url" readonly spellcheck="false" autocomplete="off"><p id="invite-help"></p><button class="text-btn" type="button" id="copy-link">' + esc(t('copyLink')) + '</button><p id="copy-status" role="status"></p></div></section>'
    + '<section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('team') + '</span><h2>' + esc(t('members')) + '</h2><span class="count">' + members.length + '</span></div>'
    + '<div class="filters"><label class="search">' + icon('search') + '<input type="search" id="member-search" placeholder="' + esc(t('searchMembers')) + '" aria-label="' + esc(t('searchMembers')) + '"></label>' + select('member-role-filter', t('role'), roleFilter.map(r => [r, r ? tRole(r) : t('allRoles')]), '') + '</div>'
    + (members.length ? '<ul class="members" id="member-list">' + members.map(m => '<li data-member="' + esc((m.email + ' ' + (m.name || '')).toLowerCase()) + '" data-role="' + esc(m.role) + '"' + (m.status === 'deactivated' ? ' class="is-deactivated"' : '') + '><span class="member-mark">' + icon('team') + '</span><span class="member-name"><b>' + esc(m.name || m.email) + '</b><small>' + esc(m.name ? m.email : '') + (statusLabel(m) ? (m.name ? ' · ' : '') + esc(statusLabel(m)) : '') + '</small>' + (m.specialties?.length ? '<small class="specialties">' + icon('wrench') + esc(m.specialties.map(tCategory).join(', ')) + '</small>' : '') + '</span><span class="member-side"><span class="role-label">' + esc(tRole(m.role)) + '</span>' + memberActions(m) + '</span></li>').join('') + '</ul>' : empty('team', t('noMembers'), t('noMembersDetail')))
    + '</section></div>';
}

function showLink(kind, link, emailed, email) {
  el('member-invite').hidden = false;
  el('invite-url').value = link;
  el('invite-label').textContent = t(kind === 'reset' ? 'resetLinkLabel' : 'activationLink');
  el('invite-help').textContent = emailed ? t('linkEmailed', { email }) : t(kind === 'reset' ? 'resetLinkHelp' : 'activationHelp');
}

async function saveAccess(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const email = el('member-email').value.trim();
  const role = el('member-role').value;
  const specialties = role === 'Technician' ? [...form.querySelectorAll('[name=specialty]:checked')].map(i => i.value) : [];
  const grant = el('grant');
  const result = el('member-result');
  el('member-invite').hidden = true;
  result.textContent = '';
  result.classList.remove('error-text');
  grant.disabled = true;
  try {
    const data = await provisionMember(email, role, specialties);
    if (!state || !isAdmin() || !form.isConnected) return;
    await load();
    if (!state || !isAdmin() || view() !== 'access') return;
    const message = data.inviteUrl ? (data.emailed ? t('invitationEmailed', { email }) : t('invitationReady', { email })) : t('accessUpdated', { role: tRole(role), email });
    el('member-result').textContent = message;
    if (data.inviteUrl) showLink('invite', data.inviteUrl, data.emailed, email);
    announce(message);
  } catch (error) {
    if (form.isConnected) {
      result.classList.add('error-text');
      result.textContent = error.message;
    }
  } finally {
    if (grant.isConnected) grant.disabled = false;
  }
}

async function runMemberAction(button) {
  const { email, memberAction: action } = button.dataset;
  if (action === 'deactivate' && !confirm(t('confirmDeactivate', { email }))) return;
  button.disabled = true;
  try {
    const data = await memberAction(email, action);
    await load();
    if (view() !== 'access') return;
    if (data.resetUrl) showLink('reset', data.resetUrl, data.emailed, email);
    const message = t(action === 'reset-link' ? 'resetLinkReady' : action === 'deactivate' ? 'memberDeactivated' : 'memberReactivated', { email });
    el('member-result').textContent = message;
    announce(message);
  } catch (error) {
    button.disabled = false;
    alert(error.message);
  }
}

function editMember(email) {
  const member = state.members.find(m => m.email === email);
  if (!member) return;
  el('member-email').value = member.email;
  el('member-role').value = member.role;
  for (const box of document.querySelectorAll('[name=specialty]')) box.checked = (member.specialties || []).includes(box.value);
  el('specialties').hidden = member.role !== 'Technician';
  el('member-email').focus();
}

async function copyInvitation() {
  const field = el('invite-url');
  const status = el('copy-status');
  try {
    await navigator.clipboard.writeText(field.value);
    status.textContent = t('linkCopied');
  } catch {
    field.focus();
    field.select();
    status.textContent = t('linkSelected');
  }
}

// ----- Rooms -----
function rooms() {
  const list = state.rooms || [];
  const groups = new Map();
  for (const room of list) { const key = room.building || t('noBuilding'); groups.set(key, [...(groups.get(key) || []), room]); }
  const counts = new Map();
  for (const r of state.reports) if (!isClosed(r.status)) counts.set(r.room, (counts.get(r.room) || 0) + 1);
  const rows = [...groups.entries()].map(([building, items]) => '<section class="room-group" data-group><h3>' + icon('building') + esc(building) + ' <span class="count">' + items.length + '</span></h3><ul class="room-list">' + items.map(room => '<li data-room-row="' + esc((room.number + ' ' + room.building + ' ' + room.label + ' ' + room.floor).toLowerCase()) + '"' + (room.active ? '' : ' class="is-deactivated"') + '><span class="room-number">' + esc(room.number) + '</span><span class="member-name"><b>' + esc(room.label || t('salle', { n: room.number })) + '</b><small>' + esc([room.floor ? t('floorN', { n: room.floor }) : '', room.active ? '' : t('unavailable'), counts.get(room.number) ? t('openCount', { n: counts.get(room.number) }) : ''].filter(Boolean).join(' · ')) + '</small></span><span class="member-actions"><button type="button" class="text-btn" data-room-edit="' + esc(room.number) + '">' + esc(t('edit')) + '</button><button type="button" class="text-btn' + (room.active ? ' danger' : '') + '" data-room-toggle="' + esc(room.number) + '">' + esc(t(room.active ? 'disable' : 'enable')) + '</button></span></li>').join('') + '</ul></section>').join('');
  return pageIntro('building', t('administration'), t('roomCatalogue'), t('roomCatalogueIntro'))
    + '<div class="access-layout"><section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('plus') + '</span><h2>' + esc(t('addRooms')) + '</h2></div>'
    + '<form id="room-form" class="stack-form"><label>' + esc(t('salleNumbers')) + '<input id="room-numbers" required maxlength="2000" placeholder="101-120, 205, 007" autocomplete="off"><small>' + esc(t('salleNumbersHint')) + '</small></label>'
    + '<label>' + esc(t('building')) + '<input id="room-building" maxlength="80" placeholder="' + esc(t('buildingPlaceholder')) + '" list="building-list"></label><datalist id="building-list">' + [...new Set(list.map(r => r.building).filter(Boolean))].map(b => '<option value="' + esc(b) + '">').join('') + '</datalist>'
    + '<div class="pair"><label>' + esc(t('floor')) + '<input id="room-floor" maxlength="40" placeholder="0, 1, 2…"></label><label>' + esc(t('roomLabel')) + '<input id="room-label" maxlength="120" placeholder="' + esc(t('roomLabelPlaceholder')) + '"></label></div>'
    + '<label class="check-filter"><input type="checkbox" id="room-active" checked>' + esc(t('availableForReports')) + '</label>'
    + '<button type="submit" class="primary" id="room-save">' + icon('check') + esc(t('saveRooms')) + '</button><p id="room-result" role="status"></p></form></section>'
    + '<section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('door') + '</span><h2>' + esc(t('salles')) + '</h2><span class="count">' + list.length + '</span></div>'
    + '<div class="filters"><label class="search">' + icon('search') + '<input type="search" id="room-search" placeholder="' + esc(t('searchRooms')) + '" aria-label="' + esc(t('searchRooms')) + '"></label></div>'
    + (list.length ? '<div class="room-groups">' + rows + '</div>' : empty('door', t('noCatalogue'), t('noCatalogueDetail'))) + '</section></div>';
}

async function submitRooms(event) {
  event.preventDefault();
  const button = el('room-save');
  const result = el('room-result');
  result.classList.remove('error-text');
  button.disabled = true;
  try {
    const data = await saveRooms({ numbers: el('room-numbers').value, building: el('room-building').value, floor: el('room-floor').value, label: el('room-label').value, active: el('room-active').checked });
    await load();
    if (view() !== 'assets') return;
    el('room-result').textContent = t('roomsSaved', { n: data.saved });
    announce(t('roomsSaved', { n: data.saved }));
  } catch (error) {
    result.classList.add('error-text');
    result.textContent = error.message;
    button.disabled = false;
  }
}
function editRoom(number) {
  const room = state.rooms.find(r => r.number === number);
  if (!room) return;
  el('room-numbers').value = room.number;
  el('room-building').value = room.building;
  el('room-floor').value = room.floor;
  el('room-label').value = room.label;
  el('room-active').checked = room.active;
  el('room-numbers').focus();
}
async function toggleRoom(button) {
  const room = state.rooms.find(r => r.number === button.dataset.roomToggle);
  if (!room) return;
  button.disabled = true;
  try {
    await saveRooms({ numbers: room.number, building: room.building, floor: room.floor, label: room.label, active: !room.active });
    await load();
  } catch (error) {
    button.disabled = false;
    alert(error.message);
  }
}

// ----- My account -----
function account() {
  const p = state.person;
  const emailOn = state.features?.email;
  return pageIntro('user', t('myAccount'), p.name || p.email, p.email + ' · ' + tRole(p.role))
    + '<div class="access-layout"><section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('sliders') + '</span><h2>' + esc(t('preferences')) + '</h2></div>'
    + '<form id="account-form" class="stack-form"><label>' + esc(t('name')) + '<input id="account-name" required maxlength="100" autocomplete="name" value="' + esc(p.name) + '"></label>'
    + '<label>' + esc(t('language')) + '<span class="select"><select id="account-language">' + languages.map(([code,label]) => opt(code, label, p.language || getLanguage())).join('') + '</select>' + icon('down') + '</span><small>' + esc(t('languageHint')) + '</small></label>'
    + '<label class="check-filter"><input type="checkbox" id="account-mail"' + (p.emailNotifications ? ' checked' : '') + (emailOn ? '' : ' disabled') + '>' + esc(t('emailNotifications')) + '</label><small class="hint">' + esc(t(emailOn ? 'emailNotificationsHint' : 'emailUnavailable')) + '</small>'
    + '<button type="submit" class="primary" id="account-save">' + icon('check') + esc(t('save')) + '</button><p id="account-result" role="status"></p></form></section>'
    + '<section class="panel"><div class="panel-title"><span class="section-glyph">' + icon('key') + '</span><h2>' + esc(t('changePassword')) + '</h2></div>'
    + '<form id="password-form" class="stack-form"><label>' + esc(t('currentPassword')) + '<input type="password" id="pw-current" required autocomplete="current-password" maxlength="128"></label>'
    + '<label>' + esc(t('newPassword')) + '<input type="password" id="pw-new" required minlength="12" maxlength="128" autocomplete="new-password"><small>' + esc(t('passwordRule')) + '</small></label>'
    + '<label>' + esc(t('confirmPassword')) + '<input type="password" id="pw-confirm" required minlength="12" maxlength="128" autocomplete="new-password"></label>'
    + '<button type="submit" class="primary" id="pw-save">' + icon('key') + esc(t('updatePassword')) + '</button><p class="hint">' + esc(t('passwordSignsOut')) + '</p><p id="pw-result" role="status"></p></form></section></div>';
}

async function saveAccount(event) {
  event.preventDefault();
  const result = el('account-result');
  result.classList.remove('error-text');
  const language = el('account-language').value;
  const settings = { name: el('account-name').value, language };
  if (state.features?.email) settings.emailNotifications = el('account-mail').checked;
  try {
    await updateAccount(settings);
    setLanguage(language);
    await load();
    if (view() === 'account') el('account-result').textContent = t('saved');
  } catch (error) {
    result.classList.add('error-text');
    result.textContent = error.message;
  }
}

async function savePassword(event) {
  event.preventDefault();
  const result = el('pw-result');
  result.classList.remove('error-text');
  if (el('pw-new').value !== el('pw-confirm').value) {
    result.classList.add('error-text');
    result.textContent = t('passwordsDiffer');
    return;
  }
  el('pw-save').disabled = true;
  try {
    await changePassword(el('pw-current').value, el('pw-new').value);
    event.target.reset();
    result.textContent = t('passwordChanged');
  } catch (error) {
    result.classList.add('error-text');
    result.textContent = error.message;
  } finally {
    el('pw-save').disabled = false;
  }
}

// ----- Rendering -----
function bindFilters() {
  for (const control of document.querySelectorAll('[data-filter]')) {
    const key = control.dataset.filter;
    const update = () => {
      filters[key] = control.type === 'checkbox' ? control.checked : control.value;
      el('results').innerHTML = queueRows();
      const summary = document.querySelector('.more-filters summary');
      const count = activeFilterCount();
      if (summary) summary.innerHTML = icon('filter') + esc(t('moreFilters')) + (count ? ' <span class="count">' + count + '</span>' : '');
    };
    control.addEventListener(control.type === 'search' ? 'input' : 'change', update);
  }
}

function listFilter(inputId, selector, extra) {
  el(inputId)?.addEventListener('input', apply);
  if (extra) el(extra)?.addEventListener('change', apply);
  function apply() {
    const q = el(inputId).value.trim().toLowerCase();
    const role = extra ? el(extra).value : '';
    for (const item of document.querySelectorAll(selector)) {
      const key = item.dataset.member ?? item.dataset.roomRow;
      item.hidden = !(key.includes(q) && (!role || item.dataset.role === role));
    }
    for (const group of document.querySelectorAll('[data-group]')) group.hidden = ![...group.querySelectorAll('li')].some(li => !li.hidden);
  }
}

function render() {
  document.body.dataset.role = state.person.role.toLowerCase();
  const current = view();
  if (current !== inView) { filters = blankFilters(); inView = current; }
  const titles = { access: t('manageAccess'), reports: t(cfg().queue), analytics: t('indicators'), assets: t('assets'), quality: t('quality'), maintenance: t('maintenance'), actions: t('correctiveActions'), review: t('reviewTitle'), account: t('myAccount'), overview: t(cfg().title) };
  document.title = titles[current] + ' · UniFix';
  languagePicker();
  nav();
  const main = el('main');
  document.body.classList.toggle('printing-review', current === 'review');
  if (current === 'access') main.innerHTML = access();
  else if (current === 'assets') {
    const tab = sub(['rooms','equipment','maintenance'], 'rooms');
    const intro = pageIntro('building', t('administration'), t('assets'), t('assetsIntro')) + tabs('assets', tab, [['rooms', t('salles'), 'door'], ['equipment', t('equipmentRegister'), 'wrench'], ['maintenance', t('maintenancePlans'), 'calendar']]);
    if (tab === 'rooms') main.innerHTML = intro + rooms().replace(/^<div class="page-intro">[\s\S]*?<\/div><div class="access-layout">/, '<div class="access-layout">');
    else { main.innerHTML = intro + '<div id="tab-body"></div>'; (tab === 'equipment' ? renderEquipment : renderMaintenance)(el('tab-body')); return; }
  }
  else if (current === 'quality') {
    const tab = sub(['actions','audit','registers','iso'], 'actions');
    main.innerHTML = pageIntro('check', t('administration'), t('quality'), t('qualityIntro')) + tabs('quality', tab, [['actions', t('correctiveActions'), 'flag'], ['registers', t('reviewAndRegisters'), 'file'], ['audit', t('auditLog'), 'key'], ['iso', t('isoMap'), 'check']]) + '<div id="tab-body"></div>';
    ({ actions: renderActions, audit: renderAudit, registers: renderRegisters, iso: renderIsoMap })[tab](el('tab-body'));
    return;
  }
  else if (current === 'review') { const [, from, to] = hashParts(); renderReview(main, from, to); return; }
  else if (current === 'maintenance' || current === 'actions') {
    main.innerHTML = pageIntro(current === 'maintenance' ? 'calendar' : 'flag', t(cfg().label), t(current === 'maintenance' ? 'maintenance' : 'correctiveActions'), t(current === 'maintenance' ? 'maintenanceIntroTech' : 'actionsIntroTech')) + '<div id="tab-body"></div>';
    (current === 'maintenance' ? renderMaintenance : renderActions)(el('tab-body'));
    return;
  }
  else if (current === 'account') main.innerHTML = account();
  else if (current === 'analytics') {
    const tab = sub(['kpis','charts'], 'kpis');
    main.innerHTML = pageIntro('chart', t('administration'), t('indicators'), t('indicatorsIntro')) + tabs('analytics', tab, [['kpis', t('keyIndicators'), 'check'], ['charts', t('charts'), 'chart']]) + '<div id="tab-body"></div>';
    (tab === 'kpis' ? renderKpis : renderAnalytics)(el('tab-body'));
    return;
  }
  else main.innerHTML = (current === 'overview' ? hero() + metrics() : '<div class="page-intro horizontal"><div><div class="page-label">' + icon(cfg().icon) + esc(t(cfg().label)) + '</div><h1>' + esc(t(cfg().all)) + '</h1></div>' + (canReport() ? '<button data-action="create" class="primary">' + icon('plus') + esc(t('reportIssue')) + '</button>' : '') + '</div>') + '<div class="content-grid ' + (current === 'reports' ? 'single' : '') + '">' + queue() + (current === 'overview' ? sidePanel() : '') + '</div>';
  bindFilters();
  el('member-form')?.addEventListener('submit', saveAccess);
  el('member-role')?.addEventListener('change', e => { el('specialties').hidden = e.target.value !== 'Technician'; });
  el('copy-link')?.addEventListener('click', copyInvitation);
  el('room-form')?.addEventListener('submit', submitRooms);
  el('account-form')?.addEventListener('submit', saveAccount);
  el('password-form')?.addEventListener('submit', savePassword);
  listFilter('member-search', '#member-list li', 'member-role-filter');
  listFilter('room-search', '.room-list li');
}
function announce(message) { el('announcement').textContent = message; }

function resetWorkspace() {
  state = undefined;
  sequence++;
  clearSession();
  filters = blankFilters();
  inView = '';
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  delete document.body.dataset.role;
  el('navigation').replaceChildren();
  el('account').replaceChildren();
  el('brand').href = '/';
}

// Public home page. A signed-in visitor sees a shortcut to their workspace instead of "Sign in".
let homePath = '';
function showHome(path = '') {
  homePath = path;
  document.body.dataset.role = 'home';
  el('main').scrollTop = 0;
  renderHome(el('main'), path);
  el('account').innerHTML = homeHeaderAction(path);
}

function showSignIn(message) {
  resetWorkspace();
  languagePicker();
  renderAuthPage(el('main'), load, message);
}

async function logOut(button) {
  button.disabled = true;
  try {
    await signOut();
    showSignIn(t('signedOut'));
  } catch (error) {
    button.disabled = false;
    let feedback = el('signout-error');
    if (!feedback) {
      feedback = document.createElement('p');
      feedback.id = 'signout-error';
      feedback.className = 'error-text';
      feedback.setAttribute('role','alert');
      el('main').prepend(feedback);
    }
    feedback.textContent = error.message;
  }
}

function gate(error) {
  if (error.status === 401) return showSignIn();
  resetWorkspace();
  languagePicker();
  const denied = error.status === 403;
  el('main').innerHTML = '<section class="gate"><span class="gate-mark">' + icon(denied ? 'key' : error.offline ? 'offline' : 'alert') + '</span><h1>' + esc(t(denied ? 'accessRequired' : 'loadFailed')) + '</h1><p>' + esc(denied ? t('accessRequiredDetail') : error.message || t('loadFailedDetail')) + '</p><button class="primary" data-action="retry">' + icon('reset') + esc(t('tryAgain')) + '</button>' + (denied ? '<button class="text-btn" data-signout>' + esc(t('signOut')) + '</button>' : '') + '</section>';
}

async function load(signInProbe) {
  const run = ++sequence;
  try {
    const next = await refreshWorkspace(signInProbe);
    if (run !== sequence || signInProbe?.aborted) return;
    if (!next?.person || !config[next.person.role]) throw Object.assign(new Error(t('accessRequired')), { status: 403 });
    const first = !state;
    state = { ...next, reports: next.reports || [], categories: next.categories || [] };
    if (first && next.person.language && next.person.language !== getLanguage()) setLanguage(next.person.language, { silent: true });
    if (location.pathname !== cfg().path) history.replaceState(null, '', cfg().path + location.hash);
    render();
    if (pendingReport) {
      const id = pendingReport;
      pendingReport = null;
      openDetailById(state.person.id, id, changed);
    }
  } catch (error) {
    if (run === sequence && !signInProbe) { state = undefined; gate(error); }
  }
}
function changed() { announce(t('workspaceUpdated')); return load(); }

el('main').addEventListener('click', e => {
  const target = e.target.closest('button, [data-action]');
  if (!target) return;
  const action = target.dataset.action;
  if (action === 'retry') { target.disabled = true; load(); return; }
  if (!state) return;
  if (action === 'create' && canReport()) openCreate(state.person.id, changed);
  if (action === 'access' && isAdmin()) location.hash = 'access';
  if (action === 'assignments') location.hash = 'reports';
  if (action === 'show-overdue') { location.hash = 'reports'; filters.overdue = true; inView = 'reports'; render(); }
  if (action === 'clear') { filters = blankFilters(); render(); el('search')?.focus(); }
  if (target.hasAttribute('data-report')) {
    const report = state.reports.find(r => String(r.id) === target.dataset.report);
    if (report) openDetail(state.person.id, report, changed);
  }
  if (target.hasAttribute('data-room')) { filters = { ...blankFilters(), q: target.dataset.room }; render(); el('search')?.focus(); }
  if (target.dataset.memberEdit) editMember(target.dataset.memberEdit);
  if (target.dataset.memberAction) runMemberAction(target);
  if (target.dataset.roomEdit) editRoom(target.dataset.roomEdit);
  if (target.dataset.roomToggle) toggleRoom(target);
});
el('main').addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button][data-action]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('click', event => {
  const button = event.target.closest('button[data-signout]');
  if (button) logOut(button);
});
el('language').addEventListener('change', async event => {
  const language = event.target.value;
  setLanguage(language);
  if (state) {
    try { await updateAccount({ language }); state.person.language = language; } catch { /* the interface still switches */ }
  }
});
onLanguageChange(() => {
  if (state) render();
  else if (document.querySelector('.home')) showHome(homePath);
  else if (document.querySelector('.auth-layout')) renderAuthPage(el('main'), load);
  languagePicker();
});
window.addEventListener('unifix:session-expired', () => showSignIn(t('sessionExpired')));
window.addEventListener('hashchange', () => { if (state) { render(); quietRefresh(); } });

// Keep queues current without disturbing someone who is typing or has a dialog open.
function quietRefresh() {
  if (!state || document.hidden || !navigator.onLine || !['overview', 'reports'].includes(view())) return;
  if (document.querySelector('dialog[open]')) return;
  if (document.activeElement?.matches?.('input, textarea, select')) return;
  load();
}
document.addEventListener('visibilitychange', quietRefresh);
setInterval(quietRefresh, 60000);
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });

// Connection status: forms keep drafts while offline; the banner explains why actions wait.
function connectivity() {
  el('offline-banner').hidden = navigator.onLine;
  el('offline-banner').innerHTML = icon('offline') + '<span>' + esc(t('offlineBanner')) + '</span>';
}
window.addEventListener('online', () => { connectivity(); if (state) load(); });
window.addEventListener('offline', connectivity);
onLanguageChange(connectivity);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

applyLanguage();
languagePicker();
connectivity();
if (pendingReport) history.replaceState(null, '', location.pathname + location.hash);
if (openingAuthLink()) {
  renderAuthPage(el('main'), load);
} else if (location.pathname === '/') {
  resetWorkspace();
  showHome();
  refreshWorkspace().then(next => {
    const path = config[next?.person?.role]?.path;
    if (path && document.querySelector('.home')) showHome(path);
  }).catch(() => { /* not signed in: keep the public home page */ });
} else if (location.pathname === '/login') {
  showSignIn();
  const probe = new AbortController();
  const form = el('auth-form');
  // An existing session may restore the dashboard until the visitor starts signing in.
  const stopProbe = () => probe.abort();
  form?.addEventListener('input', stopProbe, {signal: probe.signal});
  form?.addEventListener('submit', stopProbe, {signal: probe.signal});
  load(probe.signal).finally(stopProbe);
} else {
  load();
}

