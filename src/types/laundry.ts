export type UserRole = "admin" | "hotel" | "laundry";
export type ThemeMode = "light" | "dark";
export type RateUnit = "piece" | "kg" | "sqft";
export type WashStatus = "pending" | "washing" | "done";
export type EditColor = "black" | "red" | "blue";
export type SignMethod = "pin" | "fingerprint" | "tap" | "draw";
export type SignStage =
  | "soiled_hotel_issuer"
  | "soiled_laundry_collector"
  | "fresh_laundry_deliverer"
  | "fresh_hotel_receiver"
  | "security_gate";

export interface RateVersion {
  id: string;
  unit: RateUnit;
  rate: number; // up to 3 decimals e.g. 32.571
  effectiveFromMonth: string; // YYYY-MM
}

export interface GarmentItem {
  id: string;
  hotelId: string;
  section: string; // e.g., "Room Linen", "Bath Linen", "F&B Linen", "Staff Laundry"
  department: string; // gate pass dept e.g., "Room Linen", "F&B Linen", "Uniform", or "Default"
  name: string;
  sortOrder: number;
  rates: RateVersion[];
}

export interface HotelStaffMember {
  id: string;
  name: string;
  phone: string;
  pin: string;
  savedSignature: string;
}

export interface Hotel {
  id: string;
  code: string;
  chalanPrefix?: string;
  name: string;
  shortName: string;
  address: string;
  phone: string;
  logoUrl?: string;
  departments: string[];
  ownerPin: string;
  ownerPhones?: string[];
  billingBasis: "delivered" | "collected";
  staffList: HotelStaffMember[];
}

export interface ChalanSignature {
  stage: SignStage;
  signerName: string;
  signerPhone?: string;
  method: SignMethod;
  signatureData?: string;
  signedAt: string;
}

export interface ChalanLine {
  id: string;
  garmentItemId?: string;
  itemName: string;
  section: string;
  unit: RateUnit;
  widthFt?: number;
  heightFt?: number;
  weightKg?: number;
  bfQty: number;
  soiledIssuedQty: number;
  soiledOriginalQty: number;
  soiledEditColor: EditColor;
  freshReceivedQty: number;
  freshOriginalQty: number;
  freshEditColor: EditColor;
  damageLostQty: number;
  rewashQty: number;
  sourceRewashRef?: string;
  remarks: string;
}

export interface Chalan {
  id: string;
  hotelId: string;
  chalanNo: string;
  department: string;
  date: string; // YYYY-MM-DD
  washStatus: WashStatus;
  soiledLockedForHotel: boolean;
  freshLockedForHotel: boolean;
  securityCheckTime?: string;
  securityNote?: string;
  lines: ChalanLine[];
  signatures: Partial<Record<SignStage, ChalanSignature>>;
}

export interface EditRequest {
  id: string;
  hotelId: string;
  chalanId: string;
  chalanNo: string;
  lineId: string;
  itemName: string;
  field: "soiled" | "fresh";
  previousQty: number;
  requestedQty: number;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  status: "pending" | "approved" | "rejected";
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ServiceTicket {
  id: string;
  hotelId: string;
  chalanNo?: string;
  raisedByRole: "hotel" | "laundry" | "admin";
  raisedByName: string;
  category:
    | "Re-wash / Stain attention"
    | "Shortage check"
    | "Damage note"
    | "Pickup timing"
    | "PIN / Account help"
    | "General";
  title: string;
  message: string;
  status: "open" | "resolved";
  createdAt: string;
}

export interface LaundryStaffProfile {
  id: string;
  name: string;
  phone: string;
  roleTitle: string;
  pin: string;
  savedSignature: string;
  biometricEnabled: boolean;
}

export interface OfflineSyncItem {
  id: string;
  action: string;
  detail: string;
  createdAt: string;
  status: "queued" | "synced" | "needs_review" | "refused";
}

export type ExpenseCategory =
  | "Petrol/Diesel"
  | "Gas"
  | "Electricity"
  | "Detergent"
  | "Water"
  | "Salary"
  | "Repair"
  | "Rent"
  | "Other";

export interface ExpenseItem {
  id: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  amount: number;
  note: string;
  paid: boolean;
  addedBy: string;
}

export type NotificationCategory =
  | "chalan"
  | "handover"
  | "hotel"
  | "billing"
  | "ticket"
  | "account";

export interface AppNotification {
  id: string;
  audience: UserRole | "all";
  hotelId?: string;
  category: NotificationCategory;
  title: string;
  message: string;
  createdAt: string;
  readBy: UserRole[];
  chalanId?: string;
  targetTab?: string;
}

export type LineIssueAction =
  | "rewash_send"
  | "rewash_back_fresh"
  | "rewash_back_damaged"
  | "damage_lost";

export interface MonthlyMatrixRow {
  srNo: number;
  itemName: string;
  section: string;
  dailyCounts: number[]; // length 31 (index 0 = day 1)
  rate: number;
  unit: RateUnit;
}
