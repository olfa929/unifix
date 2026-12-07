// Email delivery for UniFix: provider adapters, translated templates, a transactional
// outbox for workflow notifications and a background worker that drains it.

export const languages = ['fr', 'en', 'ar'];

export function pickLanguage(value) {
  const tag = String(value || '').toLowerCase();
  return languages.find(lang => tag === lang || tag.startsWith(lang + '-') || tag.startsWith(lang + ',')) || 'fr';
}

const words = {
  status: {
    fr: { Submitted: 'Soumis', Assigned: 'Assigné', 'In progress': 'En cours', Resolved: 'Résolu', Rejected: 'Rejeté' },
    en: { Submitted: 'Submitted', Assigned: 'Assigned', 'In progress': 'In progress', Resolved: 'Resolved', Rejected: 'Rejected' },
    ar: { Submitted: 'مُرسَل', Assigned: 'مُسنَد', 'In progress': 'قيد الإنجاز', Resolved: 'تم الإصلاح', Rejected: 'مرفوض' },
  },
  priority: {
    fr: { Low: 'basse', Medium: 'moyenne', High: 'haute' },
    en: { Low: 'low', Medium: 'medium', High: 'high' },
    ar: { Low: 'منخفضة', Medium: 'متوسطة', High: 'عالية' },
  },
  role: {
    fr: { Student: 'Étudiant', Professor: 'Professeur', Technician: 'Technicien', Administrator: 'Administrateur' },
    en: { Student: 'Student', Professor: 'Professor', Technician: 'Technician', Administrator: 'Administrator' },
    ar: { Student: 'طالب', Professor: 'أستاذ', Technician: 'تقني', Administrator: 'مسؤول' },
  },
};

const footer = {
  fr: '\n\n— UniFix · ISTMT\nVous pouvez désactiver ces emails dans « Mon compte ».',
  en: '\n\n— UniFix · ISTMT\nYou can turn off these emails under “My account”.',
  ar: '\n\n— UniFix · ISTMT\nيمكنك إيقاف هذه الرسائل من «حسابي».',
};

