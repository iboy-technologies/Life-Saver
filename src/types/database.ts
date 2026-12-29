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

export type NotificationCategory = 'urgent' | 'match_update' | 'policy' | 'hospital_message' | 'update';

export interface AppNotification {
  id: string;
  recipient_id: string | null;
  target_role: 'all' | UserRole | null;
  sender_id: string | null;
  category: NotificationCategory;
  title: string;
  body: string;
  read_by: string[];
  created_at: string;
}

export interface DirectMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  match_id: string | null;
  body: string;
  is_read: boolean;
  created_at: string;
}

export type FacilitationStatus = 'draft' | 'submitted' | 'approved' | 'funded' | 'settled';

export interface FacilitationCustomItem {
  id: string;
  label: string;
  amount: number;
  added_by: 'donor' | 'patient' | 'hospital';
  status: 'pending' | 'approved' | 'rejected';
}

export interface DonorFacilitation {
  id: string;
  match_id: string;
  donor_id: string;
  patient_id: string;
  hospital_id: string;
  facilitator_type: 'patient' | 'hospital';
  currency: string;
  donor_location?: string | null;
  transport_mode?: string | null;
  companion_needed?: boolean;
  distance_km: number;
  transport_rate_per_km: number;
  transport_cost: number;
  hospital_stay_days: number;
  daily_lodging_meal_rate: number;
  accommodation_cost: number;
  recovery_days: number;
  daily_welfare_stipend: number;
  recovery_support_cost: number;
  medical_followup_cost: number;
  contingency_pct: number;
  custom_items?: FacilitationCustomItem[];
  patient_approved?: boolean;
  patient_approved_at?: string | null;
  payment_method?: string | null;
  payment_reference?: string | null;
  paid_by_name?: string | null;
  receipt_url?: string | null;
  cleared_at?: string | null;
  total_amount: number;
  status: FacilitationStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecoveryStory {
  id: string;
  title: string;
  patient_display_name: string;
  organ: string;
  country_code: string | null;
  story_text: string;
  photo_urls: string[];
  video_url: string | null;
  consent_confirmed: boolean;
  is_published: boolean;
  created_by: string | null;
  created_at: string;
}

export interface TeamMember {
  id: string;
  full_name: string;
  role_title: string;
  bio: string;
  photo_url: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export type PartnerCategory = 'ministry' | 'hospital' | 'ngo' | 'supporter';

export interface Partner {
  id: string;
  name: string;
  category: PartnerCategory;
  country_code: string | null;
  description: string | null;
  logo_url: string | null;
  website_url: string | null;
  is_active: boolean;
  created_at: string;
}
