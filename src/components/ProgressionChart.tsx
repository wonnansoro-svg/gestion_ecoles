import React from 'react';
import { Language } from '../types';

interface ProgressionChartProps {
  studentName: string;
  studentTerms: [number | null, number | null, number | null];
  classTerms: [number | null, number | null, number | null];
  lang: Language;
  compact?: boolean;
}

export const ProgressionChart: React.FC<ProgressionChartProps> = ({
  studentName,
  studentTerms,
  classTerms,
  lang,
  compact = false,
}) => {
  const width = 560;
  const height = compact ? 185 : 230;
  const padLeft = 42;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const labels = lang === 'fr' ? ['Trimestre 1', 'Trimestre 2', 'Trimestre 3'] : ['Term 1', 'Term 2', 'Term 3'];

  const xFor = (idx: number) => padLeft + (idx / 2) * plotW;
  const yFor = (val: number) => padTop + plotH - (Math.max(0, Math.min(20, val)) / 20) * plotH;

  const buildPath = (vals: [number | null, number | null, number | null]) => {
    const pts: string[] = [];
    vals.forEach((v, i) => {
      if (v !== null) {
        pts.push(`${pts.length === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(v).toFixed(1)}`);
      }
    });
    return pts.join(' ');
  };

  const studentPath = buildPath(studentTerms);
  const classPath = buildPath(classTerms);
  const yTicks = [0, 5, 10, 15, 20];

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={lang === 'fr' ? 'Graphique de progression trimestrielle' : 'Term progression chart'}
      >
        {yTicks.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke={tick === 10 ? '#94A3B8' : '#E2E8F0'}
                strokeDasharray={tick === 10 ? '4 4' : undefined}
                strokeWidth={1}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[11px] font-mono-num"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {labels.map((label, idx) => (
          <text
            key={label}
            x={xFor(idx)}
            y={height - 10}
            textAnchor="middle"
            className="fill-slate-600 text-[11px] font-medium"
          >
            {label}
          </text>
        ))}

        {classPath && (
          <path
            d={classPath}
            fill="none"
            stroke="#059669"
            strokeWidth={2.2}
            strokeDasharray="6 4"
            strokeLinecap="round"
          />
        )}

        {studentPath && (
          <path
            d={studentPath}
            fill="none"
            stroke="#2563EB"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {classTerms.map((v, i) =>
          v !== null ? (
            <g key={`c-${i}`}>
              <circle cx={xFor(i)} cy={yFor(v)} r={4} fill="#FFFFFF" stroke="#059669" strokeWidth={2} />
              <text
                x={xFor(i)}
                y={yFor(v) + 15}
                textAnchor="middle"
                className="fill-primary-700 text-[10px] font-mono-num font-semibold"
              >
                {v.toFixed(1)}
              </text>
            </g>
          ) : null
        )}

        {studentTerms.map((v, i) =>
          v !== null ? (
            <g key={`s-${i}`}>
              <circle cx={xFor(i)} cy={yFor(v)} r={5} fill="#2563EB" stroke="#FFFFFF" strokeWidth={2} />
              <text
                x={xFor(i)}
                y={yFor(v) - 10}
                textAnchor="middle"
                className="fill-primary-700 text-[11px] font-mono-num font-bold"
              >
                {v.toFixed(2)}
              </text>
            </g>
          ) : null
        )}
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-5 text-xs text-slate-600">
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-4 h-0.5 bg-primary-600 rounded" />
          <span className="font-medium text-slate-800">{studentName}</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="inline-block w-4 h-0.5 border-t-2 border-dashed border-primary-600" />
          <span>{lang === 'fr' ? 'Moyenne Générale Classe' : 'Class General Average'}</span>
        </span>
        <span className="inline-flex items-center gap-2 text-slate-500">
          <span className="inline-block w-4 h-0.5 border-t border-dashed border-slate-400" />
          <span>{lang === 'fr' ? 'Seuil de passage (10/20)' : 'Pass Threshold (10/20)'}</span>
        </span>
      </div>
    </div>
  );
};
