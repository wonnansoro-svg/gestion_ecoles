import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import type { SchoolStore } from '../../hooks/useSchoolStore';
import { GradingConfig, Language } from '../../types';
import { annualAverage, DEFAULT_GRADING, getAppreciation, gradingOf } from '../../utils/calculations';
import { hasPrimary } from '../../utils/presets';
import { newId, pick } from '../../utils/roles';
import { Card, Field, inputCls, PageHeader } from '../ui';

const num = (v: string) => Number(v.replace(',', '.'));

function problem(c: GradingConfig): string | null {
  const periods = c.periodMode === 'semestre' ? c.periodWeights.slice(0, 2) : c.periodWeights;
  if (periods.some((w) => !(w >= 0)) || periods.every((w) => w === 0)) return 'Le poids des périodes doit être un nombre positif, avec au moins un poids supérieur à 0.';
  if (!(c.passMark > 0 && c.passMark <= 20)) return 'La moyenne de passage doit être comprise entre 0 et 20.';
  if (c.evaluationKinds.some((k) => !k.label.trim() || !(k.weight > 0 && k.weight <= 100) || !(k.scale > 0 && k.scale <= 1000))) return 'Chaque type d’évaluation a besoin d’un nom, d’un coefficient et d’un barème supérieurs à 0.';
  if (c.appreciations.length === 0 || c.appreciations.some((a) => !a.label.trim() || !(a.min >= 0 && a.min <= 20))) return 'Chaque appréciation a besoin d’un libellé et d’un seuil entre 0 et 20.';
  if (new Set(c.appreciations.map((a) => a.min)).size !== c.appreciations.length) return 'Deux appréciations ont le même seuil.';
  if (c.scales.length === 0) return 'Indiquez au moins un barème.';
  return null;
}

