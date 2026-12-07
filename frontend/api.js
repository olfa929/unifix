import { apiBaseUrl } from './runtime-config.js';
import { getLanguage, translateError } from './i18n.js';

export const categories = ['Equipment', 'Electrical', 'Plumbing', 'IT & network', 'Furniture', 'Other'];
let workspace;
let refreshSequence = 0;

export function clearSession() {
  workspace = undefined;
  refreshSequence++;
}

async function request(path, payload, signal) {
  const options = {
    signal,
    credentials: 'include',
    cache: 'no-store',
    redirect: 'error',
    headers: { Accept: 'application/json', 'Accept-Language': getLanguage() },
  };
  if (payload !== undefined) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(payload);
  }
  let response;
  try {
    response = await fetch(apiBaseUrl + '/' + path, options);
  } catch (cause) {
    if (signal?.aborted) throw cause;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw Object.assign(new Error(translateError(offline ? 'offline' : 'unreachable')), { offline: true });
  }
  if (response.status === 204) return {};
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(translateError(typeof data?.error === 'string' ? data.error : 'failed'));
    error.status = response.status;
    if (response.status === 401 && workspace && !signal?.aborted && !path.startsWith('auth/')) {
      clearSession();
      window.dispatchEvent(new Event('unifix:session-expired'));
    }
    throw error;
  }
  return data;
}

export function getWorkspace() { return workspace; }

export async function refreshWorkspace(signal) {
  const sequence = ++refreshSequence;
  const latest = await request('workspace', undefined, signal);
  if (sequence === refreshSequence && !signal?.aborted) workspace = latest;
  return latest;
}

export function signIn(email, password) { return request('auth/login', { email, password }); }
export function activateAccount(token, name, password) { return request('auth/activate', { token, name, password, language: getLanguage() }); }
export function forgotPassword(email) { return request('auth/forgot', { email }); }
export function resetPassword(token, password) { return request('auth/reset', { token, password }); }
export function changePassword(currentPassword, newPassword) { return request('auth/password', { currentPassword, newPassword }); }
export function updateAccount(settings) { return request('account', settings); }
export async function signOut() {
  await request('auth/logout', {});
  clearSession();
}

const reportPath = id => 'reports/' + encodeURIComponent(id);
export async function getReport(id) { return (await request(reportPath(id))).report; }
export async function createReport(payload) { return (await request('reports', payload)).report; }
export async function updateReport(id, payload) { return (await request(reportPath(id) + '/actions', payload)).report; }
export async function addComment(id, note) { return (await request(reportPath(id) + '/comments', { note })).report; }
export function followReport(id, follow) { return request(reportPath(id) + '/follow', { follow }); }
export function openReportsInRoom(room, signal) { return request('rooms/' + encodeURIComponent(room) + '/open', undefined, signal); }
export function saveRooms(payload) { return request('rooms', payload); }
export function getAnalytics(days) { return request('analytics?days=' + encodeURIComponent(days)); }
export function provisionMember(email, role, specialties) { return request('members', { email, role, specialties }); }
export function memberAction(email, action) { return request('members', { email, action }); }

// Quality management
export function getKpis(days) { return request('kpis?days=' + encodeURIComponent(days)); }
export function saveKpiTarget(key, target) { return request('kpis/targets', { key, target }); }
export function getAssets() { return request('assets'); }
export function saveEquipment(payload) { return request('equipment', payload); }
export function savePlan(payload) { return request('maintenance-plans', payload); }
export function getPlan(id) { return request('maintenance-plans/' + encodeURIComponent(id)); }
export function recordMaintenance(id, payload) { return request('maintenance-plans/' + encodeURIComponent(id) + '/records', payload); }
export function listCorrectiveActions() { return request('corrective-actions'); }
export function createCorrectiveAction(payload) { return request('corrective-actions', payload); }
export function getCorrectiveAction(id) { return request('corrective-actions/' + encodeURIComponent(id)); }
export function changeCorrectiveAction(id, payload) { return request('corrective-actions/' + encodeURIComponent(id), payload); }
export function getAuditLog(before) { return request('audit' + (before ? '?before=' + encodeURIComponent(before) : '')); }
export function getManagementReview(from, to) { return request('management-review?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to)); }

// Registers download as files; the server names them and records the export in the audit log.
export async function downloadRegister(name, from, to) {
  let response;
  try {
    response = await fetch(apiBaseUrl + '/export/' + encodeURIComponent(name) + '?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to),
      { credentials: 'include', cache: 'no-store', headers: { 'Accept-Language': getLanguage() } });
  } catch {
    throw new Error(translateError('unreachable'));
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(translateError(data?.error || 'failed'));
  }
  const filename = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') || '')?.[1] || name + '.csv';
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return filename;
}
