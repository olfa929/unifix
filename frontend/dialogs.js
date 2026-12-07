import { getWorkspace, categories, getReport, createReport, updateReport, addComment, followReport, openReportsInRoom } from './api.js';
import { t, tCategory, tPriority, tStatus } from './i18n.js';
import { esc, eventText, formatDate, icon, isClosed, readPhoto, relativeTime, roomLine } from './ui.js';

const maxPhotos = 3;
const glyph = name => icon(name, 'uf-icon');

function options(values, label, translate = v => v, selected = '') {
  return '<option value="">' + esc(label) + '</option>' + values.map(value => '<option value="' + esc(value) + '"' + (value === selected ? ' selected' : '') + '>' + esc(translate(value)) + '</option>').join('');
}
function personName(id) {
  const workspace = getWorkspace();
  const person = workspace.person.id === id ? workspace.person : workspace.people.find(p => p.id === id);
  return person?.name || person?.email || 'UniFix';
}
function createDialog() {
  document.querySelector('dialog.uf-dialog[open]')?.close();
  const dialog = document.createElement('dialog');
  dialog.className = 'uf-dialog';
  dialog.setAttribute('aria-labelledby','uf-dialog-title');
  document.body.append(dialog);
  dialog.addEventListener('close', () => {
    dialog.dispatchEvent(new Event('uf-cleanup'));
    dialog.remove();
    if (!document.querySelector('dialog.uf-dialog[open]')) document.documentElement.classList.remove('uf-dialog-visible');
  }, {once:true});
  dialog.addEventListener('click', event => {
    if (event.target.closest('[data-dismiss]')) dialog.close();
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  return dialog;
}
function show(dialog) {
  document.documentElement.classList.add('uf-dialog-visible');
  dialog.showModal();
}
function head(name, title, subtitle) {
  return '<header class="uf-dialog-head"><span class="uf-dialog-glyph">' + glyph(name) + '</span><div class="uf-dialog-heading"><h2 id="uf-dialog-title">' + esc(title) + '</h2><p>' + esc(subtitle) + '</p></div><button type="button" class="uf-close" data-dismiss aria-label="' + esc(t('close')) + '">' + glyph('close') + '</button></header>';
}
function formError(form, message = '') {
  const target = form.querySelector('[role=alert]');
  target.textContent = message;
  if (message && target.isConnected) {
    target.tabIndex = -1;
    target.focus();
  }
}

// A small picker for up to three photos with previews and remove buttons.
function photoPicker(id, label) {
  const files = [];
  const html = `<div class="uf-photo-field" data-photos="${id}"><label for="${id}">${esc(label)} <span class="uf-muted">(${esc(t('optional'))})</span></label>
    <div class="uf-upload">${glyph('camera')}<div><strong>${esc(t('addPhotos'))}</strong><small>${esc(t('photoHint', { n: maxPhotos }))}</small></div><input id="${id}" type="file" accept="image/jpeg,image/png,image/webp" multiple></div>
    <ul class="uf-thumbs" aria-label="${esc(t('selectedPhotos'))}"></ul></div>`;
  const urls = new Map();
  function bind(root) {
    const field = root.querySelector(`[data-photos="${id}"]`);
    const input = field.querySelector('input');
    const list = field.querySelector('.uf-thumbs');
    const draw = () => {
      list.innerHTML = files.map((file, index) => {
        if (!urls.has(file)) urls.set(file, URL.createObjectURL(file));
        return '<li><img src="' + urls.get(file) + '" alt=""><button type="button" class="uf-thumb-remove" data-index="' + index + '" aria-label="' + esc(t('removePhoto', { name: file.name })) + '">' + glyph('close') + '</button></li>';
      }).join('');
      field.querySelector('.uf-upload').hidden = files.length >= maxPhotos;
    };
    input.addEventListener('change', () => {
      for (const file of input.files) if (files.length < maxPhotos) files.push(file);
      input.value = '';
      draw();
    });
    list.addEventListener('click', event => {
      const button = event.target.closest('[data-index]');
      if (!button) return;
      const [file] = files.splice(Number(button.dataset.index), 1);
      URL.revokeObjectURL(urls.get(file));
      urls.delete(file);
      draw();
      input.focus();
    });
    root.closest('dialog')?.addEventListener('uf-cleanup', () => { for (const url of urls.values()) URL.revokeObjectURL(url); });
  }
  return { html, bind, read: () => Promise.all(files.map(readPhoto)) };
}

// ----- Draft storage so a report survives a lost connection or a closed tab -----
const draftKey = personId => 'unifix-draft-' + personId;
function readDraft(personId) {
  try { return JSON.parse(localStorage.getItem(draftKey(personId)) || 'null'); } catch { return null; }
}
function writeDraft(personId, value) {
  try { localStorage.setItem(draftKey(personId), JSON.stringify(value)); } catch { /* storage unavailable */ }
}
function clearDraft(personId) {
  try { localStorage.removeItem(draftKey(personId)); } catch { /* storage unavailable */ }
}

export function openCreate(personId, onChange = () => {}) {
  const dialog = createDialog();
  const workspace = getWorkspace();
  const rooms = (workspace.rooms || []).filter(r => r.active);
  const byNumber = new Map(rooms.map(r => [r.number, r]));
  const photos = photoPicker('uf-attach', t('photos'));
  const draft = readDraft(personId);
  dialog.innerHTML = head('new', t('reportProblem'), t('reportProblemIntro')) + `
    <form class="uf-create" novalidate>
      <div class="uf-body">
        ${draft ? '<p class="uf-note" role="status">' + esc(t('draftRestored')) + ' <button type="button" class="uf-text-button" data-discard>' + esc(t('discardDraft')) + '</button></p>' : ''}
        ${rooms.length ? '' : '<p class="uf-warning" role="alert">' + esc(t('noRoomsAvailable')) + '</p>'}
        <div class="uf-fields-pair">
          <label class="uf-field">${esc(t('salleNumber'))}<input name="room" type="text" inputmode="numeric" list="uf-room-list" pattern="[0-9]{1,6}" maxlength="6" required placeholder="${esc(t('sallePlaceholder'))}" autocomplete="off" autofocus></label>
          <label class="uf-field">${esc(t('category'))}<select name="category" required>${options(categories, t('selectCategory'), tCategory)}</select></label>
        </div>
        <datalist id="uf-room-list">${rooms.map(r => '<option value="' + esc(r.number) + '">' + esc([r.building, r.label].filter(Boolean).join(' · ')) + '</option>').join('')}</datalist>
        <p class="uf-room-info" aria-live="polite"></p>
        <section class="uf-duplicates" hidden aria-live="polite"></section>
        <label class="uf-field uf-equipment" hidden>${esc(t('equipmentConcerned'))} <span class="uf-muted">(${esc(t('optional'))})</span><select name="equipmentId"></select></label>
        <label class="uf-field">${esc(t('reportTitle'))}<input name="title" required maxlength="120" placeholder="${esc(t('titlePlaceholder'))}"></label>
        <label class="uf-field">${esc(t('description'))}<textarea name="description" rows="3" required maxlength="3000" placeholder="${esc(t('descriptionPlaceholder'))}"></textarea></label>
        ${photos.html}
        <label class="uf-safety"><input type="checkbox" name="safety"><span><b>${esc(t('safetyHazard'))}</b><small>${esc(t('safetyHazardHint'))}</small></span></label>
        <p class="uf-error" role="alert"></p>
      </div>
      <footer class="uf-footer"><span class="uf-muted uf-draft-state" aria-live="polite"></span><button type="button" class="uf-secondary" data-dismiss>${esc(t('cancel'))}</button><button type="submit" class="uf-primary" ${rooms.length ? '' : 'disabled'}>${esc(t('submitReport'))}</button></footer>
    </form>`;
  const form = dialog.querySelector('form');
  photos.bind(form);
  const roomInput = form.elements.room;
  const info = form.querySelector('.uf-room-info');
  const duplicates = form.querySelector('.uf-duplicates');
  if (draft) for (const key of ['room','category','title','description']) if (draft[key] && form.elements[key]) form.elements[key].value = draft[key];
  form.querySelector('[data-discard]')?.addEventListener('click', event => {
    clearDraft(personId);
    form.reset();
    event.target.closest('.uf-note').remove();
    checkRoom();
  });

  let lookup;
  async function checkRoom() {
    const number = roomInput.value.trim();
    const room = byNumber.get(number);
    roomInput.setCustomValidity(number && !room ? t('roomNotInCatalogue') : '');
    info.textContent = room ? [t('salle', { n: room.number }), room.building, room.floor ? t('floorN', { n: room.floor }) : '', room.label].filter(Boolean).join(' · ') : number ? t('roomNotInCatalogue') : '';
    info.classList.toggle('uf-invalid', Boolean(number && !room));
    const items = (workspace.equipment || []).filter(e => room && e.room === room.number);
    const equipmentField = form.querySelector('.uf-equipment');
    equipmentField.hidden = !items.length;
    const chosen = form.elements.equipmentId.value;
    form.elements.equipmentId.innerHTML = '<option value="">' + esc(t('noSpecificEquipment')) + '</option>' + items.map(e => '<option value="' + esc(e.id) + '"' + (e.id === chosen ? ' selected' : '') + '>' + esc(e.name + (e.status === 'Out of service' ? ' (' + t('equip_Outofservice') + ')' : '')) + '</option>').join('');
    lookup?.abort();
    duplicates.hidden = true;
    if (!room) return;
    lookup = new AbortController();
    try {
      const { reports } = await openReportsInRoom(number, lookup.signal);
      if (!dialog.open || roomInput.value.trim() !== number || !reports.length) return;
      const category = form.elements.category.value;
      reports.sort((a, b) => (b.category === category) - (a.category === category));
      duplicates.innerHTML = '<h3>' + glyph('alert') + esc(t('alreadyReported', { n: reports.length })) + '</h3><p class="uf-muted">' + esc(t('alreadyReportedHint')) + '</p><ul>' + reports.map(r => '<li><div><b>' + esc(r.title) + '</b><small>' + esc(tCategory(r.category)) + ' · ' + esc(tStatus(r.status)) + ' · ' + esc(formatDate(r.createdAt)) + (r.followerCount ? ' · ' + esc(t('alsoAffectedCount', { n: r.followerCount })) : '') + (r.category === category ? ' · <strong>' + esc(t('sameCategory')) + '</strong>' : '') + '</small></div>' + (r.mine ? '<button type="button" class="uf-secondary" data-open="' + esc(r.id) + '">' + esc(t('yourReport')) + '</button>' : r.following ? '<button type="button" class="uf-secondary" data-open="' + esc(r.id) + '">' + esc(t('following')) + '</button>' : '<button type="button" class="uf-secondary" data-follow="' + esc(r.id) + '">' + esc(t('sameProblem')) + '</button>') + '</li>').join('') + '</ul>';
      duplicates.hidden = false;
    } catch { /* the check is a convenience; reporting still works */ }
  }
  duplicates.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.open) { dialog.close(); openDetailById(personId, button.dataset.open, onChange); return; }
    button.disabled = true;
    try {
      await followReport(button.dataset.follow, true);
      clearDraft(personId);
      dialog.close();
      await onChange();
      openDetailById(personId, button.dataset.follow, onChange);
    } catch (error) {
      button.disabled = false;
      formError(form, error.message);
    }
  });
  let timer;
  roomInput.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(checkRoom, 250); });
  form.elements.category.addEventListener('change', () => { if (!duplicates.hidden) checkRoom(); });
  if (roomInput.value) checkRoom();

  const draftState = form.querySelector('.uf-draft-state');
  form.addEventListener('input', () => {
    const value = Object.fromEntries(['room','category','title','description'].map(key => [key, form.elements[key].value]));
    if (Object.values(value).some(Boolean)) { writeDraft(personId, value); draftState.textContent = t('draftSaved'); }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled) return;
    formError(form);
    if (!form.checkValidity()) {
      const invalid = form.querySelector(':invalid');
      formError(form, invalid === roomInput && roomInput.value ? t('roomNotInCatalogue') : t('completeFields'));
      invalid?.focus();
      return;
    }
    if (navigator.onLine === false) { formError(form, t('offlineDraft')); return; }
    submit.disabled = true;
    submit.textContent = t('submitting');
    const input = Object.fromEntries(new FormData(form));
    delete input['uf-attach'];
    input.safety = form.elements.safety.checked;
    if (!input.equipmentId) delete input.equipmentId;
    try {
      const images = await photos.read();
      if (!dialog.open || getWorkspace()?.person?.id !== personId) return;
      const result = await createReport({ ...input, photos: images });
      clearDraft(personId);
      if (dialog.open) dialog.close();
      if (getWorkspace()?.person?.id === personId) await onChange(result);
    } catch (error) { formError(form, error.offline ? t('offlineDraft') : error.message); }
    finally { submit.disabled = false; submit.textContent = t('submitReport'); }
  });
  show(dialog);
}

