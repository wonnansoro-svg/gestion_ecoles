import { Lock, Send } from 'lucide-react';
import { joinParts } from '../utils/exports';
import React, { useMemo, useState } from 'react';
import { AppDataset } from '../data/defaultSeed';
import { getTranslations } from '../i18n';
import { Language, Role, SchoolMessage } from '../types';
import { newId, ROLE_LABELS } from '../utils/roles';
import { studentMatchesQuery } from '../utils/studentSearch';
import { ClassSelect } from './ui';
import { StudentSearchInput } from './StudentSearchInput';

interface MessagingViewProps {
  dataset: AppDataset;
  selectedClassId: string;
  lang: Language;
  senderRole: Role;
  senderUid: string;
  senderName: string;
  fixedStudentId?: string;
  onSelectClass?: (id: string) => void;
  onSendMessage: (msg: SchoolMessage) => Promise<void>;
}

export const MessagingView: React.FC<MessagingViewProps> = ({
  dataset,
  selectedClassId,
  lang,
  senderRole,
  senderUid,
  senderName,
  fixedStudentId,
  onSelectClass,
  onSendMessage,
}) => {
  const t = getTranslations(lang);
  const students = useMemo(() => {
    if (fixedStudentId) {
      return dataset.students.filter((s) => s.id === fixedStudentId);
    }
    return dataset.students.filter((s) => s.classId === selectedClassId);
  }, [dataset.students, selectedClassId, fixedStudentId]);

  const [activeStudentId, setActiveStudentId] = useState(fixedStudentId || students[0]?.id || '');
  const currentStudent = students.find((s) => s.id === activeStudentId) ?? students[0];
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');

  const threadMessages = useMemo(() => {
    if (!currentStudent) return [];
    return dataset.messages
      .filter((m) => m.studentId === currentStudent.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [dataset.messages, currentStudent]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !currentStudent) return;
    const body = text.trim();
    setText('');

    await onSendMessage({
      id: newId('msg'),
      ownerId: dataset.school.ownerId,
      schoolId: dataset.school.id,
      studentId: currentStudent.id,
      parentEmail: currentStudent.parentEmail,
      senderUid,
      senderName,
      senderRole,
      text: body,
      createdAt: new Date().toISOString(),
    });

  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t.messages.title}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{t.messages.subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-700">
          <Lock className="w-4 h-4" />
          {lang === 'fr' ? 'Visible par l’école et la famille' : 'Seen by the school and the family'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Thread List */}
        {!fixedStudentId && (
          <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5 max-h-[520px] overflow-y-auto">
            <p className="px-2 py-1 text-xs font-semibold text-slate-500">
              {t.messages.selectConversation}
            </p>
            {onSelectClass && <ClassSelect classes={dataset.classes} value={selectedClassId} onChange={onSelectClass} />}
            <StudentSearchInput value={search} onChange={setSearch} placeholder={t.common.search} className="w-full" />
            {students.filter((st) => studentMatchesQuery(st, search)).map((st) => {
              const count = dataset.messages.filter((m) => m.studentId === st.id).length;
              const active = st.id === currentStudent?.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setActiveStudentId(st.id)}
                  className={`w-full text-left p-3 rounded-lg transition border ${
                    active
                      ? 'bg-primary-50 border-primary-200'
                      : 'bg-white border-transparent hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      {st.lastName.toUpperCase()} {st.firstName}
                    </span>
                    <span className="text-xs font-mono-num text-slate-500">{count}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {joinParts([st.matricule, st.parentName, st.parentPhone])}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Conversation */}
        <div
          className={`${
            fixedStudentId ? 'lg:col-span-3' : 'lg:col-span-2'
          } bg-white border border-slate-200 rounded-xl flex flex-col h-[520px]`}
        >
          {currentStudent ? (
            <>
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {currentStudent.lastName.toUpperCase()} {currentStudent.firstName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {t.school.parentName}: {joinParts([currentStudent.parentName, currentStudent.parentEmail]) || '—'}
                  </p>
                </div>
              </div>

              <div className="flex-1 p-5 overflow-y-auto space-y-3 bg-slate-50/50">
                {threadMessages.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-12">{t.common.noData}</p>
                ) : (
                  threadMessages.map((m) => {
                    const isMe = m.senderUid === senderUid;
                    return (
                      <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[80%] rounded-xl px-4 py-3 text-sm border ${
                            isMe
                              ? 'bg-primary-700 text-white border-primary-700 shadow-sm'
                              : 'bg-white text-slate-800 border-slate-200'
                          }`}
                        >
                          <div
                            className={`text-xs mb-1 font-medium ${
                              isMe ? 'text-primary-100' : 'text-slate-500'
                            }`}
                          >
                            {m.senderName} ·{' '}
                            {ROLE_LABELS[m.senderRole]?.[lang]}
                          </div>
                          <p className="leading-relaxed">{m.text}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleSend} className="p-3.5 border-t border-slate-200 flex gap-2.5">
                <input
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={t.messages.placeholder}
                  className="flex-1 min-h-[44px] rounded-lg border border-slate-300 px-3.5 text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-primary-600 px-5 text-sm font-semibold text-white hover:bg-primary-700"
                >
                  <Send className="w-4 h-4" />
                  {t.common.send}
                </button>
              </form>
            </>
          ) : (
            <div className="p-10 text-center text-slate-500">{t.common.noData}</div>
          )}
        </div>
      </div>
    </div>
  );
};
