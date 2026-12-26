import type { BloodType, Donor, Patient, UrgencyLevel } from '../types/database';

/**
 * ABO + Rh blood-type compatibility: maps a donor blood type to compatible recipient blood types.
 */
const DONOR_TO_RECIPIENT_ABO: Record<BloodType, BloodType[]> = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

const URGENCY_BONUS: Record<UrgencyLevel, number> = {
  critical: 25,
  high: 15,
  medium: 8,
  low: 0,
};

export function isBloodCompatible(donorBlood: BloodType, recipientBlood: BloodType): boolean {
  return DONOR_TO_RECIPIENT_ABO[donorBlood]?.includes(recipientBlood) ?? false;
}

/**
 * Computes a 0-100 compatibility score between a verified donor and a waiting patient.
 * Returns null if blood types or pledged/needed organs do not match.
 */
export function computeCompatibility(donor: Donor, patient: Patient): number | null {
  if (!donor.is_available) return null;
  if (!donor.organs_pledged.includes(patient.organ_needed)) return null;
  if (!isBloodCompatible(donor.blood_type, patient.blood_type)) return null;

  let score = 55;

  // Exact blood-type match scores higher than universal compatibility
  if (donor.blood_type === patient.blood_type) {
    score += 15;
  }

  // Same country preference for faster logistics
  if (donor.profiles?.country_code && donor.profiles.country_code === patient.profiles?.country_code) {
    score += 5;
  }

  score += URGENCY_BONUS[patient.urgency_level];

  return Math.min(100, score);
}
