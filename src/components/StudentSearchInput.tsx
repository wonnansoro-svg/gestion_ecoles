import { Search, X } from 'lucide-react';
import React from 'react';

interface StudentSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}

/** Search box shared by every view: matches student name or matricule. */
export const StudentSearchInput: React.FC<StudentSearchInputProps> = ({
  value,
  onChange,
  placeholder,
  className = 'w-64',
}) => (
  <div className={`no-print relative ${className}`}>
    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-lg border border-slate-300 bg-white text-sm"
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700"
        aria-label="Effacer"
      >
        <X className="w-4 h-4" />
      </button>
    )}
  </div>
);
