// Verification specification for REVINSURE CRM Firestore Rules ("Dirty Dozen" adversarial payloads)
export const DIRTY_DOZEN_CASES = [
  { name: 'Unauthenticated read on /leads/lead-1', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email write on /leads/lead-1', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-advisor get on unassigned lead', expected: 'PERMISSION_DENIED' },
  { name: 'Unfiltered collection list by non-admin advisor', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field isVerifiedAdmin injected on lead create', expected: 'PERMISSION_DENIED' },
  { name: 'Self-assigned admin role on /advisors/{uid}', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid ID with special characters on /leads/bad$id', expected: 'PERMISSION_DENIED' },
  { name: 'Client-forged createdAt timestamp on lead create', expected: 'PERMISSION_DENIED' },
  { name: 'Immutable createdByUid modified on lead update', expected: 'PERMISSION_DENIED' },
  { name: 'Orphaned activity write on missing parent lead', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin update on terminal issued lead', expected: 'PERMISSION_DENIED' },
  { name: 'String length >100 chars on fullName field', expected: 'PERMISSION_DENIED' },
  { name: 'Exceeding 10 items in lead.tagIds array', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid color enum on /lead_tags/{tagId} create', expected: 'PERMISSION_DENIED' },
] as const;
