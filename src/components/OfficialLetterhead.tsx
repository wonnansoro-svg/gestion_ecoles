import React from 'react';
import { OFFICIAL_LOGO_URLS } from '../utils/officialLogos';

interface OfficialLetterheadProps {
  /** Lines beside the Ministry logo (left). The first one is bold. */
  leftLines: React.ReactNode[];
  /** Lines beside the national coat of arms (right). The first one is bold. */
  rightLines: React.ReactNode[];
  className?: string;
}

/** Official header of printed documents: MEN logo on the left, coat of arms on the right. */
export const OfficialLetterhead: React.FC<OfficialLetterheadProps> = ({ leftLines, rightLines, className = '' }) => (
  <div className={`flex items-center justify-between gap-3 ${className}`}>
    <div className="flex items-center gap-3 min-w-0">
      <img
        src={OFFICIAL_LOGO_URLS.men}
        alt="Ministère de l'Éducation Nationale"
        className="h-14 sm:h-16 w-auto shrink-0 object-contain"
      />
      <div className="text-[11px] sm:text-xs leading-snug text-slate-700 min-w-0">
        {leftLines.map((line, index) => (
          <p key={index} className={index === 0 ? 'font-bold uppercase text-slate-900' : undefined}>
            {line}
          </p>
        ))}
      </div>
    </div>
    <div className="flex items-center gap-3 min-w-0">
      <div className="text-[11px] sm:text-xs leading-snug text-slate-700 text-right min-w-0">
        {rightLines.map((line, index) => (
          <p key={index} className={index === 0 ? 'font-bold uppercase text-slate-900' : undefined}>
            {line}
          </p>
        ))}
      </div>
      <img
        src={OFFICIAL_LOGO_URLS.arms}
        alt="Armoiries de la République de Côte d'Ivoire"
        className="h-14 sm:h-16 w-auto shrink-0 object-contain"
      />
    </div>
  </div>
);