const templates = {
  invite: {
    fr: d => [`Votre invitation à UniFix`, `Bonjour,\n\nVous êtes invité(e) à rejoindre UniFix, la plateforme de maintenance de l'ISTMT, en tant que ${words.role.fr[d.role]}.\n\nActivez votre compte (lien valable 24 heures, à usage unique) :\n${d.url}\n\nSi vous n'attendiez pas cette invitation, ignorez cet email.`],
    en: d => [`Your UniFix invitation`, `Hello,\n\nYou have been invited to join UniFix, the ISTMT maintenance platform, as a ${words.role.en[d.role]}.\n\nActivate your account (one-time link, valid for 24 hours):\n${d.url}\n\nIf you were not expecting this invitation, ignore this email.`],
    ar: d => [`دعوتك إلى UniFix`, `مرحبًا،\n\nتمت دعوتك للانضمام إلى UniFix، منصة الصيانة في المعهد، بصفة ${words.role.ar[d.role]}.\n\nفعّل حسابك (رابط صالح لمدة 24 ساعة ولاستعمال واحد):\n${d.url}\n\nإذا لم تكن تنتظر هذه الدعوة، تجاهل هذه الرسالة.`],
  },
  reset: {
    fr: d => [`Réinitialiser votre mot de passe UniFix`, `Bonjour,\n\nUne réinitialisation du mot de passe a été demandée pour votre compte UniFix.\n\nChoisissez un nouveau mot de passe (lien valable 1 heure, à usage unique) :\n${d.url}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet email.`],
    en: d => [`Reset your UniFix password`, `Hello,\n\nA password reset was requested for your UniFix account.\n\nChoose a new password (one-time link, valid for 1 hour):\n${d.url}\n\nIf you did not request this, ignore this email.`],
    ar: d => [`إعادة تعيين كلمة مرور UniFix`, `مرحبًا،\n\nتم طلب إعادة تعيين كلمة المرور لحسابك في UniFix.\n\nاختر كلمة مرور جديدة (رابط صالح لمدة ساعة واحدة ولاستعمال واحد):\n${d.url}\n\nإذا لم تطلب ذلك، تجاهل هذه الرسالة.`],
  },
  new_report: {
    fr: d => [`${d.id} · Nouveau signalement en salle ${d.room}`, `Un nouveau signalement attend votre examen.\n\n${d.title}\nSalle ${d.room} · ${d.category}\n\n${d.link}`],
    en: d => [`${d.id} · New report in salle ${d.room}`, `A new report is waiting for review.\n\n${d.title}\nSalle ${d.room} · ${d.category}\n\n${d.link}`],
    ar: d => [`${d.id} · بلاغ جديد في القاعة ${d.room}`, `بلاغ جديد في انتظار المراجعة.\n\n${d.title}\nالقاعة ${d.room} · ${d.category}\n\n${d.link}`],
  },
  assigned: {
    fr: d => [`${d.id} · Nouvelle intervention assignée`, `Une intervention vous a été assignée avec une priorité ${words.priority.fr[d.priority]}.\n\n${d.title}\nSalle ${d.room}\n\n${d.link}`],
    en: d => [`${d.id} · New repair assigned to you`, `A repair has been assigned to you with ${words.priority.en[d.priority]} priority.\n\n${d.title}\nSalle ${d.room}\n\n${d.link}`],
    ar: d => [`${d.id} · تدخل جديد مُسنَد إليك`, `تم إسناد تدخل إليك بأولوية ${words.priority.ar[d.priority]}.\n\n${d.title}\nالقاعة ${d.room}\n\n${d.link}`],
  },
  unassigned: {
    fr: d => [`${d.id} · Intervention retirée`, `L'intervention « ${d.title} » (salle ${d.room}) ne vous est plus assignée.\n\n${d.link}`],
    en: d => [`${d.id} · Repair removed from your list`, `The repair “${d.title}” (salle ${d.room}) is no longer assigned to you.\n\n${d.link}`],
    ar: d => [`${d.id} · تم سحب التدخل`, `لم يعد التدخل «${d.title}» (القاعة ${d.room}) مُسنَدًا إليك.\n\n${d.link}`],
  },
  status: {
    fr: d => [`${d.id} · ${words.status.fr[d.status]}`, `Le signalement « ${d.title} » (salle ${d.room}) est maintenant : ${words.status.fr[d.status]}.${d.note ? '\n\n' + d.note : ''}\n\n${d.link}`],
    en: d => [`${d.id} · ${words.status.en[d.status]}`, `The report “${d.title}” (salle ${d.room}) is now: ${words.status.en[d.status]}.${d.note ? '\n\n' + d.note : ''}\n\n${d.link}`],
    ar: d => [`${d.id} · ${words.status.ar[d.status]}`, `حالة البلاغ «${d.title}» (القاعة ${d.room}) أصبحت: ${words.status.ar[d.status]}.${d.note ? '\n\n' + d.note : ''}\n\n${d.link}`],
  },
  comment: {
    fr: d => [`${d.id} · Nouveau commentaire`, `${d.by} a commenté « ${d.title} » :\n\n${d.note}\n\n${d.link}`],
    en: d => [`${d.id} · New comment`, `${d.by} commented on “${d.title}”:\n\n${d.note}\n\n${d.link}`],
    ar: d => [`${d.id} · تعليق جديد`, `علّق ${d.by} على «${d.title}»:\n\n${d.note}\n\n${d.link}`],
  },
  safety_report: {
    fr: d => [`⚠ ${d.id} · Danger signalé en salle ${d.room}`, `Un problème de SÉCURITÉ vient d'être signalé et doit être examiné sous 4 heures.\n\n${d.title}\nSalle ${d.room} · ${d.category}\n\n${d.link}`],
    en: d => [`⚠ ${d.id} · Safety hazard in salle ${d.room}`, `A SAFETY hazard has just been reported and should be reviewed within 4 hours.\n\n${d.title}\nSalle ${d.room} · ${d.category}\n\n${d.link}`],
    ar: d => [`⚠ ${d.id} · خطر في القاعة ${d.room}`, `تم الإبلاغ عن خطر يمس السلامة ويجب مراجعته خلال 4 ساعات.\n\n${d.title}\nالقاعة ${d.room} · ${d.category}\n\n${d.link}`],
  },
  capa_assigned: {
    fr: d => [`${d.action} · Action corrective qui vous est confiée`, `Vous êtes responsable de l'action corrective ${d.action} : ${d.title}.${d.due ? '\nÉchéance : ' + d.due : ''}\n\nRetrouvez-la dans UniFix, rubrique « Actions correctives ».`],
    en: d => [`${d.action} · Corrective action assigned to you`, `You own corrective action ${d.action}: ${d.title}.${d.due ? '\nDue: ' + d.due : ''}\n\nFind it in UniFix under “Corrective actions”.`],
    ar: d => [`${d.action} · إجراء تصحيحي مُسنَد إليك`, `أنت مسؤول عن الإجراء التصحيحي ${d.action}: ${d.title}.${d.due ? '\nالأجل: ' + d.due : ''}\n\nتجده في UniFix ضمن «الإجراءات التصحيحية».`],
  },
  maintenance_due: {
    fr: d => [`Maintenance à faire : ${d.plan}`, `La tâche « ${d.plan} » (${d.kind}) est due le ${d.due}.${d.equipment ? '\nÉquipement : ' + d.equipment : ''}${d.room ? '\nSalle : ' + d.room : ''}\n\nEnregistrez-la dans UniFix, rubrique « Maintenance ».`],
    en: d => [`Maintenance due: ${d.plan}`, `The task “${d.plan}” (${d.kind}) is due on ${d.due}.${d.equipment ? '\nEquipment: ' + d.equipment : ''}${d.room ? '\nSalle: ' + d.room : ''}\n\nRecord it in UniFix under “Maintenance”.`],
    ar: d => [`صيانة مستحقة: ${d.plan}`, `المهمة «${d.plan}» (${d.kind}) مستحقة بتاريخ ${d.due}.${d.equipment ? '\nالتجهيز: ' + d.equipment : ''}${d.room ? '\nالقاعة: ' + d.room : ''}\n\nسجّلها في UniFix ضمن «الصيانة».`],
  },
  maintenance_failed: {
    fr: d => [`Échec de maintenance : ${d.plan}`, `${d.by} a enregistré un résultat « échec » pour « ${d.plan} » (${d.kind}).\n\n${d.note}\n\nL'équipement est marqué hors service. Envisagez une action corrective.`],
    en: d => [`Maintenance failed: ${d.plan}`, `${d.by} recorded a failed result for “${d.plan}” (${d.kind}).\n\n${d.note}\n\nThe equipment is marked out of service. Consider a corrective action.`],
    ar: d => [`فشل الصيانة: ${d.plan}`, `سجّل ${d.by} نتيجة فاشلة لـ«${d.plan}» (${d.kind}).\n\n${d.note}\n\nتم وضع التجهيز خارج الخدمة. فكّر في إجراء تصحيحي.`],
  },
  overdue: {
    fr: d => [`${d.id} · Délai dépassé`, `Le signalement « ${d.title} » (salle ${d.room}, ${words.status.fr[d.status]}) a dépassé son délai de traitement.\n\n${d.link}`],
    en: d => [`${d.id} · Overdue`, `The report “${d.title}” (salle ${d.room}, ${words.status.en[d.status]}) has passed its response-time target.\n\n${d.link}`],
    ar: d => [`${d.id} · تجاوز الآجال`, `تجاوز البلاغ «${d.title}» (القاعة ${d.room}، ${words.status.ar[d.status]}) الأجل المحدد لمعالجته.\n\n${d.link}`],
  },
};

