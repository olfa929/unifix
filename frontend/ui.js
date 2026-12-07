import { getLanguage, t, tPriority, tStatus } from './i18n.js';

const paths = {
  dashboard:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  inbox:'<path d="m3 14 3.2-9h11.6l3.2 9v4.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 14h5l2 3h4l2-3h5"/>',
  check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.7 2.7 5.7-6"/>',
  file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4M9 12h6M9 16h4"/>',
  wrench:'<path d="M20 3a6 6 0 0 1-7.2 8.7L6 19.6a2 2 0 0 1-3-2.6l7.2-7.8a5.8 5.8 0 0 1 7.5-7l-3.4 3.9 2.6 2.4z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  logout:'<path d="M10 4H4v16h6M10 12h11m-4-4 4 4-4 4"/>',
  access:'<circle cx="10" cy="8" r="3.4"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M19 9v6m-3-3h6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  sliders:'<path d="M3 6h6m4 0h8M3 12h10m4 0h4M3 18h3m4 0h11"/><circle cx="11" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  activity:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  presentation:'<path d="M3 4h18v12H3zM12 16v4m-4 1 4-2 4 2"/>',
  door:'<path d="M4 21h16M6 21V3h12v18M14 12h1"/>',
  book:'<path d="M3 5c3-1 6 0 9 2 3-2 6-3 9-2v13c-3-1-6 0-9 2-3-2-6-3-9-2zM12 7v13"/>',
  search:'<circle cx="10.2" cy="10.2" r="6.5"/><path d="m15.3 15.3 5.4 5.4"/>',
  down:'<path d="m7 10 5 5 5-5"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  key:'<circle cx="8" cy="9" r="5"/><path d="m12 12 8 8h2v-3h-3v-3h-3"/>',
  alert:'<path d="m12 3 10 17H2zM12 9v4m0 3v.2"/>',
  reset:'<path d="M4 9a8 8 0 1 1 0 6M4 4v5h5"/>',
  team:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a6 6 0 0 1 12 0v2M16 6a3 3 0 0 1 0 6m1 2a5 5 0 0 1 4 5"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>',
  flag:'<path d="M5 21V4c5-3 9 3 15 0v10c-6 3-10-3-15 0"/>',
  chart:'<path d="M4 20V10m6 10V4m6 16v-7m4 7H2"/>',
  building:'<path d="M4 21V5l8-2v18M12 7l8 2v12M2 21h20M7 8h2m-2 4h2m-2 4h2m6-4h2m-2 4h2"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  upload:'<path d="M12 15V3m-4 4 4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  new:'<path d="M7 3h8l4 4v14H5V3h2zm7 0v5h5M9 14h6m-3-3v6"/>',
  ticket:'<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V6zm11 0v2m0 3v2m0 3v2"/>',
  users:'<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 20a6 6 0 0 1 12 0m-2 0a6 6 0 0 1 10 0"/>',
  offline:'<path d="M2 8.8a15 15 0 0 1 4.3-2.6M9.5 5.2A15 15 0 0 1 22 8.8M5 12.6a10 10 0 0 1 3-1.9m4.6-.6A10 10 0 0 1 19 12.6M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/>',
  filter:'<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
  camera:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
};

export function icon(name, className = 'icon') {
  return '<svg class="' + className + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.file) + '</svg>';
}

export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const locales = { fr: 'fr-FR', en: 'en-GB', ar: 'ar-TN' };
export function formatDate(value, withTime = false) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.valueOf())) return '';
  return new Intl.DateTimeFormat(locales[getLanguage()], { year: 'numeric', month: 'short', day: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}) }).format(date);
}

export function formatNumber(value, digits = 0) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  return new Intl.NumberFormat(locales[getLanguage()], { maximumFractionDigits: digits }).format(value);
}

// Durations in hours rendered as "5 h" or "2.5 days".
export function formatHours(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  return value < 48 ? t('hoursShort', { n: formatNumber(value, 1) }) : t('daysShort', { n: formatNumber(value / 24, 1) });
}

