/**
 * Security Rules Verification Spec for NoteNest
 * Documents the 12 adversarial payload test cases mapped to firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: 'users' | 'categories' | 'notes';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Note Access',
    collection: 'notes',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isSignedIn() rejects null request.auth.',
  },
  {
    id: 2,
    name: 'Unverified Email Write',
    collection: 'notes',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isVerified() requires request.auth.token.email_verified == true.',
  },
  {
    id: 3,
    name: 'Cross-User Note Get',
    collection: 'notes',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'existing().ownerId == request.auth.uid blocks non-owners.',
  },
  {
    id: 4,
    name: 'Unfiltered List Query',
    collection: 'notes',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    rationale: 'allow list requires resource.data.ownerId == request.auth.uid.',
  },
  {
    id: 5,
    name: 'Owner Spoofing on Create',
    collection: 'notes',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().ownerId == request.auth.uid enforced on create.',
  },
  {
    id: 6,
    name: 'Shadow Ghost Field Injection',
    collection: 'notes',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'keys().hasAll(...) && keys().hasOnly(...) rejects unexpected fields.',
  },
  {
    id: 7,
    name: 'Owner Reassignment on Update',
    collection: 'notes',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().ownerId == existing().ownerId and affectedKeys().hasOnly(...) block ownerId edits.',
  },
  {
    id: 8,
    name: 'Timestamp Forgery',
    collection: 'notes',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt == request.time && updatedAt == request.time enforced.',
  },
  {
    id: 9,
    name: 'Document ID Poisoning',
    collection: 'notes',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId(noteId) enforces regex ^[a-zA-Z0-9_-]+$ and size <= 128.',
  },
  {
    id: 10,
    name: 'Checklist & Content Exhaustion',
    collection: 'notes',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    rationale: 'content.size() <= 20000 and checklist.size() <= 50 with item schema check.',
  },
  {
    id: 11,
    name: 'Invalid Color Enum / Type Poisoning',
    collection: 'categories',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidColor() restricts color to allowed palette tokens.',
  },
  {
    id: 12,
    name: 'Cross-User Profile Read',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    rationale: 'User profile access strictly restricted to userId == request.auth.uid.',
  },
];