export function renderEmail(kind, language, data) {
  const lang = languages.includes(language) ? language : 'fr';
  const [subject, body] = templates[kind][lang](data);
  const notification = !['invite', 'reset'].includes(kind);
  return { subject: '[UniFix] ' + subject, text: body + (notification ? footer[lang] : '\n\n— UniFix · ISTMT') };
}

export function reportLink(origin, id) {
  const url = new URL('/', origin);
  url.searchParams.set('report', id);
  return url.href;
}

// Providers. "log" prints messages for local development; tests inject their own mailer.
export function createMailer(env = process.env) {
  const provider = (env.MAIL_PROVIDER || '').toLowerCase();
  const from = env.MAIL_FROM || '';
  const fromName = env.MAIL_FROM_NAME || 'UniFix ISTMT';
  const key = env.MAIL_API_KEY || '';
  if (!provider) return { enabled: false, async send() { throw new Error('Email is not configured.'); } };
  if (provider === 'log') {
    return { enabled: true, async send(m) { console.log('[mail] to=%s subject=%s\n%s', m.to, m.subject, m.text); } };
  }
  if (!from || !key) throw new Error('Set MAIL_FROM and MAIL_API_KEY for MAIL_PROVIDER=' + provider + '.');
  async function post(url, headers, body) {
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
      body: JSON.stringify(body), signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('Mail provider responded ' + response.status);
  }
  if (provider === 'brevo') {
    return { enabled: true, send: m => post('https://api.brevo.com/v3/smtp/email', { 'api-key': key },
      { sender: { name: fromName, email: from }, to: [{ email: m.to }], subject: m.subject, textContent: m.text }) };
  }
  if (provider === 'resend') {
    return { enabled: true, send: m => post('https://api.resend.com/emails', { Authorization: 'Bearer ' + key },
      { from: fromName + ' <' + from + '>', to: [m.to], subject: m.subject, text: m.text }) };
  }
  throw new Error('MAIL_PROVIDER must be brevo, resend or log.');
}

