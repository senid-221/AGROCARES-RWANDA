import { Pool, type QueryResultRow } from "pg";
import type {
  AdminRecord,
  ConfidenceLabel,
  DiagnosisStatus,
  DomainKind,
  FarmerProfile,
  FarmerType,
  SavedCase,
  SeverityLevel,
} from "../../src/types";

export const PRIMARY_ADMIN_EMAIL = "terangaeats221@gmail.com";

export class DatabaseConfigurationError extends Error {
  status: number;
  code: string;

  constructor(message: string) {
    super(message);
    this.name = "DatabaseConfigurationError";
    this.status = 503;
    this.code = "DATABASE_NOT_CONFIGURED";
  }
}

export function getNeonDatabaseUrl(): string {
  const url =
    process.env.DATABASE_URL?.trim() ||
    process.env.NEON_DATABASE_URL?.trim() ||
    "";
  return url;
}

export function isNeonDatabaseConfigured(): boolean {
  return Boolean(getNeonDatabaseUrl());
}

let pool: Pool | null = null;
let poolConnectionString = "";
let schemaReadyPromise: Promise<void> | null = null;

function shouldDisableSsl(connectionString: string): boolean {
  const lower = connectionString.toLowerCase();
  if (lower.includes("sslmode=disable")) return true;
  if (
    (lower.includes("localhost") || lower.includes("127.0.0.1")) &&
    !lower.includes("sslmode=require")
  ) {
    return true;
  }
  return false;
}

function getPool(): Pool {
  const connectionString = getNeonDatabaseUrl();
  if (!connectionString) {
    throw new DatabaseConfigurationError(
      "Neon database is not configured yet. Please add DATABASE_URL in Settings > Secrets."
    );
  }

  if (!pool || poolConnectionString !== connectionString) {
    if (pool) {
      void pool.end().catch(() => undefined);
    }
    poolConnectionString = connectionString;
    schemaReadyPromise = null;
    pool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: shouldDisableSsl(connectionString)
        ? undefined
        : { rejectUnauthorized: false },
    });
    pool.on("error", (err) => {
      console.error("Neon pool error:", err.message);
    });
  }

  return pool;
}

async function ensureSchema(): Promise<Pool> {
  const db = getPool();
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS users (
          uid TEXT PRIMARY KEY,
          email TEXT NOT NULL DEFAULT '',
          display_name TEXT NOT NULL,
          farmer_type TEXT NOT NULL DEFAULT 'both' CHECK (farmer_type IN ('crop', 'animal', 'both')),
          district TEXT NOT NULL DEFAULT '',
          role TEXT NOT NULL DEFAULT 'farmer',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await db.query(`
        CREATE TABLE IF NOT EXISTS admins (
          uid TEXT PRIMARY KEY,
          email TEXT NOT NULL,
          added_by TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await db.query(`
        CREATE TABLE IF NOT EXISTS diagnoses (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL,
          owner_name TEXT NOT NULL DEFAULT 'Farmer',
          domain TEXT NOT NULL CHECK (domain IN ('crop', 'animal')),
          subject_type TEXT NOT NULL,
          symptoms JSONB NOT NULL DEFAULT '[]'::jsonb,
          notes TEXT NOT NULL DEFAULT '',
          condition_name TEXT NOT NULL,
          scientific_name TEXT NOT NULL DEFAULT '',
          severity TEXT NOT NULL CHECK (severity IN ('low', 'moderate', 'urgent')),
          confidence_label TEXT NOT NULL,
          plain_summary TEXT NOT NULL DEFAULT '',
          immediate_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
          medicine_and_treatment JSONB NOT NULL DEFAULT '[]'::jsonb,
          isolation_and_prevention JSONB NOT NULL DEFAULT '[]'::jsonb,
          when_to_seek_help TEXT NOT NULL DEFAULT '',
          spoken_script TEXT NOT NULL DEFAULT '',
          has_photo BOOLEAN NOT NULL DEFAULT FALSE,
          status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed')),
          admin_note TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await db.query(`
        CREATE INDEX IF NOT EXISTS idx_diagnoses_owner_created
        ON diagnoses (owner_id, created_at DESC);
      `);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }

  await schemaReadyPromise;
  return db;
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string" && val.trim()) return val;
  return new Date().toISOString();
}

function asStringArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.filter((item): item is string => typeof item === "string");
  }
  return [];
}

