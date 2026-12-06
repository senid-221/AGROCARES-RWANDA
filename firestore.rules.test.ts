/**
 * Payload-First Security Test Suite for AgroCares Firestore Rules.
 * Covers all 12 Dirty Dozen adversarial payloads in security_spec.md.
 */

export interface DirtyPayloadCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: "create" | "update" | "get" | "list";
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: "PERMISSION_DENIED";
}

export const DIRTY_DOZEN_CASES: DirtyPayloadCase[] = [
  {
    id: 1,
    name: "Self-Admin Escalation on /users",
    collectionPath: "users/farmer_1",
    operation: "create",
    auth: { uid: "farmer_1", email: "f1@example.com", email_verified: true },
    payload: { uid: "farmer_1", displayName: "Kamanzi", farmerType: "crop", district: "Musanze", role: "admin" },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 2,
    name: "Non-Admin Write to /admins",
    collectionPath: "admins/farmer_1",
    operation: "create",
    auth: { uid: "farmer_1", email: "f1@example.com", email_verified: true },
    payload: { uid: "farmer_1", email: "f1@example.com", addedBy: "farmer_1" },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 3,
    name: "Unverified Email Spoofing Admin",
    collectionPath: "diagnoses",
    operation: "list",
    auth: { uid: "spoof_1", email: "terangaeats221@gmail.com", email_verified: false },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 4,
    name: "Shadow Field Injection on /users",
    collectionPath: "users/farmer_1",
    operation: "create",
    auth: { uid: "farmer_1", email: "f1@example.com", email_verified: true },
    payload: { uid: "farmer_1", displayName: "Kamanzi", farmerType: "crop", district: "Musanze", role: "farmer", isVerified: true },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 5,
    name: "PII Cross-User Read on /users/{id}/private/info",
    collectionPath: "users/farmer_2/private/info",
    operation: "get",
    auth: { uid: "farmer_1", email: "f1@example.com", email_verified: true },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 6,
    name: "Blanket User Listing by Non-Admin",
    collectionPath: "users",
    operation: "list",
    auth: { uid: "farmer_1", email: "f1@example.com", email_verified: true },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 7,
    name: "Ownership Spoofing on /diagnoses",
    collectionPath: "diagnoses/diag_1",
    operation: "create",
    auth: { uid: "farmer_1", email: "f1@example.com", email_verified: true },
    payload: { id: "diag_1", ownerId: "farmer_2", status: "open", adminNote: "" },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 8,
    name: "Client-Forged Timestamp",
    collectionPath: "diagnoses/diag_2",
    operation: "create",
    auth: { uid: "farmer_1", email: "f1@example.com", email_verified: true },
    payload: { id: "diag_2", ownerId: "farmer_1", createdAt: "2020-01-01T00:00:00Z" },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 9,
    name: "Unauthorized Status Approval by Farmer",
    collectionPath: "diagnoses/diag_3",
    operation: "create",
    auth: { uid: "farmer_1", email: "f1@example.com", email_verified: true },
    payload: { id: "diag_3", ownerId: "farmer_1", status: "reviewed", adminNote: "Approved" },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 10,
    name: "Terminal State Tampering After Admin Review",
    collectionPath: "diagnoses/diag_reviewed",
    operation: "update",
    auth: { uid: "farmer_1", email: "f1@example.com", email_verified: true },
    payload: { notes: "Modified after review" },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 11,
    name: "Path Variable ID Poisoning",
    collectionPath: `diagnoses/${"x".repeat(160)}`,
    operation: "create",
    auth: { uid: "farmer_1", email: "f1@example.com", email_verified: true },
    payload: { id: "x".repeat(160) },
    expected: "PERMISSION_DENIED",
  },
  {
    id: 12,
    name: "Array and String Size Exhaustion",
    collectionPath: "diagnoses/diag_4",
    operation: "create",
    auth: { uid: "farmer_1", email: "f1@example.com", email_verified: true },
    payload: {
      id: "diag_4",
      ownerId: "farmer_1",
      symptoms: Array.from({ length: 15 }, (_, i) => `symptom_${i}`),
      notes: "n".repeat(1200),
    },
    expected: "PERMISSION_DENIED",
  },
];