export const GradingView: React.FC<{ store: SchoolStore; lang: Language; onToast: (m: string) => void }> = ({ store, lang, onToast }) => {
  const L = pick(lang);
  const { school } = store.dataset;
  const [cfg, setCfg] = useState<GradingConfig>(() => gradingOf(school));
  const [scalesText, setScalesText] = useState(() => gradingOf(school).scales.join(', '));
  const [error, setError] = useState('');
  const set = (patch: Partial<GradingConfig>) => setCfg((c) => ({ ...c, ...patch }));
  const count = cfg.periodMode === 'semestre' ? 2 : 3;
  const example = [11, 12.5, 14].slice(0, count);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const scales = [...new Set(scalesText.split(/[;,\s]+/).map(Number).filter((n) => n > 0 && n <= 1000))].sort((a, b) => a - b);
    const next: GradingConfig = { ...cfg, scales, appreciations: [...cfg.appreciations].sort((a, b) => b.min - a.min) };
    const issue = problem(next);
    setError(issue ?? '');
    if (issue) return;
    setCfg(next);
    if (await store.updateSchool({ ...school, grading: next })) onToast(L('Configuration enregistrée : toutes les moyennes sont recalculées', 'Saved: every average is recalculated'));
  };

  return (
    <form onSubmit={save} className="space-y-6">
      <PageHeader title={L('Configuration des calculs', 'Grading setup')} subtitle={L('Adaptez les moyennes aux règles de votre établissement. Les résultats se recalculent aussitôt.', 'Adapt averages to your school rules.')}>
        <button type="button" className="btn btn-ghost" onClick={() => { setCfg(DEFAULT_GRADING); setScalesText(DEFAULT_GRADING.scales.join(', ')); }}>
          <RotateCcw className="w-4 h-4" />{L('Valeurs par défaut', 'Defaults')}
        </button>
        <button type="submit" className="btn btn-primary"><Save className="w-4 h-4" />{L('Enregistrer', 'Save')}</button>
      </PageHeader>
      {error && <p role="alert" className="text-sm font-semibold text-red-700 bg-red-50 rounded-lg px-4 py-3">{error}</p>}

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <Card title={L('Périodes et moyenne annuelle', 'Terms and annual average')}>
          <div className="space-y-4">
            <Field label={L('Découpage de l’année', 'Year division')}>
              <select value={cfg.periodMode} onChange={(e) => set({ periodMode: e.target.value as GradingConfig['periodMode'] })} className={inputCls}>
                <option value="trimestre">{L('3 trimestres', '3 terms')}</option>
                <option value="semestre">{L('2 semestres', '2 semesters')}</option>
              </select>
            </Field>
            <div className="grid grid-cols-3 gap-3">
              {Array.from({ length: count }, (_, i) => (
                <Field key={i} label={`${L('Coef. période', 'Weight')} ${i + 1}`}>
                  <input type="number" min={0} max={20} step="any" value={cfg.periodWeights[i]} onChange={(e) => { const w = [...cfg.periodWeights] as GradingConfig['periodWeights']; w[i] = num(e.target.value); set({ periodWeights: w }); }} className={inputCls} />
                </Field>
              ))}
            </div>
            {count === 3 && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => set({ periodWeights: [1, 1, 1] })} className="btn btn-ghost !min-h-[36px] !px-3 text-xs">{L('Poids égaux 1-1-1', 'Equal 1-1-1')}</button>
                <button type="button" onClick={() => set({ periodWeights: [1, 2, 2] })} className="btn btn-ghost !min-h-[36px] !px-3 text-xs">1-2-2</button>
              </div>
            )}
            <p className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3">
              {L('Exemple', 'Example')} : {example.map((v) => v.toLocaleString('fr-FR')).join(' ; ')} → {L('moyenne annuelle', 'annual average')} <strong>{annualAverage([...example, null, null].slice(0, 3), cfg)?.toLocaleString('fr-FR') ?? '—'}</strong>
            </p>
          </div>
        </Card>

        <Card title={L('Règles de calcul', 'Rules')} hint={hasPrimary(school.type) ? L('Au primaire, le diviseur et la moyenne d’admission se règlent pour chaque classe, dans « École primaire ».', 'Primary: divisor and pass mark are set per class.') : undefined}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label={L('Moyenne de passage (/20)', 'Pass mark (/20)')}>
                <input type="number" min={0} max={20} step="any" value={cfg.passMark} onChange={(e) => set({ passMark: num(e.target.value) })} className={inputCls} />
              </Field>
              <Field label={L('Arrondi des moyennes', 'Rounding')}>
                <select value={cfg.decimals} onChange={(e) => set({ decimals: Number(e.target.value) as 1 | 2 })} className={inputCls}>
                  <option value={2}>0,01</option>
                  <option value={1}>0,1</option>
                </select>
              </Field>
            </div>
            <Field label={L('Matière sans note', 'Subject without a grade')}>
              <select value={cfg.missing} onChange={(e) => set({ missing: e.target.value as GradingConfig['missing'] })} className={inputCls}>
                <option value="ignore">{L('Ne compte pas dans la moyenne', 'Left out')}</option>
                <option value="zero">{L('Compte pour 0', 'Counts as 0')}</option>
              </select>
            </Field>
            <Field label={L('Barèmes proposés', 'Scales offered')} hint={L('Séparés par des virgules : 10, 20, 40…', 'Comma separated')}>
              <input value={scalesText} onChange={(e) => setScalesText(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </Card>

        <Card
          title={L('Types d’évaluation', 'Assessment types')}
          hint={L('Moyenne de la matière = somme (note × coefficient) ÷ somme des coefficients.', 'Subject average = weighted mean.')}
          action={<button type="button" className="btn btn-ghost !min-h-[36px] !px-3 text-xs" onClick={() => set({ evaluationKinds: [...cfg.evaluationKinds, { id: newId('kind'), label: '', weight: 1, scale: 20 }] })}><Plus className="w-4 h-4" />{L('Ajouter', 'Add')}</button>}
        >
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_5rem_5rem_2.5rem] gap-2 text-xs font-semibold text-slate-600"><span>{L('Nom', 'Name')}</span><span>Coef.</span><span>{L('Barème', 'Scale')}</span><span /></div>
            {cfg.evaluationKinds.map((k, i) => {
              const patch = (p: Partial<typeof k>) => set({ evaluationKinds: cfg.evaluationKinds.map((x, j) => (j === i ? { ...x, ...p } : x)) });
              return (
                <div key={k.id} className="grid grid-cols-[1fr_5rem_5rem_2.5rem] gap-2">
                  <input aria-label={L('Nom', 'Name')} value={k.label} maxLength={60} onChange={(e) => patch({ label: e.target.value })} className={inputCls} />
                  <input aria-label="Coefficient" type="number" min={0} step="any" value={k.weight} onChange={(e) => patch({ weight: num(e.target.value) })} className={inputCls} />
                  <input aria-label={L('Barème', 'Scale')} type="number" min={1} step="any" value={k.scale} onChange={(e) => patch({ scale: num(e.target.value) })} className={inputCls} />
                  <button type="button" aria-label={L('Supprimer', 'Delete')} onClick={() => set({ evaluationKinds: cfg.evaluationKinds.filter((_, j) => j !== i) })} className="rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
              );
            })}
          </div>
        </Card>

        <Card
          title={L('Appréciations', 'Remarks')}
          hint={L('Attribuées selon la moyenne sur 20.', 'Given from the average on 20.')}
          action={<button type="button" className="btn btn-ghost !min-h-[36px] !px-3 text-xs" onClick={() => set({ appreciations: [...cfg.appreciations, { min: 8, label: '' }] })}><Plus className="w-4 h-4" />{L('Ajouter', 'Add')}</button>}
        >
          <div className="space-y-2">
            <div className="grid grid-cols-[6rem_1fr_2.5rem] gap-2 text-xs font-semibold text-slate-600"><span>{L('À partir de', 'From')}</span><span>{L('Libellé', 'Label')}</span><span /></div>
            {cfg.appreciations.map((a, i) => {
              const patch = (p: Partial<typeof a>) => set({ appreciations: cfg.appreciations.map((x, j) => (j === i ? { ...x, ...p } : x)) });
              return (
                <div key={i} className="grid grid-cols-[6rem_1fr_2.5rem] gap-2">
                  <input aria-label={L('Seuil', 'Threshold')} type="number" min={0} max={20} step="any" value={a.min} onChange={(e) => patch({ min: num(e.target.value) })} className={inputCls} />
                  <input aria-label={L('Libellé', 'Label')} value={a.label} maxLength={80} onChange={(e) => patch({ label: e.target.value })} className={inputCls} />
                  <button type="button" aria-label={L('Supprimer', 'Delete')} onClick={() => set({ appreciations: cfg.appreciations.filter((_, j) => j !== i) })} className="rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
              );
            })}
            <p className="text-xs text-slate-600 pt-1">{L('Exemple', 'Example')} : 13/20 → <strong>{getAppreciation(13, cfg).fr || '—'}</strong></p>
          </div>
        </Card>
      </div>
    </form>
  );
};
