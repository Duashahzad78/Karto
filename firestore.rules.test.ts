/**
 * Karto Firestore Rules Security Verification Suite (Phase 0 TDD)
 * Documents and verifies all 12 Dirty Dozen adversarial payloads against firestore.rules.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  path: string;
  actor: { uid: string; email: string; email_verified: boolean };
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Privilege Escalation on Signup',
    operation: 'create',
    path: '/users/userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { uid: 'userA', displayName: 'Alice', role: 'owner' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "incoming().role == 'customer' || isAdmin()",
  },
  {
    id: 2,
    name: 'Role Self-Promotion on Update',
    operation: 'update',
    path: '/users/userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { role: 'owner' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "affectedKeys().hasOnly(['displayName', 'photoURL', 'updatedAt'])",
  },
  {
    id: 3,
    name: 'Cross-User PII Snooping',
    operation: 'get',
    path: '/users/userB/private/info',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId) || isAdmin()',
  },
  {
    id: 4,
    name: 'Shadow Ghost Field Injection on Seller',
    operation: 'create',
    path: '/sellers/userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'userA', ownerId: 'userA', storeName: 'Test', isVerified: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidSeller() data.keys().hasOnly(...)',
  },
  {
    id: 5,
    name: 'Self-Approving Seller Storefront',
    operation: 'create',
    path: '/sellers/userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'userA', ownerId: 'userA', status: 'approved' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "incoming().status == 'pending' || isAdmin()",
  },
  {
    id: 6,
    name: 'Unapproved Seller Listing Product',
    operation: 'create',
    path: '/products/prod1',
    actor: { uid: 'pendingSeller', email: 's@example.com', email_verified: true },
    payload: { id: 'prod1', sellerId: 'pendingSeller', sellerOwnerId: 'pendingSeller' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "isApprovedSellerOwner(incoming().sellerId)",
  },
  {
    id: 7,
    name: 'Product Identity Spoofing',
    operation: 'create',
    path: '/products/prod2',
    actor: { uid: 'attacker', email: 'x@example.com', email_verified: true },
    payload: { id: 'prod2', sellerId: 'seller1', sellerOwnerId: 'seller1' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.sellerOwnerId == request.auth.uid || isAdmin()',
  },
  {
    id: 8,
    name: 'Orphaned Review Write',
    operation: 'create',
    path: '/products/missing_prod/reviews/rev1',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'rev1', productId: 'missing_prod', userId: 'userA', rating: 5 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'exists(/databases/$(database)/documents/products/$(productId))',
  },
  {
    id: 9,
    name: 'Order Total Tampering After Placement',
    operation: 'update',
    path: '/orders/ord1',
    actor: { uid: 'seller1', email: 's@example.com', email_verified: true },
    payload: { total: 99999 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "affectedKeys().hasOnly(['status', 'trackingNote', 'updatedAt'])",
  },
  {
    id: 10,
    name: 'Terminal Order Mutation',
    operation: 'update',
    path: '/orders/ord_delivered',
    actor: { uid: 'seller1', email: 's@example.com', email_verified: true },
    payload: { status: 'shipped' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "!(existing().status in ['delivered', 'cancelled']) || isAdmin()",
  },
  {
    id: 11,
    name: 'ID Poisoning Attack',
    operation: 'create',
    path: '/products/invalid$id!with*badchars',
    actor: { uid: 'seller1', email: 's@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: "isValidId(productId) matching ^[a-zA-Z0-9_\\-]+$",
  },
  {
    id: 12,
    name: 'Email Spoofing Admin Bypass',
    operation: 'update',
    path: '/settings/marketplace',
    actor: { uid: 'spoof', email: 'duashahzad761@gmail.com', email_verified: false },
    payload: { commissionRate: 0 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'request.auth.token.email_verified == true inside isAdmin()',
  },
];