// Rank technicians: specialists in the report's category first, then the lightest workload.
function technicianChoices(report, excludeId) {
  const workspace = getWorkspace();
  const load = new Map();
  for (const r of workspace.reports) if (r.technicianId && ['Assigned','In progress'].includes(r.status)) load.set(r.technicianId, (load.get(r.technicianId) || 0) + 1);
  return workspace.people
    .filter(p => p.role === 'Technician' && p.active !== false && p.id && p.id !== excludeId)
    .map(p => ({ ...p, specialist: (p.specialties || []).includes(report.category), jobs: load.get(p.id) || 0 }))
    .sort((a, b) => (b.specialist - a.specialist) || (a.jobs - b.jobs) || a.name.localeCompare(b.name));
}
function technicianSelect(report, excludeId) {
  const choices = technicianChoices(report, excludeId);
  const best = choices[0];
  const label = p => p.name + ' — ' + [p.specialist ? t('specialistIn', { c: tCategory(report.category) }) : '', t('openJobs', { n: p.jobs })].filter(Boolean).join(' · ');
  const field = '<label class="uf-field">' + esc(t('technician')) + '<select name="technicianId" required><option value="">' + esc(t('chooseTechnician')) + '</option>' + choices.map(p => '<option value="' + esc(p.id) + '"' + (p === best ? ' selected' : '') + '>' + esc((p === best ? '★ ' : '') + label(p)) + '</option>').join('') + '</select></label>';
  const hint = (best ? '<p class="uf-hint">' + esc(t(best.specialist ? 'suggestedSpecialist' : 'suggestedWorkload', { name: best.name, c: tCategory(report.category), n: best.jobs })) + '</p>' : '<p class="uf-muted">' + esc(t('noTechnicians')) + '</p>');
  return { field, hint, available: choices.length > 0 };
}
const prioritySelect = current => '<label class="uf-field">' + esc(t('priority')) + '<select name="priority">' + ['Low','Medium','High'].map(p => '<option value="' + p + '"' + (p === current ? ' selected' : '') + '>' + esc(tPriority(p)) + '</option>').join('') + '</select></label>';

