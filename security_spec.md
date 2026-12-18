# Karto Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity & Role Integrity**: Users cannot self-assign `owner` or `seller` roles on `/users/{userId}` creation, nor modify their own `role` field after creation. Only verified marketplace admins (`isAdmin()`) may change roles or approve/suspend sellers.
2. **PII Isolation**: User emails, phone numbers, and street addresses live strictly in `/users/{userId}/private/info` or seller-buyer scoped `/orders/{orderId}`. No non-owner user may read another user's private info or orders.
3. **Seller Approval Gate**: Only verified admins or sellers whose `/sellers/{sellerId}` document exists with `ownerId == request.auth.uid` and `status == 'approved'` may create or edit products under that storefront.
4. **Master Gate on Subcollections**: Reviews under `/products/{productId}/reviews/{reviewId}` require the parent `/products/{productId}` document to exist.
5. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on create and update. Ownership fields (`uid`, `ownerId`, `buyerId`, `sellerId`, `sellerOwnerId`, `productId`) are immutable after creation.
6. **Terminal State Locking**: Orders in terminal states (`delivered`, `cancelled`) cannot be modified by buyers or sellers (admin override only).
7. **Strict Key & Size Enforcement**: Every document create enforces `hasAll` + `hasOnly`; every update enforces `affectedKeys().hasOnly(...)` inside an action branch wrapped by `isValid[Entity](incoming())`. Every string has explicit `.size()` bounds; every array has explicit `.size()` bounds and element type verification.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Signup**: `create /users/u1` with `{ role: "owner", ... }` -> DENIED.
2. **Role Self-Promotion on Update**: `update /users/u1` changing `{ role: "seller" }` -> DENIED.
3. **Cross-User PII Snooping**: `get /users/u2/private/info` as `u1` -> DENIED.
4. **Shadow Ghost Field Injection**: `create /sellers/s1` with extra key `{ isVerified: true }` -> DENIED.
5. **Self-Approving Seller Storefront**: `create /sellers/s1` as non-admin with `{ status: "approved" }` -> DENIED.
6. **Unapproved Seller Listing Product**: `create /products/p1` referencing a `pending` seller -> DENIED.
7. **Product Identity Spoofing**: `create /products/p1` with `sellerOwnerId: "otherUid"` -> DENIED.
8. **Orphaned Review Write**: `create /products/nonexistent/reviews/r1` -> DENIED.
9. **Order Price/Total Tampering After Placement**: Seller updating `total` or `subtotal` on `/orders/o1` -> DENIED.
10. **Terminal Order Mutation**: Seller updating status of a `delivered` order back to `shipped` -> DENIED.
11. **ID Poisoning Attack**: `create /products/../../evil$id` or 200-char ID -> DENIED.
12. **Email Spoofing Admin Bypass**: Request with `email: "duashahzad761@gmail.com"` and `email_verified: false` modifying `/settings/marketplace` -> DENIED.
