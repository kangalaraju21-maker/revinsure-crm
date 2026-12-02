# REVINSURE CRM Security Specification

## 1. Data Invariants
1. Customer lead records (`/leads/{leadId}`) contain PII (`fullName`, `phone`, `email`) and may only be read, listed, updated, or deleted by verified CRM admins or active assigned advisors.
2. Every lead must carry server-validated timestamps (`createdAt == request.time`, `updatedAt == request.time`), immutable `createdByUid` and `createdAt`, and bounded string lengths matching `firebase-blueprint.json`.
3. Subcollection activities (`/leads/{leadId}/activities/{activityId}`) must verify that the parent `/leads/{leadId}` exists via `get()` (Master Gate) and that the caller is an admin or the lead's active assignee.
4. Advisor profiles (`/advisors/{advisorId}`) prevent privilege escalation: non-admin users cannot set `role: "admin"` or activate themselves without admin authorization.
5. Terminal lead states (`issued`, `lost`) cannot be altered by non-admin advisors once closed.
6. Custom lead tags (`/lead_tags/{tagId}`) restrict creation/updates to verified admins or active advisors, enforce allowed semantic colors, and strictly bound `leads.tagIds` arrays to `<= 10` string IDs.

## 2. Adversarial ("Dirty Dozen") Payloads Rejected by Rules
1. **Unauthenticated PII Read**: Unauthenticated `get` / `list` on `/leads/{leadId}` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Signed-in user with `email_verified: false` reading or writing `/leads` -> `PERMISSION_DENIED`.
3. **Cross-Advisor PII Scraping**: Signed-in non-admin advisor reading `/leads/{leadId}` assigned to another UID -> `PERMISSION_DENIED`.
4. **Blanket List Query**: Non-admin advisor listing `/leads` without filtering `assignedToUid == request.auth.uid` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Creating or updating a lead or tag with `{ ..., isVerifiedAdmin: true }` -> `PERMISSION_DENIED` (`hasOnly()` check).
6. **Self-Assigned Admin Escalation**: Writing `/advisors/{uid}` with `role: "admin"` as a regular user -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Creating `/leads/invalid$$id` or `/lead_tags/bad$$tag` or a 500-char document ID -> `PERMISSION_DENIED` (`isValidId()`).
8. **Client-Forged Timestamps**: Creating a lead or tag with backdated `createdAt` instead of `serverTimestamp()` -> `PERMISSION_DENIED` (`createdAt == request.time`).
9. **Immutable Owner Tampering**: Updating a lead or tag to change `createdByUid` or `createdAt` -> `PERMISSION_DENIED`.
10. **Orphaned Activity Write**: Creating `/leads/nonexistent/activities/act1` -> `PERMISSION_DENIED` (Master Gate `exists()` / `get()`).
11. **Terminal State Bypass**: Non-admin advisor updating a lead whose `existing().stage == 'issued'` -> `PERMISSION_DENIED`.
12. **Type / Size / Array Exhaustion**: Submitting >100-char `fullName`, non-enum tag color, or >10 items in `tagIds` -> `PERMISSION_DENIED`.