function actionSection(role, report, photos) {
  const me = getWorkspace().person;
  if (role === 'Administrator' && report.status === 'Submitted') {
    const tech = technicianSelect(report);
    return `<section class="uf-section"><h3>${esc(t('reviewReport'))}</h3>
      <form class="uf-action" data-action="assign">
        <div class="uf-fields-pair">${tech.field}${prioritySelect(report.priority || 'Medium')}</div>${tech.hint}
        <div class="uf-action-row"><button type="submit" class="uf-primary" ${tech.available ? '' : 'disabled'}>${esc(t('assignRepair'))}</button><button type="button" class="uf-text-button" data-review="reject">${esc(t('rejectReport'))}</button></div><p role="alert" class="uf-error"></p>
      </form>
      <form class="uf-action" data-action="reject" hidden>
        <label class="uf-field">${esc(t('rejectionReason'))}<textarea name="note" required maxlength="2000" rows="2" placeholder="${esc(t('rejectionPlaceholder'))}"></textarea></label>
        <div class="uf-action-row"><button type="submit" class="uf-danger">${esc(t('confirmRejection'))}</button><button type="button" class="uf-text-button" data-review="assign">${esc(t('backToAssignment'))}</button></div><p role="alert" class="uf-error"></p>
      </form></section>`;
  }
  if (role === 'Administrator' && ['Assigned','In progress'].includes(report.status)) {
    const tech = technicianSelect(report, report.technicianId);
    return `<section class="uf-section"><h3>${esc(t('manageRepair'))}</h3>
      <div class="uf-tabs" role="group" aria-label="${esc(t('manageRepair'))}"><button type="button" class="uf-tab" data-review="reassign" aria-pressed="true">${esc(t('reassign'))}</button><button type="button" class="uf-tab" data-review="priority" aria-pressed="false">${esc(t('changePriority'))}</button><button type="button" class="uf-tab" data-review="unassign" aria-pressed="false">${esc(t('returnToQueue'))}</button></div>
      <form class="uf-action" data-action="reassign"><div class="uf-fields-pair">${tech.field}${prioritySelect(report.priority)}</div>${tech.hint}<button type="submit" class="uf-primary" ${tech.available ? '' : 'disabled'}>${esc(t('reassign'))}</button><p role="alert" class="uf-error"></p></form>
      <form class="uf-action" data-action="priority" hidden>${prioritySelect(report.priority)}<button type="submit" class="uf-primary">${esc(t('changePriority'))}</button><p role="alert" class="uf-error"></p></form>
      <form class="uf-action" data-action="unassign" hidden><label class="uf-field">${esc(t('unassignReason'))} <span class="uf-muted">(${esc(t('optional'))})</span><textarea name="note" maxlength="2000" rows="2"></textarea></label><button type="submit" class="uf-danger">${esc(t('returnToQueue'))}</button><p role="alert" class="uf-error"></p></form>
      </section>`;
  }
  if (role === 'Technician' && report.status === 'Assigned') return `<section class="uf-section"><h3>${esc(t('repairProgress'))}</h3><form class="uf-action" data-action="start"><button type="submit" class="uf-primary">${esc(t('startRepair'))}</button><p role="alert" class="uf-error"></p></form></section>`;
  if (role === 'Technician' && report.status === 'In progress') return `<section class="uf-section"><h3>${esc(t('completeRepair'))}</h3><form class="uf-action" data-action="resolve"><label class="uf-field">${esc(t('repairNote'))}<textarea name="note" required maxlength="2000" rows="2" placeholder="${esc(t('repairNotePlaceholder'))}"></textarea></label>${photos.html}<button type="submit" class="uf-primary">${esc(t('markResolved'))}</button><p role="alert" class="uf-error"></p></form></section>`;
  if (['Student','Professor'].includes(role) && report.following && report.ownerId !== me.id) return `<section class="uf-section uf-follow"><p>${glyph('users')}${esc(t('youFollow'))}</p><form class="uf-action" data-action="unfollow"><button type="submit" class="uf-text-button">${esc(t('stopFollowing'))}</button><p role="alert" class="uf-error"></p></form></section>`;
  return '';
}