// "in 3 days" / "2 hours ago", in the interface language.
export function relativeTime(value) {
  const diff = new Date(value).getTime() - Date.now();
  if (!Number.isFinite(diff)) return '';
  const format = new Intl.RelativeTimeFormat(locales[getLanguage()], { numeric: 'auto' });
  const hours = diff / 3600000;
  return Math.abs(hours) < 36 ? format.format(Math.round(hours), 'hour') : format.format(Math.round(hours / 24), 'day');
}

const statusTone = { Submitted:'purple', Assigned:'blue', 'In progress':'amber', Resolved:'green', Rejected:'rose' };
export function statusBadge(status) {
  return '<span class="status ' + (statusTone[status] || '') + '">' + esc(tStatus(status)) + '</span>';
}

export function overdueBadge(report) {
  return report.overdue ? '<span class="status overdue" title="' + esc(t('overdueSince', { when: relativeTime(report.dueAt) })) + '">' + icon('alert') + esc(t('overdue')) + '</span>' : '';
}

export function roomLine(report) {
  const extra = [report.building, report.roomLabel].filter(Boolean).join(' · ');
  return t('salle', { n: report.room }) + (extra ? ' · ' + extra : '');
}

export const isClosed = status => ['Resolved', 'Rejected'].includes(status);

// Compress a photo in the browser so uploads stay small on mobile connections.
export async function readPhoto(file) {
  if (!file || !file.size) return '';
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error(t('photoType'));
  if (file.size > 15 * 1024 * 1024) throw new Error(t('photoTooLarge'));
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    try { await image.decode(); } catch { throw new Error(t('photoUnreadable')); }
    const scale = Math.min(1, 1100 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.74, 0.55, 0.38]) {
      const result = canvas.toDataURL('image/jpeg', quality);
      if (result.length < 560000) return result;
    }
    throw new Error(t('photoTooLarge'));
  } finally { URL.revokeObjectURL(source); }
}

// One floating tooltip shared by every element with data-tip (charts, badges).
let tip;
export function enableTooltips(root) {
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'chart-tip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    document.body.append(tip);
  }
  const show = event => {
    const target = event.target.closest?.('[data-tip]');
    if (!target || !root.contains(target)) return;
    tip.textContent = target.dataset.tip;
    tip.hidden = false;
    const box = target.getBoundingClientRect();
    const width = tip.offsetWidth;
    const left = Math.min(window.innerWidth - width - 8, Math.max(8, box.left + box.width / 2 - width / 2));
    tip.style.left = left + 'px';
    tip.style.top = Math.max(8, box.top + window.scrollY - tip.offsetHeight - 8) + 'px';
  };
  const hide = event => { if (event.target.closest?.('[data-tip]')) tip.hidden = true; };
  root.addEventListener('pointerover', show);
  root.addEventListener('pointerout', hide);
  root.addEventListener('focusin', show);
  root.addEventListener('focusout', hide);
}

// History entries carry a kind and data so they can be shown in any language.
export function eventText(event) {
  const d = event.data || {};
  switch (event.kind) {
    case 'submitted': return t('evSubmitted');
    case 'assigned': return t('evAssigned', { name: d.technician, p: tPriority(d.priority).toLowerCase() });
    case 'reassigned': return t('evReassigned', { from: d.from, name: d.technician, p: tPriority(d.priority).toLowerCase() });
    case 'unassigned': return t('evUnassigned') + (d.note ? ' ' + d.note : '');
    case 'priority': return t('evPriority', { p: tPriority(d.priority).toLowerCase() });
    case 'rejected': return t('evRejected') + ' ' + (d.note || '');
    case 'started': return t('evStarted');
    case 'resolved': return t('evResolved') + ' ' + (d.note || '');
    case 'comment': return d.note || event.text;
    case 'followed': return t('evFollowed');
    default: return event.text;
  }
}

