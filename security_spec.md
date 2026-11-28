# NoteNest Security Specification

## 1. Data Invariants
1. **Strict Ownership**: Every document in `/users/{userId}`, `/categories/{categoryId}`, and `/notes/{noteId}` belongs strictly to the authenticated, email-verified user (`request.auth.uid`). No cross-user reads, queries, updates, or deletes are permitted.
2. **Path & Identity Integrity**: Document IDs must pass `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, `size <= 128`). Incoming `ownerId` / `uid` must match `request.auth.uid` on create and remain immutable on update.
3. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on every create and update.
4. **Schema Completeness & Size Bounds**: Every write passes a standalone `isValid*` helper checking exact required/allowed keys (`hasAll` + `hasOnly`), exact types, and bounded string/array lengths (`checklist.size() <= 50`).
5. **Action-Based Updates**: Updates to `/notes/{noteId}` and `/categories/{categoryId}` are partitioned into explicit actions using `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Note Read/Write**: `auth: null` attempting `get`, `list`, `create`, `update`, or `delete` on `/notes/{noteId}` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: `auth: { uid: 'u1', token: { email_verified: false } }` creating a note -> `PERMISSION_DENIED`.
3. **Cross-User Note Read**: `auth: { uid: 'u2', token: { email_verified: true } }` reading `/notes/n1` owned by `u1` -> `PERMISSION_DENIED`.
4. **Blanket List Query Scraping**: `auth: { uid: 'u2', token: { email_verified: true } }` running `collection(db, 'notes')` without `where('ownerId', '==', 'u2')` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Create**: `u2` creating `/notes/n2` with `ownerId: 'u1'` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: `u1` creating or updating `/notes/n1` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Owner Reassignment on Update**: `u1` updating `/notes/n1` changing `ownerId` from `'u1'` to `'u2'` -> `PERMISSION_DENIED`.
8. **Timestamp Forgery**: `u1` creating `/notes/n1` with backdated `createdAt` or `updatedAt != request.time` -> `PERMISSION_DENIED`.
9. **ID Poisoning**: `u1` creating `/notes/bad$id..with/spaces` or >128 chars -> `PERMISSION_DENIED`.
10. **Oversized Content / Checklist Exhaustion**: `u1` submitting `content` > 20,000 chars or `checklist` with > 50 items or malformed checklist item -> `PERMISSION_DENIED`.
11. **Disallowed Color Token / Type Poisoning**: `u1` setting `color: "neon-pink"` or `isPinned: "yes"` -> `PERMISSION_DENIED`.
12. **PII / Profile Cross-Access**: `u2` reading or listing `/users/u1` -> `PERMISSION_DENIED`.
