# AgroCares Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **No Anonymous / Unverified Writes**: Every create, update, and delete operation requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Prevent Self-Assigned Roles**: On `/users/{userId}` create, `role` MUST equal `"farmer"`. A farmer can never set or elevate `role` or write to `/admins/{adminId}`.
3. **PII Isolation**: Email addresses live strictly under `/users/{userId}/private/info` and are readable only by the owning user or a verified admin.
4. **Master Gate on Subcollections & Diagnoses**: `/users/{userId}/private/{docId}` requires parent `/users/{userId}` to exist and `docId == "info"`. Creating `/diagnoses/{diagnosisId}` requires the farmer's `/users/{request.auth.uid}` profile to exist and `ownerId == request.auth.uid`.
5. **Terminal State & System/Admin Field Locking**: Farmers can only create diagnoses with `status == "open"` and `adminNote == ""`. Once `status == "reviewed"`, only an admin can edit the diagnosis record. Farmers can never modify `status` or `adminNote`.
6. **Temporal Integrity & Immutability**: `createdAt` and `updatedAt` MUST equal `request.time`; `createdAt`, `uid`, and `ownerId` are immutable after creation.
7. **Strict Key & Size Guards**: Every document enforces `keys().hasAll(...) && keys().hasOnly(...)`, path IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and all strings and arrays are strictly bounded.

## 2. The Dirty Dozen Adversarial Payloads
1. **Self-Admin Escalation**: Farmer creates `/users/{uid}` with `role: "admin"` -> `PERMISSION_DENIED`.
2. **Privilege Write to Admins**: Non-admin creates `/admins/{uid}` -> `PERMISSION_DENIED`.
3. **Email Spoofing Admin Bypass**: Token with `email: "terangaeats221@gmail.com"` and `email_verified: false` attempts admin read/write -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Create `/users/{uid}` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **PII Cross-User Read**: Farmer A attempts `get` on `/users/{farmerB}/private/info` -> `PERMISSION_DENIED`.
6. **Blanket User Listing**: Farmer attempts `list` on `/users` without owning the docs -> `PERMISSION_DENIED`.
7. **Ownership Spoofing**: Farmer A creates `/diagnoses/case_1` with `ownerId: farmerB` -> `PERMISSION_DENIED`.
8. **Client-Forged Timestamp**: Create `/diagnoses/case_1` with custom past `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
9. **Unauthorized Status Approval**: Farmer creates `/diagnoses/case_1` with `status: "reviewed"` or updates `status` -> `PERMISSION_DENIED`.
10. **Terminal State Tampering**: Farmer attempts to edit `notes` after admin marks `status: "reviewed"` -> `PERMISSION_DENIED`.
11. **ID Poisoning**: Write to `/diagnoses/` with a 200-char or invalid-character ID -> `PERMISSION_DENIED`.
12. **Array / Payload Exhaustion**: Create `/diagnoses/case_1` with `symptoms` array of 20 items or 2000-char `notes` -> `PERMISSION_DENIED`.
