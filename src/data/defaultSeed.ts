import {
  AttendanceRecord,
  Grade,
  NotificationLog,
  School,
  SchoolClass,
  SchoolMessage,
  Student,
  Subject,
  TuitionFee,
} from '../types';

export interface AppDataset {
  school: School;
  classes: SchoolClass[];
  subjects: Subject[];
  students: Student[];
  grades: Grade[];
  attendance: AttendanceRecord[];
  fees: TuitionFee[];
  messages: SchoolMessage[];
  notifications: NotificationLog[];
}

export function createInitialDataset(ownerId = 'local-teacher'): AppDataset {
  const schoolId = 'school-excellence-01';

  const school: School = {
    id: schoolId,
    ownerId,
    name: 'Groupe Scolaire Les Palmiers',
    country: 'Côte d’Ivoire',
    region: 'District d’Abidjan · Lagunes',
    drren: 'DREN Abidjan 1',
    ief: 'IEF Cocody-Bingerville',
    academicYear: '2026–2027',
    directorName: 'M. Kouassi Yao Bernard',
    phone: '+225 27 22 44 10 80',
    email: 'direction@lespalmiers-edu.org',
    currency: 'FCFA',
  };

  const classes: SchoolClass[] = [
    {
      id: 'cls-6a',
      ownerId,
      schoolId,
      name: '6ème A',
      level: 'Collège',
      teacherName: 'Mme Diallo Aminata',
      academicYear: '2026–2027',
    },
    {
      id: 'cls-cm2',
      ownerId,
      schoolId,
      name: 'CM2 B',
      level: 'Primaire',
      teacherName: 'M. Ndiaye Mamadou',
      academicYear: '2026–2027',
    },
  ];

  const subjects: Subject[] = [
    { id: 'sub-math-6a', ownerId, schoolId, classId: 'cls-6a', name: 'Mathématiques', coefficient: 4, scale: 20, teacherName: 'M. Bamba S.' },
    { id: 'sub-fr-6a', ownerId, schoolId, classId: 'cls-6a', name: 'Français', coefficient: 4, scale: 20, teacherName: 'Mme Diallo A.' },
    { id: 'sub-ang-6a', ownerId, schoolId, classId: 'cls-6a', name: 'Anglais', coefficient: 2, scale: 20, teacherName: 'Mrs. Mensah G.' },
    { id: 'sub-svt-6a', ownerId, schoolId, classId: 'cls-6a', name: 'SVT / Sciences', coefficient: 2, scale: 20, teacherName: 'M. Touré I.' },
    { id: 'sub-hg-6a', ownerId, schoolId, classId: 'cls-6a', name: 'Histoire-Géographie', coefficient: 2, scale: 20, teacherName: 'Mme Koné F.' },
    { id: 'sub-dic-6a', ownerId, schoolId, classId: 'cls-6a', name: 'Orthographe & Dictée', coefficient: 1, scale: 10, teacherName: 'Mme Diallo A.' },
    { id: 'sub-eps-6a', ownerId, schoolId, classId: 'cls-6a', name: 'Éducation Civique & Sport', coefficient: 1, scale: 10, teacherName: 'M. Koffi P.' },

    { id: 'sub-calc-cm2', ownerId, schoolId, classId: 'cls-cm2', name: 'Calcul & Problèmes', coefficient: 3, scale: 10, teacherName: 'M. Ndiaye M.' },
    { id: 'sub-fr-cm2', ownerId, schoolId, classId: 'cls-cm2', name: 'Rédaction & Lecture', coefficient: 3, scale: 10, teacherName: 'M. Ndiaye M.' },
    { id: 'sub-eve-cm2', ownerId, schoolId, classId: 'cls-cm2', name: 'Éveil Scientifique', coefficient: 2, scale: 10, teacherName: 'M. Ndiaye M.' },
  ];

  const students: Student[] = [
    {
      id: 'stu-1',
      ownerId,
      schoolId,
      classId: 'cls-6a',
      matricule: '2026-6A-001',
      firstName: 'Aïcha',
      lastName: 'Traoré',
      gender: 'F',
      dateOfBirth: '2014-04-12',
      parentName: 'M. Moussa Traoré',
      parentPhone: '+2250708112233',
      parentEmail: 'moussa.traore@famille.org',
      parentAccessCode: 'PAR-1001',
      className: '6ème A',
      teacherName: 'Mme Diallo Aminata',
      schoolName: school.name,
    },
    {
      id: 'stu-2',
      ownerId,
      schoolId,
      classId: 'cls-6a',
      matricule: '2026-6A-002',
      firstName: 'Kouadio',
      lastName: 'Konan',
      gender: 'M',
      dateOfBirth: '2014-09-23',
      parentName: 'Mme Akissi Konan',
      parentPhone: '+2250504223344',
      parentEmail: 'akissi.konan@famille.org',
      parentAccessCode: 'PAR-1002',
      className: '6ème A',
      teacherName: 'Mme Diallo Aminata',
      schoolName: school.name,
    },
    {
      id: 'stu-3',
      ownerId,
      schoolId,
      classId: 'cls-6a',
      matricule: '2026-6A-003',
      firstName: 'Mariam',
      lastName: 'Coulibaly',
      gender: 'F',
      dateOfBirth: '2014-01-30',
      parentName: 'M. Bakary Coulibaly',
      parentPhone: '+2250102334455',
      parentEmail: 'bakary.coulibaly@famille.org',
      parentAccessCode: 'PAR-1003',
      className: '6ème A',
      teacherName: 'Mme Diallo Aminata',
      schoolName: school.name,
    },
    {
      id: 'stu-4',
      ownerId,
      schoolId,
      classId: 'cls-6a',
      matricule: '2026-6A-004',
      firstName: 'Emmanuel',
      lastName: 'Brou',
      gender: 'M',
      dateOfBirth: '2013-11-18',
      parentName: 'Mme Clarisse Brou',
      parentPhone: '+2250709445566',
      parentEmail: 'clarisse.brou@famille.org',
      parentAccessCode: 'PAR-1004',
      className: '6ème A',
      teacherName: 'Mme Diallo Aminata',
      schoolName: school.name,
    },
    {
      id: 'stu-5',
      ownerId,
      schoolId,
      classId: 'cls-6a',
      matricule: '2026-6A-005',
      firstName: 'Fatoumata',
      lastName: 'Sangaré',
      gender: 'F',
      dateOfBirth: '2014-06-05',
      parentName: 'M. Idrissa Sangaré',
      parentPhone: '+2250544556677',
      parentEmail: 'idrissa.sangare@famille.org',
      parentAccessCode: 'PAR-1005',
      className: '6ème A',
      teacherName: 'Mme Diallo Aminata',
      schoolName: school.name,
    },
    {
      id: 'stu-6',
      ownerId,
      schoolId,
      classId: 'cls-6a',
      matricule: '2026-6A-006',
      firstName: 'Jean-Marc',
      lastName: 'Assi',
      gender: 'M',
      dateOfBirth: '2014-03-14',
      parentName: 'M. Paul Assi',
      parentPhone: '+2250777889900',
      parentEmail: 'paul.assi@famille.org',
      parentAccessCode: 'PAR-1006',
      className: '6ème A',
      teacherName: 'Mme Diallo Aminata',
      schoolName: school.name,
    },
    {
      id: 'stu-7',
      ownerId,
      schoolId,
      classId: 'cls-cm2',
      matricule: '2026-CM2-001',
      firstName: 'Chloé',
      lastName: 'Gnahoré',
      gender: 'F',
      dateOfBirth: '2015-07-08',
      parentName: 'Mme Mireille Gnahoré',
      parentPhone: '+2250141223399',
      parentEmail: 'mireille.gnahore@famille.org',
      parentAccessCode: 'PAR-2001',
      className: 'CM2 B',
      teacherName: 'M. Ndiaye Mamadou',
      schoolName: school.name,
    },
    {
      id: 'stu-8',
      ownerId,
      schoolId,
      classId: 'cls-cm2',
      matricule: '2026-CM2-002',
      firstName: 'Ousmane',
      lastName: 'Diop',
      gender: 'M',
      dateOfBirth: '2015-02-19',
      parentName: 'M. Cheikh Diop',
      parentPhone: '+2250788991122',
      parentEmail: 'cheikh.diop@famille.org',
      parentAccessCode: 'PAR-2002',
      className: 'CM2 B',
      teacherName: 'M. Ndiaye Mamadou',
      schoolName: school.name,
    },
  ];

  // Realistic grades across T1, T2, T3
  const baseScores6A: Record<string, [number[], number[], number[]]> = {
    'stu-1': [
      [17.5, 16, 15.5, 16, 15, 8.5, 9],
      [18, 16.5, 16, 17, 15.5, 9, 9.5],
      [18.5, 17, 16.5, 17.5, 16, 9, 9.5],
    ],
    'stu-2': [
      [14.5, 13.5, 14, 15, 13, 7, 8.5],
      [15, 14, 14.5, 15.5, 14, 7.5, 8.5],
      [15.5, 14.5, 15, 16, 14.5, 8, 9],
    ],
    'stu-3': [
      [12.5, 14, 13, 12, 13.5, 7.5, 8],
      [13, 14.5, 13.5, 13, 14, 8, 8],
      [14, 15, 14.5, 13.5, 14.5, 8, 8.5],
    ],
    'stu-4': [
      [9, 10.5, 9.5, 10, 8.5, 5, 7],
      [10.5, 11, 10, 11, 9.5, 5.5, 7.5],
      [11.5, 11.5, 11, 11.5, 10.5, 6, 8],
    ],
    'stu-5': [
      [15.5, 15, 16, 14.5, 15, 8, 8.5],
      [16, 15.5, 16.5, 15, 15.5, 8.5, 9],
      [16.5, 16, 17, 15.5, 16, 8.5, 9],
    ],
    'stu-6': [
      [8, 9, 8.5, 9, 8, 4.5, 6.5],
      [8.5, 9.5, 9, 9.5, 8.5, 4.5, 7],
      [9.5, 10, 9.5, 10, 9, 5, 7.5],
    ],
  };

  const subs6A = subjects.filter((s) => s.classId === 'cls-6a');
  const grades: Grade[] = [];
  const remarkMap = (score: number, scale: 10 | 20) => {
    const n20 = scale === 10 ? score * 2 : score;
    if (n20 >= 16) return 'Excellent travail';
    if (n20 >= 14) return 'Très satisfaisant';
    if (n20 >= 12) return 'Assez bon niveau';
    if (n20 >= 10) return 'Passable, peut mieux faire';
    return 'Efforts nécessaires';
  };

  Object.entries(baseScores6A).forEach(([studentId, termArrays]) => {
    const stu = students.find((s) => s.id === studentId)!;
    termArrays.forEach((scores, tIdx) => {
      const term = (tIdx + 1) as 1 | 2 | 3;
      scores.forEach((score, sIdx) => {
        const sub = subs6A[sIdx];
        grades.push({
          id: `grd-${studentId}-${sub.id}-t${term}`,
          ownerId,
          schoolId,
          classId: 'cls-6a',
          studentId,
          subjectId: sub.id,
          parentEmail: stu.parentEmail,
          term,
          score,
          scale: sub.scale,
          remark: remarkMap(score, sub.scale),
          subjectName: sub.name,
          coefficient: sub.coefficient,
        });
      });
    });
  });

  // CM2 sample grades (T1)
  const subsCM2 = subjects.filter((s) => s.classId === 'cls-cm2');
  const cm2Scores: Record<string, number[]> = {
    'stu-7': [8.5, 8, 9],
    'stu-8': [7, 7.5, 8],
  };
  Object.entries(cm2Scores).forEach(([studentId, scores]) => {
    const stu = students.find((s) => s.id === studentId)!;
    scores.forEach((score, sIdx) => {
      const sub = subsCM2[sIdx];
      grades.push({
        id: `grd-${studentId}-${sub.id}-t1`,
        ownerId,
        schoolId,
        classId: 'cls-cm2',
        studentId,
        subjectId: sub.id,
        parentEmail: stu.parentEmail,
        term: 1,
        score,
        scale: sub.scale,
        remark: remarkMap(score, sub.scale),
        subjectName: sub.name,
        coefficient: sub.coefficient,
      });
    });
  });

  const today = new Date().toISOString().slice(0, 10);
  const attendance: AttendanceRecord[] = [
    {
      id: 'att-1',
      ownerId,
      schoolId,
      classId: 'cls-6a',
      studentId: 'stu-4',
      parentEmail: 'clarisse.brou@famille.org',
      date: today,
      status: 'absent',
      reason: 'Absence non justifiée en début de matinée',
      alertSentSms: true,
      alertSentEmail: true,
    },
    {
      id: 'att-2',
      ownerId,
      schoolId,
      classId: 'cls-6a',
      studentId: 'stu-1',
      parentEmail: 'moussa.traore@famille.org',
      date: today,
      status: 'present',
      reason: '',
      alertSentSms: false,
      alertSentEmail: false,
    },
  ];

  const fees: TuitionFee[] = [
    {
      id: 'fee-1',
      ownerId,
      schoolId,
      classId: 'cls-6a',
      studentId: 'stu-1',
      parentEmail: 'moussa.traore@famille.org',
      label: 'Inscription & Scolarité Trimestre 1',
      amountDue: 150000,
      amountPaid: 150000,
      currency: 'FCFA',
      method: 'mobile_money',
      status: 'paid',
      paidAt: '2026-10-05',
      receiptNumber: 'REC-2026-001',
    },
    {
      id: 'fee-2',
      ownerId,
      schoolId,
      classId: 'cls-6a',
      studentId: 'stu-2',
      parentEmail: 'akissi.konan@famille.org',
      label: 'Scolarité Trimestre 1',
      amountDue: 150000,
      amountPaid: 100000,
      currency: 'FCFA',
      method: 'cash',
      status: 'partial',
      paidAt: '2026-10-12',
      receiptNumber: 'REC-2026-002',
    },
    {
      id: 'fee-3',
      ownerId,
      schoolId,
      classId: 'cls-6a',
      studentId: 'stu-4',
      parentEmail: 'clarisse.brou@famille.org',
      label: 'Scolarité Trimestre 1',
      amountDue: 150000,
      amountPaid: 0,
      currency: 'FCFA',
      method: 'mobile_money',
      status: 'pending',
      paidAt: '',
      receiptNumber: '',
    },
  ];

  const messages: SchoolMessage[] = [
    {
      id: 'msg-1',
      ownerId,
      schoolId,
      studentId: 'stu-1',
      parentEmail: 'moussa.traore@famille.org',
      senderUid: ownerId,
      senderName: 'Mme Diallo Aminata',
      senderRole: 'teacher',
      text: 'Bonjour M. Traoré, félicitations à Aïcha pour ses excellents résultats en Mathématiques ce trimestre.',
      createdAt: '2026-12-10T09:15:00Z',
    },
    {
      id: 'msg-2',
      ownerId,
      schoolId,
      studentId: 'stu-1',
      parentEmail: 'moussa.traore@famille.org',
      senderUid: 'parent-stu-1',
      senderName: 'M. Moussa Traoré',
      senderRole: 'parent',
      text: 'Merci beaucoup Madame Diallo pour votre suivi attentif ! Nous restons disponibles pour la remise des bulletins.',
      createdAt: '2026-12-10T14:22:00Z',
    },
  ];

  const notifications: NotificationLog[] = [
    {
      id: 'notif-1',
      ownerId,
      schoolId,
      studentId: 'stu-4',
      parentEmail: 'clarisse.brou@famille.org',
      channel: 'sms',
      recipient: '+2250709445566',
      subject: 'Alerte Absence — Emmanuel Brou',
      body: 'Groupe Scolaire Les Palmiers: Votre enfant Emmanuel Brou (6ème A) a été signalé absent ce jour.',
      status: 'sent',
      createdAt: `${today}T08:15:00Z`,
    },
  ];

  return { school, classes, subjects, students, grades, attendance, fees, messages, notifications };
}