// Queue notifications inside the caller's transaction. Recipients who turned
// notifications off, deactivated accounts and the acting member are skipped.
export async function enqueue(client, { mail, origin, kind, ids = [], admins = false, exclude, data }) {
  if (!mail?.enabled) return 0;
  const { rows } = await client.query(`
    SELECT email, language FROM users
    WHERE (id = ANY($1::uuid[]) OR ($2::boolean AND role = 'Administrator'))
      AND id IS DISTINCT FROM $3::uuid AND email_notifications AND deactivated_at IS NULL`,
    [ids.filter(Boolean), admins, exclude ?? null]);
  const payload = { ...data, link: data.id ? reportLink(origin, data.id) : '' };
  for (const row of rows) {
    const message = renderEmail(kind, row.language, payload);
    await client.query('INSERT INTO email_outbox (recipient, subject, body) VALUES ($1, $2, $3)',
      [row.email, message.subject, message.text]);
  }
  return rows.length;
}

export function startOutboxWorker({ pool, mail, origin, dueSql, intervalMs = 20000, overdueEveryMs = 10 * 60000 }) {
  let running = false;
  let lastOverdue = 0;
  let stopped = false;
  async function drain() {
    const { rows } = await pool.query(`
      WITH batch AS (
        SELECT id FROM email_outbox
        WHERE sent_at IS NULL AND failed_at IS NULL AND next_attempt_at <= now()
        ORDER BY id LIMIT 20 FOR UPDATE SKIP LOCKED)
      UPDATE email_outbox o SET attempts = o.attempts + 1, next_attempt_at = now() + interval '5 minutes'
      FROM batch WHERE o.id = batch.id
      RETURNING o.id, o.recipient, o.subject, o.body, o.attempts`);
    for (const row of rows) {
      try {
        await mail.send({ to: row.recipient, subject: row.subject, text: row.body });
        await pool.query("UPDATE email_outbox SET sent_at = now(), body = '', last_error = NULL WHERE id = $1", [row.id]);
      } catch (error) {
        const final = row.attempts >= 6;
        await pool.query(`UPDATE email_outbox SET last_error = $2,
          failed_at = CASE WHEN $3 THEN now() END,
          next_attempt_at = now() + make_interval(mins => $4) WHERE id = $1`,
          [row.id, String(error.message).slice(0, 300), final, row.attempts * row.attempts]);
      }
    }
    return rows.length;
  }
  async function overdue() {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(`
        UPDATE reports r SET overdue_notified_at = now()
        WHERE r.status IN ('Submitted','Assigned','In progress') AND r.overdue_notified_at IS NULL AND (${dueSql}) < now()
        RETURNING r.id, r.title, r.room, r.status, r.technician_id`);
      for (const r of rows) {
        await enqueue(client, { mail, origin, kind: 'overdue', ids: [r.technician_id], admins: true,
          data: { id: r.id, title: r.title, room: r.room, status: r.status } });
      }
      await client.query("DELETE FROM email_outbox WHERE sent_at < now() - interval '30 days' OR failed_at < now() - interval '30 days'");
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  async function tick() {
    if (running || stopped) return;
    running = true;
    try {
      if (Date.now() - lastOverdue >= overdueEveryMs) {
        lastOverdue = Date.now();
        await overdue();
      }
      while (await drain() === 20 && !stopped);
    } catch (error) {
      console.error('Email worker error', error.code || error.message);
    } finally {
      running = false;
    }
  }
  const timer = mail?.enabled ? setInterval(tick, intervalMs) : null;
  timer?.unref?.();
  return {
    kick() { if (mail?.enabled) setImmediate(tick); },
    tick,
    stop() { stopped = true; if (timer) clearInterval(timer); },
  };
}
