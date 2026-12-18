# Karto — revised marketplace

Existing React design retained. Checkout and order status changes now require Firebase callable functions. COD only for new orders. Products are archived rather than deleted to preserve cancellation stock restoration. No automatic demo catalogue fallback. Owner access is based on an admins/{uid} document, not email.

## Setup (Node 22, Firebase CLI)
1. Verify the existing Firebase project and named database in firebase-applet-config.json, firebase.json and functions/index.js. If migrating, change all three consistently. Enable Google Authentication and Storage. Add the hosting domain to authorized domains.
2. In Firebase console, create an admins document with ID equal to the intended verified administrator's Authentication UID in the named Firestore database. Do not grant client write access. Existing owner profile roles do not grant admin privileges.
3. Run `npm install` and `npm --prefix functions install`. Run `npm run lint`, `npm run build`. The original dependency versions were retained; if registry resolution fails, resolve versions and regenerate the lockfile before deployment.
4. Run `firebase login`, then `firebase deploy --project YOUR_PROJECT_ID` from this folder. Deploy rules and functions together; old clients cannot create orders after the rules update. Cloud Functions and Storage may require Blaze billing. Run `npm run dev` for local frontend development against the configured project.
5. Use real seller/product records for production. Owner's existing explicit seed action is for test environments only. Review existing orders before enabling cancellation: legacy orders may have incorrect stock deductions. Back up data first.

## Verification status and remaining work
- Backend JS syntax and frontend TypeScript/TSX syntax checked locally; full dependency install, type checking, build, emulator and live deployment not verified because dependencies are unavailable in the environment.
- Test two simultaneous checkouts for the last unit, forged price/seller fields, direct order/stock writes, retry with same request ID, buyer cancellation and repeated cancellation, seller isolation, admin role, guest cart merge, image upload and payment UI before launch.
- Original review aggregate logic and review verification are still client-controlled; require server-side review validation before production. Original rules test file is a scenario catalogue, not an executed emulator suite.
- Online payment gateway not implemented; merchant/provider details required. Storage rules restrict upload to verified account's own path and image MIME/size, but seller approval, quotas, file scanning and orphan cleanup still need production hardening.
- Checkout receipts are stored for retry protection; configure retention and privacy policy. Existing order and product data not migrated or modified.
