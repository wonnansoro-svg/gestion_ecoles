import { Mail, MessageCircle, MessageSquare, Phone, Send } from 'lucide-react';
import React, { useState } from 'react';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { Language, NotificationLog, Role, Student } from '../../types';
import { schoolAccounts, formatMoney } from '../../utils/finance';
import { newId, pick, studentName } from '../../utils/roles';
import { studentMatchesQuery } from '../../utils/studentSearch';
import { StudentSearchInput } from '../StudentSearchInput';
import { Badge, Card, ClassSelect, Field, inputCls, PageHeader } from '../ui';

export const CHANNEL_LABELS: Record<NotificationLog['channel'], { fr: string; en: string }> = {
  app: { fr: 'Espace parent', en: 'Parent space' },
  sms: { fr: 'SMS', en: 'SMS' },
  whatsapp: { fr: 'WhatsApp', en: 'WhatsApp' },
  call: { fr: 'Appel', en: 'Call' },
  email: { fr: 'E-mail', en: 'E-mail' },
  push: { fr: 'Notification', en: 'Notification' },
};

/** Ivorian numbers have 10 digits; WhatsApp needs the country code. */
export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '').replace(/^00/, '');
  return digits.length === 10 ? `225${digits}` : digits;
}

export const contactHref = (channel: 'sms' | 'whatsapp' | 'call' | 'email', s: Student, subject: string, body: string) => {
  const phone = s.parentPhone.replace(/[^\d+]/g, '');
  switch (channel) {
    case 'sms':
      return `sms:${phone}?body=${encodeURIComponent(body)}`;
    case 'whatsapp':
      return `https://wa.me/${whatsappNumber(s.parentPhone)}?text=${encodeURIComponent(body)}`;
    case 'call':
      return `tel:${phone}`;
    case 'email':
      return `mailto:${encodeURIComponent(s.parentEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }
};

export const ContactsView: React.FC<{ store: SchoolStore; lang: Language; role: Role; selectedClassId: string; onSelectClass: (id: string) => void; onToast: (m: string) => void }> = ({ store, lang, role, selectedClassId, onSelectClass, onToast }) => {
  const L = pick(lang);
  const { school, classes, notifications } = store.dataset;
  const finance = role === 'accountant';
  const accounts = React.useMemo(() => (finance ? schoolAccounts(store.dataset, store.archivedStudents) : null), [finance, store.dataset, store.archivedStudents]);
  const students = accounts ? [...accounts.values()].map((a) => a.student) : store.dataset.students;
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(finance);
  const [lateOnly, setLateOnly] = useState(finance);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState(finance ? L('Rappel de paiement', 'Payment reminder') : '');
  const [body, setBody] = useState(finance ? L('Bonjour, le compte de {eleve} présente un reste à payer de {reste}. Merci de passer à l’économat.', 'Hello, {eleve} has a balance of {reste}.') : '');
  const classId = all ? '' : selectedClassId;
  const visible = students
    .filter((s) => (!classId || s.classId === classId) && studentMatchesQuery(s, search) && (!lateOnly || !accounts || (accounts.get(s.id)?.balance ?? 0) > 0))
    .sort((a, b) => studentName(a).localeCompare(studentName(b), 'fr'));
  const targets = visible.filter((s) => selected.has(s.id));
  const fill = (text: string, s: Student) =>
    text.replaceAll('{eleve}', studentName(s)).replaceAll('{parent}', s.parentName).replaceAll('{classe}', classes.find((c) => c.id === s.classId)?.name ?? s.className ?? '').replaceAll('{reste}', formatMoney(accounts?.get(s.id)?.balance ?? 0, school.currency));
  const log = (s: Student, channel: NotificationLog['channel']): NotificationLog => ({
    id: newId('ntf'), ownerId: school.ownerId, schoolId: school.id, studentId: s.id, parentEmail: s.parentEmail, channel,
    recipient: (channel === 'email' ? s.parentEmail : s.parentPhone) || studentName(s),
    subject: subject.trim() || L('Contact avec le parent', 'Contact'), body: fill(body.trim(), s) || L('Appel téléphonique', 'Phone call'), status: 'sent', createdAt: new Date().toISOString(),
  });
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (targets.length === 0) return;
    if (await store.addNotifications(...targets.map((s) => log(s, 'app')))) {
      onToast(L(`Message publié dans ${targets.length} espace(s) parent`, `Sent to ${targets.length} parent space(s)`));
      setSelected(new Set());
    }
  };
  const allChecked = visible.length > 0 && visible.every((s) => selected.has(s.id));
  const iconCls = 'min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-primary-50 hover:border-primary-400';

  return (
    <div className="space-y-6">
      <PageHeader title={finance ? L('Relances des parents', 'Payment reminders') : L('Contacter les parents', 'Contact parents')} subtitle={L('Un message publié arrive dans l’espace du parent. SMS, WhatsApp et appel s’ouvrent sur votre propre appareil.', 'Posted messages reach the parent space; SMS, WhatsApp and calls open on your device.')}>
        <StudentSearchInput value={search} onChange={setSearch} placeholder={L('Nom ou matricule…', 'Name or ID…')} />
        <ClassSelect classes={classes} value={classId} all={L('Toutes les classes', 'All classes')} onChange={(id) => { setAll(!id); if (id) onSelectClass(id); }} />
      </PageHeader>
      <div className="grid lg:grid-cols-[1fr_22rem] gap-6 items-start">
        <Card
          title={<label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-primary-600" checked={allChecked} onChange={() => setSelected(allChecked ? new Set() : new Set(visible.map((s) => s.id)))} />{visible.length} {L('famille(s)', 'families')}</label>}
          action={finance ? <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="h-4 w-4 accent-primary-600" checked={lateOnly} onChange={(e) => setLateOnly(e.target.checked)} />{L('Reste à payer seulement', 'With a balance only')}</label> : undefined}
        >
          <ul className="divide-y divide-slate-100 max-h-[60vh] overflow-y-auto">
            {visible.map((s) => (
              <li key={s.id} className="py-2.5 flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-3 flex-1 min-w-[14rem]">
                  <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={selected.has(s.id)} onChange={() => setSelected((x) => { const n = new Set(x); if (!n.delete(s.id)) n.add(s.id); return n; })} />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{studentName(s)} {accounts && (accounts.get(s.id)?.balance ?? 0) > 0 && <Badge tone={(accounts.get(s.id)?.overdue ?? 0) > 0 ? 'bad' : 'warn'}>{formatMoney(accounts.get(s.id)!.balance, school.currency)}</Badge>}</span>
                    <span className="text-xs text-slate-600">{classes.find((c) => c.id === s.classId)?.name} · {s.parentName || L('parent non renseigné', 'no parent name')} · {s.parentPhone || L('sans téléphone', 'no phone')}</span>
                  </span>
                </label>
                <span className="flex gap-1.5">
                  {s.parentPhone && ([['call', Phone], ['sms', MessageSquare], ['whatsapp', MessageCircle]] as const).map(([channel, Icon]) => (
                    <a key={channel} href={contactHref(channel, s, subject, fill(body, s))} target={channel === 'whatsapp' ? '_blank' : undefined} rel="noreferrer" onClick={() => store.addNotifications(log(s, channel))} className={iconCls} title={CHANNEL_LABELS[channel][lang]} aria-label={`${CHANNEL_LABELS[channel][lang]} ${s.parentName || studentName(s)}`}><Icon className="w-4 h-4" /></a>
                  ))}
                  {s.parentEmail && <a href={contactHref('email', s, subject, fill(body, s))} onClick={() => store.addNotifications(log(s, 'email'))} className={iconCls} title="E-mail" aria-label={`E-mail ${s.parentName || studentName(s)}`}><Mail className="w-4 h-4" /></a>}
                </span>
              </li>
            ))}
            {visible.length === 0 && <li className="py-6 text-center text-sm text-slate-500">{L('Personne à contacter avec ces filtres.', 'Nobody matches.')}</li>}
          </ul>
        </Card>
        <div className="space-y-6">
          <Card title={L('Message', 'Message')} hint={L('Champs disponibles : {eleve}, {parent}, {classe}', 'Fields: {eleve}, {parent}, {classe}') + (finance ? ', {reste}' : '')}>
            <form onSubmit={send} className="space-y-3">
              <Field label={L('Objet', 'Subject')}><input required maxLength={160} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={L('Réunion de parents', 'Parents meeting')} className={inputCls} /></Field>
              <Field label={L('Texte', 'Text')}><textarea required maxLength={700} rows={5} value={body} onChange={(e) => setBody(e.target.value)} className={inputCls} /></Field>
              <button type="submit" disabled={targets.length === 0} className="btn btn-primary w-full"><Send className="w-4 h-4" />{L(`Publier pour ${targets.length} famille(s)`, `Send to ${targets.length}`)}</button>
            </form>
          </Card>
          <Card title={L('Derniers contacts', 'Recent contacts')}>
            <ul className="space-y-3 max-h-80 overflow-y-auto">
              {notifications.slice(0, 40).map((n) => (
                <li key={n.id} className="text-sm">
                  <span className="flex justify-between gap-2 text-xs text-slate-500"><span>{CHANNEL_LABELS[n.channel]?.[lang] ?? n.channel}</span><span>{new Date(n.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span></span>
                  <span className="block font-semibold text-slate-900">{studentName(students.find((s) => s.id === n.studentId))}</span>
                  <span className="text-xs text-slate-600">{n.subject}</span>
                </li>
              ))}
              {notifications.length === 0 && <li className="text-sm text-slate-500">{L('Aucun contact enregistré.', 'None yet.')}</li>}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
};
