export type DomainKind = "crop" | "animal";

export type SeverityLevel = "low" | "moderate" | "urgent";

export type ConfidenceLabel = "High Match" | "Likely Match" | "Possible Match";

export type TabKey = "diagnose" | "saved" | "guide";

export type FarmerType = "crop" | "animal" | "both";

export type DiagnosisStatus = "open" | "reviewed";

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

export interface FarmerProfile {
  uid: string;
  displayName: string;
  farmerType: FarmerType;
  district: string;
  role: "farmer";
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminRecord {
  uid: string;
  email: string;
  addedBy: string;
  createdAt?: string;
}

export interface SpeciesOption {
  id: string;
  label: string;
  iconKey:
    | "maize"
    | "tomato"
    | "rice"
    | "cassava"
    | "beans"
    | "cattle"
    | "goat"
    | "poultry"
    | "swine";
}

export interface SymptomOption {
  id: string;
  label: string;
  hint: string;
  iconKey:
    | "yellowLeaves"
    | "leafSpots"
    | "wilting"
    | "powdery"
    | "pestHoles"
    | "rootRot"
    | "appetiteLoss"
    | "skinLesions"
    | "limping"
    | "breathing"
    | "fever"
    | "digestive";
}

export interface DiagnosisResponse {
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
}

export interface SavedCase extends DiagnosisResponse {
  id: string;
  createdAt: string;
  domain: DomainKind;
  subjectType: string;
  symptoms: string[];
  notes?: string;
  thumbnailDataUrl?: string;
  ownerId?: string;
  ownerName?: string;
  hasPhoto?: boolean;
  status?: DiagnosisStatus;
  adminNote?: string;
}

export interface DetectionSkill {
  id: string;
  domain: DomainKind;
  speciesLabels: string[];
  titleRw: string;
  titleEn: string;
  scientificName: string;
  severity: SeverityLevel;
  symptomKeys: string[];
  visualMarkersRw: string;
  visualMarkersEn: string;
  immediateActions: string[];
  medicineAndTreatment: string[];
  isolationAndPrevention: string[];
  whenToSeekHelp: string;
}

export interface SpeciesInspectionTip {
  speciesLabel: string;
  domain: DomainKind;
  tipRw: string;
  tipEn: string;
}

