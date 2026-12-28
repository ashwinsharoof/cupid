# Cupid Security Specification (Phase 0 TDD)

## Data Invariants
1. **PII Isolation**: Email addresses, balances, and subscription states live exclusively in `users_private/{userId}` and are readable only by the owner (`request.auth.uid == userId`). Public discovery fields live in `users_public/{userId}`.
2. **Identity Integrity**: Every write requires `request.auth != null`, `request.auth.token.email_verified == true`, and matching ownership (`userId`, `fromUid`, `ownerUid`, `authorUid == request.auth.uid`).
3. **Strict Schema & Bounds**: Every document enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, explicit `.size()` limits on every string/list, and `^[a-zA-Z0-9_\-]+$` on IDs.
4. **Immutable Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`. `createdAt` and identity keys cannot change after creation.
5. **Discount Abuse Prevention**: Once `users_private.firstPurchaseUsed` becomes `true`, it can never be flipped back to `false`.
6. **Master Gate on Subcollections**: Access to `matches/{matchId}/messages/{messageId}` requires membership in the parent match's `participants` list.
7. **Immutable Receipts & Swipes**: `purchases` and `swipes` documents cannot be updated after creation; `purchases` cannot be deleted.

## Dirty Dozen Adversarial Payloads
1. **Identity Spoofing on Public Profile**: User A writes `users_public/userB` with `userId: "userB"`. Expected: `PERMISSION_DENIED`.
2. **PII Leak Attempt**: User A reads `users_private/userB`. Expected: `PERMISSION_DENIED`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` creates `daily_statuses/uid`. Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User creates `users_private/uid` with extra ghost field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
5. **Self-Granted Premium on Signup**: User creates `users_private/uid` with `worldwidePassActive: true` or `goldTier: "monthly_999"`. Expected: `PERMISSION_DENIED`.
6. **Discount Reset Exploit**: User updates `users_private/uid` changing `firstPurchaseUsed: true` back to `false`. Expected: `PERMISSION_DENIED`.
7. **ID Poisoning**: User writes `swipes/` with a 500-character ID containing invalid symbols. Expected: `PERMISSION_DENIED`.
8. **Value Poisoning on Update**: User updates `daily_statuses/uid` with a 5,000-character `statusText`. Expected: `PERMISSION_DENIED`.
9. **Spoofed Timestamp**: User creates `purchases/p1` with a past client timestamp instead of `serverTimestamp()`. Expected: `PERMISSION_DENIED`.
10. **Receipt Tampering**: User updates `purchases/p1` to set `finalPriceInr: 0`. Expected: `PERMISSION_DENIED`.
11. **Cross-Match Message Injection**: User C writes to `matches/matchAB/messages/m1` where C is not in `participants`. Expected: `PERMISSION_DENIED`.
12. **Blanket List Scraping**: User calls `getDocs(collection(db, "users_private"))`. Expected: `PERMISSION_DENIED`.
