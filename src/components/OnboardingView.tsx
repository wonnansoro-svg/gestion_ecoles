import { ArrowRight, Building2, Check, GraduationCap, School, UserPlus } from 'lucide-react';
import { motion } from 'motion/react';
import React from 'react';
import { getTranslations } from '../i18n';
import { Language, NavTab } from '../types';

interface OnboardingViewProps {
  lang: Language;
  schoolConfigured: boolean;
  hasStudents: boolean;
  onOpen: (tab: NavTab) => void;
}

/** First-run screen shown while the school has no class yet. */
export const OnboardingView: React.FC<OnboardingViewProps> = ({ lang, schoolConfigured, hasStudents, onOpen }) => {
  const o = getTranslations(lang).onboarding;

  const steps = [
    {
      done: schoolConfigured,
      icon: <Building2 className="w-5 h-5" />,
      title: o.step1Title,
      text: o.step1Text,
      action: o.step1Action,
      tab: 'school' as NavTab,
    },
    {
      done: false,
      icon: <School className="w-5 h-5" />,
      title: o.step2Title,
      text: o.step2Text,
      action: o.step2Action,
      tab: 'school' as NavTab,
      secondary: { label: o.step2Primary, tab: 'primary' as NavTab },
    },
    {
      done: hasStudents,
      icon: <UserPlus className="w-5 h-5" />,
      title: o.step3Title,
      text: o.step3Text,
      action: null,
      tab: 'school' as NavTab,
    },
  ];

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-800 via-primary-900 to-primary-950 text-white p-8 sm:p-10 shadow-xl">
        <div className="ci-flag-stripe absolute inset-x-0 top-0 h-1.5" aria-hidden="true" />
        <div
          className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-accent-500/20 blur-3xl"
          aria-hidden="true"
        />
        <div className="absolute -left-10 -bottom-20 w-72 h-72 rounded-full bg-primary-400/20 blur-3xl" aria-hidden="true" />
        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 ring-1 ring-white/20 px-3 py-1 text-xs font-semibold text-accent-200">
            <GraduationCap className="w-4 h-4" />
            {o.badge}
          </span>
          <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight">{o.title}</h1>
          <p className="mt-3 text-primary-100 text-base leading-relaxed">{o.subtitle}</p>
        </div>
      </section>

      <ol className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {steps.map((step, i) => (
          <motion.li
            key={step.title}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 * i, duration: 0.3 }}
            className={`card card-hover p-6 flex flex-col gap-4 ${step.done ? 'ring-2 ring-primary-200' : ''}`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                  step.done ? 'bg-primary-600 text-white' : 'bg-accent-100 text-accent-800'
                }`}
              >
                {step.done ? <Check className="w-5 h-5" /> : step.icon}
              </span>
              <span className="text-xs font-bold text-slate-400 font-mono-num">
                {o.step} {i + 1}/3
              </span>
            </div>
            <div className="flex-1">
              <h2 className="text-base font-bold text-slate-900">{step.title}</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{step.text}</p>
            </div>
            {step.action && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => onOpen(step.tab)} className="btn btn-primary">
                  {step.action}
                  <ArrowRight className="w-4 h-4" />
                </button>
                {step.secondary && (
                  <button type="button" onClick={() => onOpen(step.secondary.tab)} className="btn btn-accent">
                    {step.secondary.label}
                  </button>
                )}
              </div>
            )}
          </motion.li>
        ))}
      </ol>
    </div>
  );
};
