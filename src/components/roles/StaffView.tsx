import { Copy, KeyRound, RefreshCw, UserCog } from 'lucide-react';
import React, { useState } from 'react';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { Language, Member, StaffRole } from '../../types';
import { isPrimaryClass } from '../../utils/primary';
import { pick, ROLE_LABELS, STAFF_ROLES } from '../../utils/roles';
import { Badge, Card, Empty, Modal, PageHeader, Table, tdCls, thCls } from '../ui';

const ROLE_TEXT: Record<StaffRole, { fr: string; en: string }> = {
  teacher: { fr: 'Saisit les notes de ses classes et matières, fait l’appel.', en: 'Enters grades and takes attendance.' },
  educator: { fr: 'Suit les absences, les permutations et contacte les parents.', en: 'Follows attendance, transfers and parents.' },
  accountant: { fr: 'Crée les lignes de recettes, encaisse, imprime les reçus et enregistre les dépenses.', en: 'Records payments and expenses, prints receipts.' },
};

const Assignments: React.FC<{ store: SchoolStore; member: Member; lang: Language; onClose: () => void; onToast: (m: string) => void }> = ({ store, member, lang, onClose, onToast }) => {
  const L = pick(lang);
  const { classes, subjects } = store.dataset;
  const [classIds, setClassIds] = useState(new Set(member.classIds));
  const [subjectIds, setSubjectIds] = useState(new Set(member.subjectIds));
  const toggle = (set: Set<string>, id: string) => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
  };
  const save = async () => {
    // The teacher's name follows the assignment on report cards.
    const newClasses = classes.filter((c) => classIds.has(c.id) && !member.classIds.includes(c.id)).map((c) => ({ ...c, teacherName: member.displayName }));
    const newSubjects = subjects
      .filter((s) => (subjectIds.has(s.id) && !member.subjectIds.includes(s.id)) || newClasses.some((c) => c.id === s.classId && isPrimaryClass(c)))
      .map((s) => ({ ...s, teacherName: member.displayName }));
    if (await store.updateMember(member.id, { classIds: [...classIds], subjectIds: [...subjectIds] }, { classes: newClasses, subjects: newSubjects })) {
      onToast(L('Affectations enregistrées', 'Assignments saved'));
      onClose();
    }
  };
  return (
    <Modal wide title={`${L('Classes et matières', 'Classes and subjects')} · ${member.displayName}`} onClose={onClose}>
      <p className="text-sm text-slate-600">
        {L('Cochez la classe entière (primaire, professeur principal) ou seulement les matières enseignées.', 'Tick a whole class, or only the subjects taught.')}
      </p>
      <div className="max-h-[55vh] overflow-y-auto space-y-3 pr-1">
        {classes.length === 0 && <p className="text-sm text-slate-500">{L('Créez d’abord vos classes.', 'Create your classes first.')}</p>}
        {classes.map((c) => (
          <fieldset key={c.id} className="rounded-xl border border-slate-200 p-3">
            <label className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={classIds.has(c.id)} onChange={() => setClassIds((s) => toggle(s, c.id))} />
              {c.name} <span className="font-normal text-slate-500">{L('toute la classe', 'whole class')}</span>
            </label>
            {!classIds.has(c.id) && !isPrimaryClass(c) && (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 pl-6">
                {subjects.filter((s) => s.classId === c.id).map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={subjectIds.has(s.id)} onChange={() => setSubjectIds((x) => toggle(x, s.id))} />
                    {s.name}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        ))}
      </div>
      <button type="button" onClick={save} className="btn btn-primary w-full">{L('Enregistrer', 'Save')}</button>
    </Modal>
  );
};

export const StaffView: React.FC<{ store: SchoolStore; lang: Language; onToast: (m: string) => void }> = ({ store, lang, onToast }) => {
  const L = pick(lang);
  const { members, accessCodes, classes, subjects } = store.dataset;
  const [editing, setEditing] = useState<Member | null>(null);

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      onToast(L('Code copié', 'Code copied'));
    } catch {
      window.prompt(L('Copiez ce code :', 'Copy this code:'), code);
    }
  };
  const describe = (m: Member) => {
    const whole = classes.filter((c) => m.classIds.includes(c.id)).map((c) => c.name);
    const taught = subjects
      .filter((s) => m.subjectIds.includes(s.id) && !m.classIds.includes(s.classId))
      .map((s) => `${s.name} (${classes.find((c) => c.id === s.classId)?.name ?? '?'})`);
    return [...whole, ...taught].join(', ');
  };

  return (
    <div className="space-y-6">
      <PageHeader title={L('Personnel et codes d’accès', 'Staff and access codes')} subtitle={L('Remettez à chacun le code de son profil : il crée son compte, puis choisit « J’ai un code ».', 'Give each person the code of their profile.')} />
      <div className="grid md:grid-cols-3 gap-4">
        {STAFF_ROLES.map((role) => {
          const codes = accessCodes.filter((c) => c.role === role);
          const code = codes.find((c) => c.active) ?? codes[0];
          return (
            <Card key={role} title={ROLE_LABELS[role][lang]} hint={ROLE_TEXT[role][lang]}>
              {code ? (
                <button type="button" onClick={() => copy(code.id)} title={L('Copier', 'Copy')} className="w-full flex items-center justify-between gap-2 rounded-lg bg-primary-50 px-3 py-3 font-mono-num font-semibold text-primary-900 hover:bg-primary-100">
                  <span className={code.active ? '' : 'line-through opacity-60'}>{code.id}</span>
                  <Copy className="w-4 h-4 shrink-0" />
                </button>
              ) : (
                <p className="text-sm text-slate-500">{L('Aucun code pour le moment.', 'No code yet.')}</p>
              )}
              <div className="flex flex-wrap gap-2 mt-3">
                <button
                  type="button"
                  className="btn btn-ghost !min-h-[38px] !px-3 text-xs"
                  onClick={async () => {
                    if (code && !window.confirm(L('L’ancien code ne fonctionnera plus. Le personnel déjà inscrit garde son accès. Continuer ?', 'The old code will stop working. Continue?'))) return;
                    if (await store.renewStaffCode(role, codes)) onToast(L('Nouveau code créé', 'New code created'));
                  }}
                >
                  {code ? <RefreshCw className="w-3.5 h-3.5" /> : <KeyRound className="w-3.5 h-3.5" />}
                  {code ? L('Renouveler', 'Renew') : L('Générer un code', 'Generate')}
                </button>
                {code && (
                  <button type="button" className="btn btn-ghost !min-h-[38px] !px-3 text-xs" onClick={() => store.setCodeActive(code.id, !code.active)}>
                    {code.active ? L('Désactiver', 'Disable') : L('Réactiver', 'Enable')}
                  </button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      {members.length === 0 ? (
        <Empty icon={<UserCog className="w-6 h-6" />} title={L('Personne n’a encore rejoint l’établissement', 'Nobody has joined yet')} text={L('Les comptes apparaissent ici dès qu’un code est utilisé.', 'Accounts show up here once a code is used.')} />
      ) : (
        <Card title={`${L('Comptes du personnel', 'Staff accounts')} (${members.length})`}>
          <Table head={<><th className={thCls}>{L('Nom', 'Name')}</th><th className={thCls}>{L('Profil', 'Profile')}</th><th className={thCls}>{L('Affectation', 'Assignment')}</th><th className={thCls}>{L('Accès', 'Access')}</th><th className={thCls} /></>}>
            {[...members].sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr')).map((m) => (
              <tr key={m.id}>
                <td className={tdCls}><span className="block font-semibold text-slate-900">{m.displayName}</span><span className="text-xs text-slate-500">{m.email}</span></td>
                <td className={tdCls}>{ROLE_LABELS[m.role][lang]}</td>
                <td className={`${tdCls} max-w-xs text-xs text-slate-700`}>
                  {m.role === 'teacher' ? describe(m) || <Badge tone="warn">{L('Aucune classe', 'No class')}</Badge> : L('Tout l’établissement', 'Whole school')}
                </td>
                <td className={tdCls}><Badge tone={m.status === 'active' ? 'good' : 'bad'}>{m.status === 'active' ? L('Actif', 'Active') : L('Suspendu', 'Suspended')}</Badge></td>
                <td className={`${tdCls} text-right whitespace-nowrap space-x-2`}>
                  {m.role === 'teacher' && <button type="button" onClick={() => setEditing(m)} className="btn btn-primary !min-h-[36px] !px-3 text-xs">{L('Affecter', 'Assign')}</button>}
                  <button type="button" onClick={() => store.updateMember(m.id, { status: m.status === 'active' ? 'suspended' : 'active' })} className="btn btn-ghost !min-h-[36px] !px-3 text-xs">
                    {m.status === 'active' ? L('Suspendre', 'Suspend') : L('Réactiver', 'Restore')}
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      {editing && <Assignments store={store} member={editing} lang={lang} onClose={() => setEditing(null)} onToast={onToast} />}
    </div>
  );
};
