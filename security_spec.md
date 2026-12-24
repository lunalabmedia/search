# Luna Lab Search Security Specification

## 1. Data Invariants
1. **Master Parent Existence**: No document under `users/{uid}/settings/search`, `users/{uid}/searchHistory/{entryId}`, or `users/{uid}/savedAnswers/{answerId}` may be created unless `users/{uid}` exists (`parentUserExists(uid)`).
2. **Verified Admin Only**: Admin privileges require `request.auth.token.email == 'higarretthere@gmail.com'` AND `request.auth.token.email_verified == true`.
3. **Strict Plan-Switch Lock**: Non-admin users cannot set `subscriptionPlan` to `'plus'`, `'studio'`, or `'family'`, nor modify `approvalStatus`, `plusGrantedByAdmin`, or `canSwitchToPlus`. Switching to `'plus'` is only permitted when `existing().canSwitchToPlus == true` or `existing().plusGrantedByAdmin == true`.
4. **Search History Privacy Gate**: Creating a `users/{uid}/searchHistory/{entryId}` document requires both `users/{uid}/private/info.searchHistorySync == true` and `users/{uid}/services/search.syncData == true`.
5. **Exact Settings Doc ID**: `users/{uid}/settings/search` allows `get/create/update/delete` only for `docId == 'search'`; `list` is denied.
6. **Immutable Ownership & Server Timestamps**: `ownerId` must match `request.auth.uid` on create and cannot change on update. `createdAt` and `updatedAt` must match `request.time`.
7. **Legacy Isolation**: `legacyAccounts/{legacyId}` is read-only for the linked user (`resource.data.linkedUid == request.auth.uid`) and verified admin.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Self-grant admin email without `email_verified: true`. -> `PERMISSION_DENIED`
2. Self-upgrade `users/{uid}.subscriptionPlan` to `'studio'` while `canSwitchToPlus: false`. -> `PERMISSION_DENIED`
3. Self-approve `users/{uid}.approvalStatus` from `'pending'` to `'approved'`. -> `PERMISSION_DENIED`
4. Create `users/{uid}/searchHistory/x1` with shadow field `{ isAdmin: true }`. -> `PERMISSION_DENIED`
5. Create `users/{uid}/searchHistory/x2` when `searchHistorySync == false`. -> `PERMISSION_DENIED`
6. Create `users/{uid}/searchHistory/x3` when `services/search.syncData == false`. -> `PERMISSION_DENIED`
7. Create `users/{uid}/searchHistory/x4` with spoofed client timestamp `createdAt != request.time`. -> `PERMISSION_DENIED`
8. Create `users/{uid}/settings/other` (docId != `'search'`). -> `PERMISSION_DENIED`
9. Call `list` on `users/{uid}/settings`. -> `PERMISSION_DENIED`
10. Read another user's `users/{otherUid}/searchHistory` or `users/{otherUid}/private/info`. -> `PERMISSION_DENIED`
11. Write to `legacyAccounts/{legacyId}` as a non-admin user. -> `PERMISSION_DENIED`
12. Create a `savedAnswers` doc with a 2KB poisoned `answerId` or `ownerId != request.auth.uid`. -> `PERMISSION_DENIED`