function mapUserRow(row: QueryResultRow): FarmerProfile {
  const rawType = String(row.farmer_type || "both");
  const farmerType: FarmerType =
    rawType === "crop" || rawType === "animal" || rawType === "both"
      ? rawType
      : "both";
  return {
    uid: String(row.uid),
    displayName: String(row.display_name || "Umuhinzi"),
    farmerType,
    district: String(row.district || ""),
    role: "farmer",
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

function mapDiagnosisRow(row: QueryResultRow): SavedCase {
  const rawDomain = String(row.domain || "crop");
  const domain: DomainKind = rawDomain === "animal" ? "animal" : "crop";
  const rawSeverity = String(row.severity || "moderate");
  const severity: SeverityLevel =
    rawSeverity === "urgent" || rawSeverity === "moderate" || rawSeverity === "low"
      ? rawSeverity
      : "moderate";
  const rawConfidence = String(row.confidence_label || "Likely Match");
  const confidenceLabel: ConfidenceLabel =
    rawConfidence === "High Match" ||
    rawConfidence === "Likely Match" ||
    rawConfidence === "Possible Match"
      ? rawConfidence
      : "Likely Match";
  const rawStatus = String(row.status || "open");
  const status: DiagnosisStatus = rawStatus === "reviewed" ? "reviewed" : "open";

  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    ownerName: String(row.owner_name || "Farmer"),
    domain,
    subjectType: String(row.subject_type || "Crop plant"),
    symptoms: asStringArray(row.symptoms),
    notes: row.notes ? String(row.notes) : "",
    conditionName: String(row.condition_name || "Field Assessment"),
    scientificName: String(row.scientific_name || ""),
    severity,
    confidenceLabel,
    plainSummary: String(row.plain_summary || ""),
    immediateActions: asStringArray(row.immediate_actions),
    medicineAndTreatment: asStringArray(row.medicine_and_treatment),
    isolationAndPrevention: asStringArray(row.isolation_and_prevention),
    whenToSeekHelp: String(row.when_to_seek_help || ""),
    spokenScript: String(row.spoken_script || ""),
    hasPhoto: Boolean(row.has_photo),
    status,
    adminNote: row.admin_note ? String(row.admin_note) : "",
    createdAt: toIsoString(row.created_at),
  };
}

export async function isUserAdmin(
  uid: string,
  email: string,
  emailVerified: boolean
): Promise<boolean> {
  if (
    emailVerified &&
    email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }

  if (!isNeonDatabaseConfigured()) {
    return false;
  }

  const db = await ensureSchema();
  const cleanUid = uid.trim();
  const cleanEmail = email.trim().toLowerCase();

  const result = await db.query(
    `SELECT uid FROM admins WHERE uid = $1 OR ($2 <> '' AND LOWER(email) = $2) LIMIT 1`,
    [cleanUid, emailVerified ? cleanEmail : ""]
  );
  return result.rows.length > 0;
}

export async function getFarmerProfileByUid(
  uid: string
): Promise<FarmerProfile | null> {
  const db = await ensureSchema();
  const result = await db.query(
    `SELECT uid, display_name, farmer_type, district, role, created_at, updated_at
     FROM users
     WHERE uid = $1
     LIMIT 1`,
    [uid.trim()]
  );
  if (result.rows.length === 0) return null;
  return mapUserRow(result.rows[0]);
}

export async function upsertFarmerProfileRecord(input: {
  uid: string;
  email: string;
  displayName: string;
  farmerType: FarmerType;
  district: string;
}): Promise<FarmerProfile> {
  const db = await ensureSchema();
  const cleanDisplayName = input.displayName.trim().slice(0, 100) || "Umuhinzi";
  const cleanDistrict = input.district.trim().slice(0, 80);
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 200);
  const farmerType: FarmerType =
    input.farmerType === "crop" ||
    input.farmerType === "animal" ||
    input.farmerType === "both"
      ? input.farmerType
      : "both";

  const result = await db.query(
    `INSERT INTO users (uid, email, display_name, farmer_type, district, role, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'farmer', NOW(), NOW())
     ON CONFLICT (uid) DO UPDATE
     SET email = EXCLUDED.email,
         display_name = EXCLUDED.display_name,
         farmer_type = EXCLUDED.farmer_type,
         district = EXCLUDED.district,
         updated_at = NOW()
     RETURNING uid, display_name, farmer_type, district, role, created_at, updated_at`,
    [input.uid.trim(), cleanEmail, cleanDisplayName, farmerType, cleanDistrict]
  );

  return mapUserRow(result.rows[0]);
}

