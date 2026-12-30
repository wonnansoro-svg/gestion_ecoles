# Security Specification — EduNote Pro

> **Version 2 (accès par profil).** Les points 1, 2 et 6 de la section 1 décrivent l'ancien modèle (un seul propriétaire, parents reconnus par e-mail). Le modèle actuel est défini dans `firestore.rules`, résumé dans `README.md` et vérifié par `tests/rules/`.

## 1. Data Invariants
1. **Master Gate & Ownership**: Every `/schools/{schoolId}` document is owned by `ownerId == request.auth.uid`. Subcollections (`classes`, `subjects`, `students`, `grades`, `attendance`, `fees`, `messages`, `notifications`) enforce parent school ownership via `get(/databases/$(database)/documents/schools/$(schoolId)).data.ownerId == request.auth.uid` on writes, and validate `schoolId` matches the path parameter.
2. **PII Isolation & Parent Portal**: Parents (`request.auth.token.email_verified == true`) can ONLY read (`get` and `list`) `students`, `grades`, `attendance`, `fees`, `messages`, and `notifications` where `resource.data.parentEmail == request.auth.token.email`. Blanket reads are strictly forbidden.
3. **Immutable Fields**: `ownerId`, `schoolId`, and `createdAt` cannot be modified after creation.
4. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must equal `request.time`.
5. **Strict Key & Size Enforcement**: Every `create` checks `keys().hasAll(...)` and `keys().hasOnly(...)`; every `update` uses action branches with `affectedKeys().hasOnly(...)`; every string enforces `.size()` bounds; every ID matches `^[a-zA-Z0-9_\-]+$`.
6. **Role Integrity**: Users cannot self-assign `admin` privileges in `/users/{userId}` (`role` restricted to `'teacher'` or `'parent'`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Unauthenticated client reads `/schools/school-1/students/stu-1`.
2. **Shadow Field Injection on Create**: Teacher creates `/schools/s1` with extra `isVerifiedAdmin: true` field.
3. **ID Poisoning**: Creating `/schools/../../etc/passwd` or 500-char ID.
4. **Cross-Tenant Grade Tampering**: Authenticated user B attempts to write a grade inside School A owned by user A.
5. **Email Spoof Attack**: User with `email_verified: false` attempts to read student grades matching an admin/parent email.
6. **Blanket List Scraping**: Parent attempts `list` on `/schools/s1/students` without `parentEmail == request.auth.token.email`.
7. **Parent Score Tampering**: Parent attempts to update a document in `/schools/s1/grades/g1` to change `score` to `20`.
8. **Role Escalation**: User creates `/users/{uid}` with `role: "admin"`.
9. **Immutable Timestamp Backdating**: Client creates a grade with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **Grade Scale Overflow**: Client attempts to create a grade with `score: 25` on a `/20` scale or `score: 15` on a `/10` scale.
11. **Message Sender Spoofing**: Parent sends a message in `/schools/s1/messages/m1` with `senderRole: "teacher"` or `senderUid: "other-uid"`.
12. **Terminal Fee Reversal**: Parent attempts to modify a `"paid"` tuition fee back to `"pending"` or reduce `amountPaid`.
