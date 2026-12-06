import { initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import firebaseConfig from "../firebase-applet-config.json";
import type {
  AdminRecord,
  DiagnosisStatus,
  FarmerProfile,
  FarmerType,
  SavedCase,
} from "./types";

const BOOTSTRAPPED_ADMIN_EMAIL = "terangaeats221@gmail.com";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
void testConnection();

function toIsoDate(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

export async function signInWithGoogleAccount(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, "admins", user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loadFarmerProfile(uid: string): Promise<FarmerProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid || uid),
      displayName: String(data.displayName || "Farmer"),
      farmerType:
        data.farmerType === "crop" || data.farmerType === "animal" || data.farmerType === "both"
          ? data.farmerType
          : "both",
      district: String(data.district || ""),
      role: "farmer",
      createdAt: toIsoDate(data.createdAt),
      updatedAt: toIsoDate(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertFarmerProfile(
  user: User,
  input: { displayName: string; farmerType: FarmerType; district: string }
): Promise<FarmerProfile> {
  const cleanName = input.displayName.trim().slice(0, 100) || "Umuhinzi";
  const cleanDistrict = input.district.trim().slice(0, 80);
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;

  let existsAlready = false;
  try {
    const existingSnap = await getDoc(doc(db, "users", user.uid));
    existsAlready = existingSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  try {
    if (existsAlready) {
      await updateDoc(doc(db, "users", user.uid), {
        displayName: cleanName,
        farmerType: input.farmerType,
        district: cleanDistrict,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        displayName: cleanName,
        farmerType: input.farmerType,
        district: cleanDistrict,
        role: "farmer",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      userPath
    );
  }

  const email = (user.email || "no-email@agrocares.local").slice(0, 200);
  try {
    await setDoc(doc(db, "users", user.uid, "private", "info"), {
      uid: user.uid,
      email,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  return {
    uid: user.uid,
    displayName: cleanName,
    farmerType: input.farmerType,
    district: cleanDistrict,
    role: "farmer",
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeArray(arr: string[] | undefined, maxItems: number): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((item) => String(item || "").trim().slice(0, 280))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

export async function saveDiagnosisToFirestore(
  user: User,
  profile: FarmerProfile,
  entry: SavedCase,
  hasPhoto: boolean
): Promise<void> {
  const path = `diagnoses/${entry.id}`;
  try {
    await setDoc(doc(db, "diagnoses", entry.id), {
      id: entry.id,
      ownerId: user.uid,
      ownerName: profile.displayName.trim().slice(0, 100) || "Umuhinzi",
      domain: entry.domain,
      subjectType: entry.subjectType.trim().slice(0, 80) || "Crop Plant",
      symptoms: sanitizeArray(entry.symptoms, 10),
      notes: (entry.notes || "").trim().slice(0, 500),
      hasPhoto,
      conditionName: entry.conditionName.trim().slice(0, 140) || "Field Assessment",
      scientificName: (entry.scientificName || "Visual Triage").trim().slice(0, 140),
      severity: entry.severity,
      confidenceLabel: entry.confidenceLabel,
      plainSummary: entry.plainSummary.trim().slice(0, 800),
      immediateActions: sanitizeArray(entry.immediateActions, 6),
      medicineAndTreatment: sanitizeArray(entry.medicineAndTreatment, 6),
      isolationAndPrevention: sanitizeArray(entry.isolationAndPrevention, 6),
      whenToSeekHelp: (entry.whenToSeekHelp || "").trim().slice(0, 500),
      spokenScript: (entry.spokenScript || "").trim().slice(0, 1000),
      status: "open",
      adminNote: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function mapDocToSavedCase(id: string, data: Record<string, unknown>): SavedCase {
  return {
    id: String(data.id || id),
    ownerId: typeof data.ownerId === "string" ? data.ownerId : undefined,
    ownerName: typeof data.ownerName === "string" ? data.ownerName : undefined,
    createdAt: toIsoDate(data.createdAt),
    domain: data.domain === "animal" ? "animal" : "crop",
    subjectType: String(data.subjectType || "Crop Plant"),
    symptoms: Array.isArray(data.symptoms) ? data.symptoms.map(String) : [],
    notes: typeof data.notes === "string" && data.notes.length > 0 ? data.notes : undefined,
    hasPhoto: Boolean(data.hasPhoto),
    conditionName: String(data.conditionName || "Field Assessment"),
    scientificName: String(data.scientificName || "Visual Triage"),
    severity:
      data.severity === "urgent" || data.severity === "low" || data.severity === "moderate"
        ? data.severity
        : "moderate",
    confidenceLabel:
      data.confidenceLabel === "High Match" ||
      data.confidenceLabel === "Possible Match" ||
      data.confidenceLabel === "Likely Match"
        ? data.confidenceLabel
        : "Likely Match",
    plainSummary: String(data.plainSummary || ""),
    immediateActions: Array.isArray(data.immediateActions)
      ? data.immediateActions.map(String)
      : [],
    medicineAndTreatment: Array.isArray(data.medicineAndTreatment)
      ? data.medicineAndTreatment.map(String)
      : [],
    isolationAndPrevention: Array.isArray(data.isolationAndPrevention)
      ? data.isolationAndPrevention.map(String)
      : [],
    whenToSeekHelp: String(data.whenToSeekHelp || ""),
    spokenScript: String(data.spokenScript || ""),
    status: data.status === "reviewed" ? "reviewed" : "open",
    adminNote: typeof data.adminNote === "string" ? data.adminNote : "",
  };
}

export async function loadFarmerDiagnosesFromFirestore(uid: string): Promise<SavedCase[]> {
  const path = "diagnoses";
  try {
    const q = query(collection(db, path), where("ownerId", "==", uid), limit(30));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => mapDocToSavedCase(d.id, d.data()));
    return items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteDiagnosisFromFirestore(caseId: string): Promise<void> {
  const path = `diagnoses/${caseId}`;
  try {
    await deleteDoc(doc(db, "diagnoses", caseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadAdminDashboardData(): Promise<{
  diagnoses: SavedCase[];
  farmers: FarmerProfile[];
  admins: AdminRecord[];
}> {
  let diagnoses: SavedCase[] = [];
  let farmers: FarmerProfile[] = [];
  let admins: AdminRecord[] = [];

  try {
    const diagSnap = await getDocs(query(collection(db, "diagnoses"), limit(50)));
    diagnoses = diagSnap.docs
      .map((d) => mapDocToSavedCase(d.id, d.data()))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "diagnoses");
  }

  try {
    const userSnap = await getDocs(query(collection(db, "users"), limit(50)));
    farmers = userSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || "Farmer"),
          farmerType:
            data.farmerType === "crop" ||
            data.farmerType === "animal" ||
            data.farmerType === "both"
              ? data.farmerType
              : ("both" as FarmerType),
          district: String(data.district || ""),
          role: "farmer" as const,
          createdAt: toIsoDate(data.createdAt),
          updatedAt: toIsoDate(data.updatedAt),
        };
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "users");
  }

  try {
    const adminSnap = await getDocs(query(collection(db, "admins"), limit(50)));
    admins = adminSnap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        email: String(data.email || ""),
        addedBy: String(data.addedBy || ""),
        createdAt: toIsoDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "admins");
  }

  return { diagnoses, farmers, admins };
}

export async function reviewDiagnosisAsAdmin(
  diagnosisId: string,
  status: DiagnosisStatus,
  adminNote: string
): Promise<void> {
  const path = `diagnoses/${diagnosisId}`;
  try {
    await updateDoc(doc(db, "diagnoses", diagnosisId), {
      status,
      adminNote: adminNote.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addAdminRecord(
  currentAdminUid: string,
  targetUid: string,
  targetEmail: string
): Promise<void> {
  const cleanUid = targetUid.trim();
  const cleanEmail = targetEmail.trim().slice(0, 200);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
    throw new Error("Invalid User UID format.");
  }
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, "admins", cleanUid), {
      uid: cleanUid,
      email: cleanEmail,
      addedBy: currentAdminUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