function gallery(report) {
  const group = (kind, title) => {
    const items = (report.photos || []).filter(p => p.kind === kind && /^data:image\/(png|jpeg|gif|webp);base64,/.test(p.src));
    if (!items.length) return '';
    return '<div class="uf-gallery"><h4>' + esc(title) + '</h4><ul>' + items.map(p => '<li><button type="button" class="uf-photo-button" aria-label="' + esc(t('enlargePhoto')) + '"><img class="uf-photo" src="' + p.src + '" alt="' + esc(t(kind === 'after' ? 'photoAfterAlt' : 'photoBeforeAlt')) + '"></button></li>').join('') + '</ul></div>';
  };
  return group('before', t('photosBefore')) + group('after', t('photosAfter'));
}

export async function openDetailById(personId, id, onChange) {
  const known = getWorkspace()?.reports?.find(r => r.id === id);
  openDetail(personId, known || { id, title: id }, onChange);
}

export function openDetail(personId, report, onChange = () => {}) {
  const dialog = createDialog();
  const role = getWorkspace().person.role;
  let busy = false;
  const render = current => {
    const status = current.status.toLowerCase().replace(/\s/g,'-');
    const photos = photoPicker('uf-after', t('photosAfter'));
    const rows = [[t('salle', { n: '' }).trim(), roomLine(current)], [t('category'), tCategory(current.category)], [t('reportedBy'), personName(current.ownerId)], [t('technician'), current.technicianId ? personName(current.technicianId) : t('unassigned')]];
    if (current.priority) rows.push([t('priority'), tPriority(current.priority)]);
    if (current.equipmentName) rows.push([t('equipment'), current.equipmentName + ' (' + current.equipmentId + ')']);
    if (current.dueAt && !isClosed(current.status) && role !== 'Student' && role !== 'Professor') rows.push([t('target'), (current.overdue ? '⚠ ' + t('overdueSince', { when: relativeTime(current.dueAt) }) : t('dueIn', { when: relativeTime(current.dueAt) }))]);
    if (current.followerCount) rows.push([t('alsoAffected'), t('peopleCount', { n: current.followerCount })]);
    const timeline = [...current.history].reverse().map(event => `<li><div class="uf-timeline-dot"></div><div><p>${esc(eventText(event))}</p><small>${esc(personName(event.actorId))} · <time datetime="${esc(event.at)}">${esc(formatDate(event.at,true))}</time></small></div></li>`).join('');
    dialog.innerHTML = head('ticket', current.title, current.id + ' · ' + t('reportedOn', { date: formatDate(current.createdAt) })) + `
      <div class="uf-body">
      <div class="uf-state-row"><span class="uf-state uf-state-${esc(status)}">${esc(tStatus(current.status))}</span>${current.overdue ? '<span class="uf-state uf-state-overdue">' + esc(t('overdue')) + '</span>' : ''}${current.safety ? '<span class="uf-state uf-state-overdue">⚠ ' + esc(t('safetyHazard')) + '</span>' : ''}</div>
      ${role === 'Administrator' && !isClosed(current.status) ? '<form class="uf-action uf-inline" data-action="safety"><input type="hidden" name="safety" value="' + (!current.safety) + '"><button type="submit" class="uf-text-button">' + esc(t(current.safety ? 'removeSafety' : 'markSafety')) + '</button><p role="alert" class="uf-error"></p></form>' : ''}
      <dl class="uf-facts">${rows.map(([label,value]) => '<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')}</dl>
      <section class="uf-section"><h3>${esc(t('description'))}</h3><p class="uf-description">${esc(current.description)}</p>${gallery(current)}</section>
      ${actionSection(role, current, photos)}
      <section class="uf-section"><h3>${esc(t('history'))}</h3><ol class="uf-timeline">${timeline}</ol></section>
      <form class="uf-action" data-action="comment"><label class="uf-field">${esc(t('addComment'))}<textarea name="note" rows="2" required maxlength="2000" placeholder="${esc(t('commentPlaceholder'))}"></textarea></label><button type="submit" class="uf-secondary">${esc(t('postComment'))}</button><p role="alert" class="uf-error"></p></form>
      </div>`;
    if (dialog.querySelector('[data-photos="uf-after"]')) photos.bind(dialog);
    for (const button of dialog.querySelectorAll('.uf-photo-button')) button.addEventListener('click', () => button.classList.toggle('zoomed'));
    for (const switcher of dialog.querySelectorAll('[data-review]')) {
      switcher.addEventListener('click', () => {
        const action = switcher.dataset.review;
        const section = switcher.closest('.uf-section');
        for (const form of section.querySelectorAll('.uf-action')) form.hidden = form.dataset.action !== action;
        for (const tab of section.querySelectorAll('.uf-tab')) tab.setAttribute('aria-pressed', String(tab.dataset.review === action));
        section.querySelector('[data-action="' + action + '"] :is(select,textarea)')?.focus();
      });
    }
    for (const form of dialog.querySelectorAll('.uf-action')) {
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (busy || getWorkspace()?.person?.id !== personId) return;
        busy = true;
        formError(form);
        const controls = [...dialog.querySelectorAll('.uf-action button:not(:disabled)')];
        try {
          const action = form.dataset.action;
          const fields = Object.fromEntries(new FormData(form));
          delete fields['uf-after'];
          for (const button of controls) button.disabled = true;
          if (action === 'resolve') fields.photos = await photos.read();
          let updated;
          if (action === 'comment') updated = await addComment(current.id, fields.note);
          else if (action === 'unfollow') { await followReport(current.id, false); dialog.close(); await onChange(); return; }
          else updated = await updateReport(current.id, action === 'safety' ? { action, safety: fields.safety === 'true' } : { ...fields, action });
          if (getWorkspace()?.person?.id !== personId) return;
          await onChange(updated);
          if (dialog.open) await load();
        } catch (error) {
          if (dialog.open) {
            formError(form, error.message);
            for (const button of controls) button.disabled = false;
          }
        } finally { busy = false; }
      });
    }
  };
  async function load() {
    try {
      const current = await getReport(report.id);
      if (!dialog.open) return;
      if (getWorkspace()?.person?.id !== personId) { dialog.close(); return; }
      render(current);
      const title = dialog.querySelector('h2');
      title.tabIndex = -1;
      title.focus({preventScroll:true});
    } catch (error) {
      if (!dialog.open) return;
      dialog.innerHTML = head('ticket', t('reportDetails'), '') + '<div class="uf-body"><p class="uf-error" role="alert"></p><div><button type="button" class="uf-secondary" data-retry>' + esc(t('tryAgain')) + '</button></div></div>';
      formError(dialog, error.message);
      dialog.querySelector('[data-retry]').addEventListener('click', load, {once:true});
    }
  }
  dialog.innerHTML = head('ticket', report.title, t('reportDetails')) + '<div class="uf-body"><p role="status">' + esc(t('loadingReport')) + '</p></div>';
  show(dialog);
  void load();
}


export { createDialog, show, head, formError, photoPicker };
