import { ImagePlus, Lock, LockOpen, Save, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { Language, School, SchoolType, Term } from '../../types';
import { termLabel, termsOf } from '../../utils/calculations';
import { logoToDataUrl } from '../../utils/image';
import { SCHOOL_TYPES } from '../../utils/presets';
import { pick } from '../../utils/roles';
import { Badge, Card, Field, inputCls, PageHeader } from '../ui';

export const ProfileView: React.FC<{ store: SchoolStore; lang: Language; onToast: (m: string) => void }> = ({ store, lang, onToast }) => {
  const L = pick(lang);
  const { school } = store.dataset;
  const [form, setForm] = useState<School>(school);
  const [logoError, setLogoError] = useState('');
  const set = (patch: Partial<School>) => setForm((f) => ({ ...f, ...patch }));
  const saved = L('Enregistré', 'Saved');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (school.pastYears?.some((y) => y.year === form.academicYear.trim())) return onToast(L('Cette année est déjà clôturée.', 'This year is already closed.'));
    // Closed terms and grading are saved by their own controls: keep the live values.
    if (await store.updateSchool({ ...form, name: form.name.trim(), closedTerms: school.closedTerms, grading: school.grading, pastYears: school.pastYears, yearStartedAt: school.yearStartedAt })) onToast(saved);
  };

  const onLogo = async (file: File | undefined) => {
    if (!file) return;
    setLogoError('');
    try {
      const logo = await logoToDataUrl(file);
      set({ logo });
      if (await store.updateSchool({ ...school, logo })) onToast(L('Logo enregistré', 'Logo saved'));
    } catch (err) {
      setLogoError((err as Error).message);
    }
  };

  const closed = school.closedTerms ?? [];
  const toggleTerm = async (term: Term) => {
    const closedTerms = closed.includes(term) ? closed.filter((t) => t !== term) : [...closed, term];
    if (await store.updateSchool({ ...school, closedTerms })) onToast(saved);
  };

  const text = (key: 'name' | 'directorName' | 'schoolCode' | 'phone' | 'email' | 'address' | 'region' | 'country' | 'drren' | 'ief' | 'academicYear' | 'motto', label: string, required = false, maxLength = 100) => (
    <Field label={required ? `${label} *` : label}>
      <input required={required} maxLength={maxLength} value={form[key] ?? ''} onChange={(e) => set({ [key]: e.target.value })} className={inputCls} />
    </Field>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={L('Profil de l’établissement', 'School profile')}
        subtitle={L('Ces informations figurent sur les bulletins, les listes et les reçus.', 'Printed on report cards, lists and receipts.')}
      />
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="space-y-6">
          <Card title={L('Logo', 'Logo')}>
            <div className="flex items-center gap-4">
              <div className="w-24 h-24 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                {school.logo ? <img src={school.logo} alt={L('Logo de l’établissement', 'School logo')} className="max-w-full max-h-full object-contain" /> : <ImagePlus className="w-7 h-7 text-slate-400" />}
              </div>
              <div className="space-y-2">
                <label className="btn btn-ghost cursor-pointer has-focus-visible:ring-2 has-focus-visible:ring-accent-500">
                  {school.logo ? L('Changer', 'Change') : L('Ajouter un logo', 'Add a logo')}
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => { onLogo(e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                {school.logo && (
                  <button type="button" className="flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline" onClick={() => { set({ logo: '' }); store.updateSchool({ ...school, logo: '' }); }}>
                    <Trash2 className="w-3.5 h-3.5" /> {L('Retirer', 'Remove')}
                  </button>
                )}
              </div>
            </div>
            {logoError && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{logoError}</p>}
          </Card>
          <Card title={L('Clôture des notes', 'Close grading')} hint={L('Une période clôturée n’accepte plus aucune note.', 'A closed term accepts no more grades.')}>
            <ul className="space-y-2">
              {termsOf(school).map((term) => {
                const isClosed = closed.includes(term);
                return (
                  <li key={term} className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-800">{termLabel(school, term, lang)}</span>
                    <span className="flex items-center gap-2">
                      <Badge tone={isClosed ? 'neutral' : 'good'}>{isClosed ? L('Clôturé', 'Closed') : L('Ouvert', 'Open')}</Badge>
                      <button type="button" onClick={() => toggleTerm(term)} className="btn btn-ghost !min-h-[36px] !px-3 text-xs">
                        {isClosed ? <LockOpen className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                        {isClosed ? L('Rouvrir', 'Reopen') : L('Clôturer', 'Close')}
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
        <form onSubmit={submit} className="lg:col-span-2">
          <Card
            title={L('Informations', 'Details')}
            action={<button type="submit" className="btn btn-primary"><Save className="w-4 h-4" />{L('Enregistrer', 'Save')}</button>}
          >
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label={L('Type d’établissement', 'School type')} hint={L('Adapte les niveaux proposés et les tableaux de bord.', 'Adapts levels and dashboards.')}>
                <select value={form.type ?? 'groupe'} onChange={(e) => set({ type: e.target.value as SchoolType })} className={inputCls}>
                  {SCHOOL_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label} ({t.detail})</option>)}
                </select>
              </Field>
              {text('name', L('Nom de l’établissement', 'School name'), true, 160)}
              {text('directorName', L('Chef d’établissement', 'Head of school'), true, 120)}
              {text('schoolCode', L('Code établissement', 'School code'), false, 40)}
              {text('phone', L('Téléphone', 'Phone'), false, 40)}
              {text('email', 'E-mail', false, 160)}
              {text('address', L('Adresse', 'Address'), false, 160)}
              {text('region', L('Ville / Région', 'City / Region'))}
              {text('drren', 'DRENA', false, 120)}
              {text('ief', 'IEPP', false, 120)}
              {text('country', L('Pays', 'Country'), true)}
              {text('motto', L('Devise de l’école', 'School motto'), false, 160)}
              {text('academicYear', L('Année scolaire', 'Academic year'), true, 32)}
              <Field label={L('Monnaie', 'Currency')}>
                <select value={form.currency} onChange={(e) => set({ currency: e.target.value })} className={inputCls}>
                  {['FCFA', 'EUR', 'USD', 'MAD', 'GNF'].map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
            </div>
          </Card>
        </form>
      </div>
    </div>
  );
};
