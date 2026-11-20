# Security Specification: Persian Legal Terminology Cloud Sync

## 1. Data Invariants
1. A `UserProfile` at `/users/{userId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId`.
2. A `SavedTerm` at `/users/{userId}/savedTerms/{termId}` cannot exist without an existing parent `/users/{userId}` document, and `userId` in the document payload must match `request.auth.uid`.
3. An `AiAnalysis` at `/users/{userId}/aiAnalyses/{analysisId}` cannot exist without an existing parent `/users/{userId}` document, and `userId` in the document payload must match `request.auth.uid`.
4. All `createdAt` fields are immutable after creation and must equal `request.time`. All `updatedAt` fields must equal `request.time`.
5. No PII (`email`, `phone`, `address`) or RBAC privilege fields (`role`, `isAdmin`) are permitted in `/users/{userId}` or its subcollections.
6. Unverified emails (`email_verified == false`) and unauthenticated requests are rejected on all reads and writes.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-User Profile Read**: User B attempts `get` on `/users/userA`.
2. **Cross-User Subcollection List**: User B attempts `list` on `/users/userA/savedTerms`.
3. **Identity Spoofing on Profile Create**: User A attempts to create `/users/userA` with `uid: "userB"`.
4. **Shadow Field Injection**: User A attempts to create `/users/userA` with extra field `isAdmin: true`.
5. **Unverified Email Write**: User A with `email_verified: false` attempts to write `/users/userA/savedTerms/faskh`.
6. **Orphaned Subcollection Write**: User A attempts to create `/users/userA/savedTerms/faskh` before `/users/userA` exists.
7. **ID Poisoning**: User A attempts to create `/users/userA/savedTerms/bad$id..with/chars` or >128 chars.
8. **Timestamp Forgery**: User A attempts to create `/users/userA/savedTerms/faskh` with a backdated client timestamp instead of `request.time`.
9. **Immutable Field Tampering**: User A attempts to update `createdAt` or `termId` on an existing `savedTerm`.
10. **Denial-of-Wallet String Overflow**: User A attempts to write a 10,000-character `note` (> 2000 limit) to `/users/userA/savedTerms/faskh`.
11. **Unbounded Array Injection**: User A attempts to write 20 items into `examples` (> 5 limit) on `/users/userA/aiAnalyses/a1`.
12. **Type Poisoning on Update**: User A attempts to update `mastery` to `"invalid_status"` or a boolean `true` on `/users/userA/savedTerms/faskh`.
