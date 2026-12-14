import { Download, Monitor, X } from 'lucide-react';
import React from 'react';
import { getTranslations } from '../i18n';
import { Language } from '../types';

interface WindowsInstallModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onTriggerInstall: () => Promise<boolean>;
}

export const WindowsInstallModal: React.FC<WindowsInstallModalProps> = ({
  open,
  onClose,
  lang,
  isInstallable,
  isInstalled,
  isIOS,
  onTriggerInstall,
}) => {
  if (!open) return null;
  const t = getTranslations(lang);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-primary-50 text-primary-700">
              <Monitor className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{t.windowsInstall.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5">Windows 10/11 · iPadOS · Android</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">{t.windowsInstall.subtitle}</p>

        {isInstalled ? (
          <div className="p-3.5 rounded-lg bg-primary-50 border border-primary-200 text-sm font-semibold text-primary-800">
            {t.windowsInstall.alreadyInstalled}
          </div>
        ) : isInstallable ? (
          <button
            type="button"
            onClick={async () => {
              const ok = await onTriggerInstall();
              if (ok) onClose();
            }}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 px-5 py-3 text-sm font-bold text-white hover:bg-primary-700"
          >
            <Download className="w-5 h-5" />
            {t.windowsInstall.installNow}
          </button>
        ) : isIOS ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 space-y-1.5">
            <p className="font-semibold">iPad / iPhone (Safari):</p>
            <p>1. Touchez le bouton Partager dans la barre Safari.</p>
            <p>2. Touchez « Sur l’écran d’accueil ».</p>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 space-y-2">
            <p className="font-bold text-slate-900">{t.windowsInstall.manualStepsTitle}</p>
            <p>{t.windowsInstall.step1}</p>
            <p>{t.windowsInstall.step2}</p>
            <p>{t.windowsInstall.step3}</p>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t.common.close}
          </button>
        </div>
      </div>
    </div>
  );
};