export async function saveDiagnosisRecord(input: {
  id: string;
  ownerId: string;
  ownerName: string;
  domain: DomainKind;
  subjectType: string;
  symptoms: string[];
  notes?: string;
  conditionName: string;
  scientificName: string;
  severity: SeverityLevel;
  confidenceLabel: ConfidenceLabel;
  plainSummary: string;
  immediateActions: string[];
  medicineAndTreatment?: string[];
  isolationAndPrevention: string[];
  whenToSeekHelp: string;
  spokenScript: string;
  hasPhoto: boolean;
  createdAt?: string;
}): Promise<SavedCase> {
  const db = await ensureSchema();
  const createdAt =
    input.createdAt && !Number.isNaN(Date.parse(input.createdAt))
      ? new Date(input.createdAt).toISOString()
      : new Date().toISOString();

  const result = await db.query(
    `INSERT INTO diagnoses (
       id, owner_id, owner_name, domain, subject_type, symptoms, notes,
       condition_name, scientific_name, severity, confidence_label, plain_summary,
       immediate_actions, medicine_and_treatment, isolation_and_prevention,
       when_to_seek_help, spoken_script, has_photo, status, admin_note,
       created_at, updated_at
     )
     VALUES (
       $1, $2, $3, $4, $5, $6::jsonb, $7,
       $8, $9, $10, $11, $12,
       $13::jsonb, $14::jsonb, $15::jsonb,
       $16, $17, $18, 'open', '',
       $19::timestamptz, NOW()
     )
     ON CONFLICT (id) DO UPDATE
     SET owner_name = EXCLUDED.owner_name,
         domain = EXCLUDED.domain,
         subject_type = EXCLUDED.subject_type,
         symptoms = EXCLUDED.symptoms,
         notes = EXCLUDED.notes,
         condition_name = EXCLUDED.condition_name,
         scientific_name = EXCLUDED.scientific_name,
         severity = EXCLUDED.severity,
         confidence_label = EXCLUDED.confidence_label,
         plain_summary = EXCLUDED.plain_summary,
         immediate_actions = EXCLUDED.immediate_actions,
         medicine_and_treatment = EXCLUDED.medicine_and_treatment,
         isolation_and_prevention = EXCLUDED.isolation_and_prevention,
         when_to_seek_help = EXCLUDED.when_to_seek_help,
         spoken_script = EXCLUDED.spoken_script,
         has_photo = EXCLUDED.has_photo,
         updated_at = NOW()
     WHERE diagnoses.owner_id = EXCLUDED.owner_id
     RETURNING *`,
    [
      input.id.trim().slice(0, 120),
      input.ownerId.trim(),
      input.ownerName.trim().slice(0, 100) || "Farmer",
      input.domain === "animal" ? "animal" : "crop",
      input.subjectType.trim().slice(0, 100) || "Crop plant",
      JSON.stringify(input.symptoms.slice(0, 20)),
      (input.notes || "").trim().slice(0, 500),
      input.conditionName.trim().slice(0, 200),
      input.scientificName.trim().slice(0, 200),
      input.severity,
      input.confidenceLabel,
      input.plainSummary,
      JSON.stringify(input.immediateActions.slice(0, 8)),
      JSON.stringify((input.medicineAndTreatment || []).slice(0, 6)),
      JSON.stringify(input.isolationAndPrevention.slice(0, 6)),
      input.whenToSeekHelp,
      input.spokenScript,
      Boolean(input.hasPhoto),
      createdAt,
    ]
  );

  if (result.rows.length === 0) {
    throw new Error("Could not save diagnosis for this account.");
  }

  return mapDiagnosisRow(result.rows[0]);
}

