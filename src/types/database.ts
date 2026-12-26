export type UserRole = 'donor' | 'patient' | 'hospital' | 'admin';

export type BloodType = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export type VerificationStatus = 'pending' | 'verified' | 'rejected';

export type DonationType = 'living' | 'deceased' | 'both';

export type UrgencyLevel = 'low' | 'medium' | 'high' | 'critical';

export type WaitlistStatus = 'waiting' | 'matched' | 'transplanted' | 'inactive';

export type MatchStatus = 'proposed' | 'accepted' | 'in_transit' | 'completed' | 'declined';

export const BLOOD_TYPES: BloodType[] = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

export const ORGANS = [
  'Kidney',
  'Liver',
  'Heart',
  'Lung',
  'Pancreas',
  'Cornea',
  'Bone Marrow',
] as const;

export type OrganType = (typeof ORGANS)[number];

export interface SupportedCountry {
  code: string;
  name: string;
  is_active: boolean;
  min_donor_age: number;
  allows_living_donation: boolean;
  allows_deceased_donation: boolean;
  notes: string | null;
}

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string;
  email: string;
  phone: string | null;
  country_code: string;
  city: string;
  created_at: string;
}

export interface Hospital {
  id: string;
  owner_id: string;
  name: string;
  license_number: string;
  country_code: string;
  city: string;
  address: string;
  verification_status: VerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
}

export interface Donor {
  id: string;
  profile_id: string;
  blood_type: BloodType;
  organs_pledged: string[];
  donation_type: DonationType;
  date_of_birth: string;
  is_available: boolean;
  verification_status: VerificationStatus;
  verified_by_hospital_id: string | null;
  medical_notes: string | null;
  created_at: string;
  profiles?: Profile;
}

export interface Patient {
  id: string;
  profile_id: string;
  hospital_id: string | null;
  blood_type: BloodType;
  organ_needed: string;
  urgency_level: UrgencyLevel;
  waitlist_status: WaitlistStatus;
  verification_status: VerificationStatus;
  clinical_notes: string | null;
  created_at: string;
  profiles?: Profile;
}

export interface OrganMatch {
  id: string;
  donor_id: string;
  patient_id: string;
  hospital_id: string;
  organ: string;
  compatibility_score: number;
  status: MatchStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown>;
  created_at: string;
}
