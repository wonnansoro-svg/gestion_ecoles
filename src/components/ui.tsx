import { X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { Language, School, SchoolClass, Term } from '../types';
import { termLabel, termShort, termsOf } from '../utils/calculations';

/** Shared building blocks of the pages. */

export const inputCls =
  'min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500';

/** Form handler plus its busy flag: a second click cannot save twice, and the button shows it. */
export function useOnce(submit: (e: React.FormEvent) => Promise<unknown>) {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await submit(e);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return [run, busy] as const;
}

export const PageHeader: React.FC<{ title: string; subtitle?: string; children?: React.ReactNode }> = ({ title, subtitle, children }) => (
  <div className="no-print card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
    <div className="min-w-0">
      <h1 className="text-xl font-bold text-slate-900">{title}</h1>
      {subtitle && <p className="text-sm text-slate-600 mt-0.5">{subtitle}</p>}
    </div>
    {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
  </div>
);

export const Card: React.FC<{ title?: React.ReactNode; hint?: string; action?: React.ReactNode; className?: string; children: React.ReactNode }> = ({
  title,
  hint,
  action,
  className = '',
  children,
}) => (
  <section className={`card p-5 ${className}`}>
    {(title || action) && (
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          {title && <h2 className="text-base font-bold text-slate-900">{title}</h2>}
          {hint && <p className="text-xs text-slate-500 mt-0.5">{hint}</p>}
        </div>
        {action}
      </div>
    )}
    {children}
  </section>
);

export const Field: React.FC<{ label: string; hint?: string; className?: string; children: React.ReactNode }> = ({ label, hint, className = '', children }) => (
  <label className={`block ${className}`}>
    <span className="block text-xs font-semibold text-slate-700 mb-1">{label}</span>
    {children}
    {hint && <span className="block text-xs text-slate-500 mt-1">{hint}</span>}
  </label>
);

export const Empty: React.FC<{ icon?: React.ReactNode; title: string; text?: string; children?: React.ReactNode }> = ({ icon, title, text, children }) => (
  <div className="card p-10 text-center space-y-3">
    {icon && <span className="mx-auto w-14 h-14 rounded-2xl bg-accent-100 text-accent-800 flex items-center justify-center">{icon}</span>}
    <h2 className="text-lg font-bold text-slate-900">{title}</h2>
    {text && <p className="text-sm text-slate-600 max-w-md mx-auto">{text}</p>}
    {children}
  </div>
);

export const StatTile: React.FC<{ label: string; value: React.ReactNode; detail?: React.ReactNode; icon?: React.ReactNode }> = ({ label, value, detail, icon }) => (
  <div className="card p-5 flex items-start justify-between gap-3">
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="text-2xl font-bold text-slate-900 mt-1 break-words">{value}</p>
      {detail && <p className="text-xs text-slate-500 mt-1">{detail}</p>}
    </div>
    {icon && <span className="p-2.5 rounded-lg bg-primary-50 text-primary-700 shrink-0">{icon}</span>}
  </div>
);

/** Horizontal bars of one measure: one hue, value written beside each bar. */
export const BarList: React.FC<{ items: { label: string; value: number; display: string; title?: string }[]; max?: number; empty?: string }> = ({
  items,
  max,
  empty = 'Aucune donnée pour le moment.',
}) => {
  if (items.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;
  const top = Math.max(max ?? 0, ...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.label} title={i.title ?? `${i.label} : ${i.display}`}>
          <div className="flex justify-between gap-3 text-xs mb-1">
            <span className="font-medium text-slate-700 truncate">{i.label}</span>
            <span className="text-slate-900 font-semibold tabular-nums whitespace-nowrap">{i.display}</span>
          </div>
          <div className="h-2.5 bg-slate-100 rounded-r overflow-hidden">
            <div className="h-full bg-primary-600 rounded-r" style={{ width: `${Math.max(0, (i.value / top) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
};

export const Tabs = <T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) => (
  <div className="no-print flex gap-1 border-b border-slate-200 overflow-x-auto" role="tablist">
    {tabs.map((t) => (
      <button
        key={t.id}
        type="button"
        role="tab"
        aria-selected={value === t.id}
        onClick={() => onChange(t.id)}
        className={`min-h-[42px] px-4 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition ${
          value === t.id ? 'border-accent-500 text-primary-800' : 'border-transparent text-slate-600 hover:text-slate-900'
        }`}
      >
        {t.label}
      </button>
    ))}
  </div>
);

export const TermTabs: React.FC<{ school: School; value: Term; onChange: (t: Term) => void; lang: Language }> = ({ school, value, onChange, lang }) => (
  <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg" role="group" aria-label={lang === 'fr' ? 'Période' : 'Term'}>
    {termsOf(school).map((term) => (
      <button
        key={term}
        type="button"
        onClick={() => onChange(term)}
        aria-pressed={value === term}
        title={termLabel(school, term, lang)}
        className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition ${
          value === term ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        {termShort(school, term)}
      </button>
    ))}
  </div>
);

export const ClassSelect: React.FC<{ classes: SchoolClass[]; value: string; onChange: (id: string) => void; all?: string }> = ({ classes, value, onChange, all }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Classe" className={`${inputCls} !w-auto font-medium`}>
    {all !== undefined && <option value="">{all}</option>}
    {classes.map((c) => (
      <option key={c.id} value={c.id}>
        {c.name}
      </option>
    ))}
  </select>
);

const TONES = {
  good: 'bg-primary-50 text-primary-800 ring-primary-200',
  warn: 'bg-amber-50 text-amber-800 ring-amber-200',
  bad: 'bg-red-50 text-red-700 ring-red-200',
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
};
export const Badge: React.FC<{ tone?: keyof typeof TONES; children: React.ReactNode }> = ({ tone = 'neutral', children }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 whitespace-nowrap ${TONES[tone]}`}>{children}</span>
);

export const Modal: React.FC<{ title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }> = ({ title, onClose, wide, children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // Native dialog: focus trap, Escape and focus return come with it.
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      aria-label={title}
      className={`m-auto w-[calc(100%-2rem)] ${wide ? 'max-w-4xl' : 'max-w-lg'} rounded-2xl p-0 shadow-2xl backdrop:bg-primary-950/50`}
    >
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button type="button" onClick={() => ref.current?.close()} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Fermer">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
};

export const thCls = 'py-2.5 px-3 text-xs font-semibold text-slate-600 whitespace-nowrap';
export const tdCls = 'py-2.5 px-3 align-middle';
export const Table: React.FC<{ head: React.ReactNode; children: React.ReactNode }> = ({ head, children }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-left border-collapse text-sm">
      <thead>
        <tr className="bg-slate-50 border-b border-slate-200">{head}</tr>
      </thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
  </div>
);