export async function listFarmerDiagnoses(ownerId: string): Promise<SavedCase[]> {
  const db = await ensureSchema();
  const result = await db.query(
    `SELECT * FROM diagnoses WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 80`,
    [ownerId.trim()]
  );
  return result.rows.map(mapDiagnosisRow);
}

export async function deleteDiagnosisRecord(
  id: string,
  ownerId: string
): Promise<boolean> {
  const db = await ensureSchema();
  const result = await db.query(
    `DELETE FROM diagnoses WHERE id = $1 AND owner_id = $2 RETURNING id`,
    [id.trim(), ownerId.trim()]
  );
  return result.rows.length > 0;
}

export async function listAdminDashboardData(): Promise<{
  diagnoses: SavedCase[];
  farmers: FarmerProfile[];
  admins: AdminRecord[];
}> {
  const db = await ensureSchema();
  const [diagnosesRes, farmersRes, adminsRes] = await Promise.all([
    db.query(`SELECT * FROM diagnoses ORDER BY created_at DESC LIMIT 150`),
    db.query(
      `SELECT uid, display_name, farmer_type, district, role, created_at, updated_at
       FROM users
       ORDER BY created_at DESC
       LIMIT 150`
    ),
    db.query(
      `SELECT uid, email, added_by, created_at FROM admins ORDER BY created_at DESC`
    ),
  ]);

  return {
    diagnoses: diagnosesRes.rows.map(mapDiagnosisRow),
    farmers: farmersRes.rows.map(mapUserRow),
    admins: adminsRes.rows.map((row) => ({
      uid: String(row.uid),
      email: String(row.email),
      addedBy: String(row.added_by || ""),
      createdAt: toIsoString(row.created_at),
    })),
  };
}

export async function updateDiagnosisReview(
  id: string,
  status: DiagnosisStatus,
  adminNote: string
): Promise<SavedCase | null> {
  const db = await ensureSchema();
  const cleanStatus: DiagnosisStatus = status === "reviewed" ? "reviewed" : "open";
  const result = await db.query(
    `UPDATE diagnoses
     SET status = $2, admin_note = $3, updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id.trim(), cleanStatus, adminNote.trim().slice(0, 500)]
  );
  if (result.rows.length === 0) return null;
  return mapDiagnosisRow(result.rows[0]);
}

export async function addAdminRecord(input: {
  uid: string;
  email: string;
  addedBy: string;
}): Promise<AdminRecord> {
  const db = await ensureSchema();
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 200);
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Please enter a valid email address.");
  }
  const cleanUid =
    input.uid.trim().slice(0, 128) || `email:${cleanEmail}`;

  const result = await db.query(
    `INSERT INTO admins (uid, email, added_by, created_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (uid) DO UPDATE
     SET email = EXCLUDED.email,
         added_by = EXCLUDED.added_by
     RETURNING uid, email, added_by, created_at`,
    [cleanUid, cleanEmail, input.addedBy.trim().slice(0, 128)]
  );

  const row = result.rows[0];
  return {
    uid: String(row.uid),
    email: String(row.email),
    addedBy: String(row.added_by || ""),
    createdAt: toIsoString(row.created_at),
  };
}
