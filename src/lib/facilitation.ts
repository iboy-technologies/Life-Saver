export interface CurrencyInfo {
  code: string;
  symbol: string;
  rateFromUsd: number;
}

export const SUPPORTED_CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', symbol: '$', rateFromUsd: 1 },
  { code: 'UGX', symbol: 'UGX ', rateFromUsd: 3700 },
  { code: 'NGN', symbol: '₦', rateFromUsd: 1550 },
  { code: 'KES', symbol: 'KSh ', rateFromUsd: 130 },
  { code: 'ZAR', symbol: 'R ', rateFromUsd: 18 },
  { code: 'INR', symbol: '₹', rateFromUsd: 84 },
  { code: 'PHP', symbol: '₱', rateFromUsd: 58 },
  { code: 'MXN', symbol: 'MX$', rateFromUsd: 20 },
  { code: 'BRL', symbol: 'R$ ', rateFromUsd: 5.8 },
  { code: 'COP', symbol: 'COP ', rateFromUsd: 4200 },
  { code: 'MYR', symbol: 'RM ', rateFromUsd: 4.4 },
  { code: 'AED', symbol: 'AED ', rateFromUsd: 3.67 },
];

export const ORGAN_RECOVERY_DEFAULTS: Record<string, { stayDays: number; recoveryDays: number }> = {
  Kidney: { stayDays: 4, recoveryDays: 14 },
  Liver: { stayDays: 7, recoveryDays: 21 },
  Heart: { stayDays: 7, recoveryDays: 28 },
  Lung: { stayDays: 6, recoveryDays: 21 },
  Pancreas: { stayDays: 5, recoveryDays: 18 },
  Cornea: { stayDays: 1, recoveryDays: 3 },
  'Bone Marrow': { stayDays: 2, recoveryDays: 5 },
};

import type { FacilitationCustomItem } from '../types/database';

export interface FacilitationInputs {
  distanceKm: number;
  transportRatePerKm: number;
  hospitalStayDays: number;
  dailyLodgingMealRate: number;
  companionNeeded?: boolean;
  recoveryDays: number;
  dailyWelfareStipend: number;
  medicalFollowupCost: number;
  contingencyPct: number;
  customItems?: FacilitationCustomItem[];
}

export function calculateFacilitationBreakdown(inputs: FacilitationInputs) {
  const transportCost = Math.max(0, inputs.distanceKm * 2 * inputs.transportRatePerKm);
  const companionFactor = inputs.companionNeeded ? 1.5 : 1;
  const accommodationCost = Math.max(0, inputs.hospitalStayDays * inputs.dailyLodgingMealRate * companionFactor);
  const recoverySupportCost = Math.max(0, inputs.recoveryDays * inputs.dailyWelfareStipend);
  const medicalFollowupCost = Math.max(0, inputs.medicalFollowupCost);
  const customItemsCost = (inputs.customItems || [])
    .filter((item) => item.status !== 'rejected')
    .reduce((sum, item) => sum + Math.max(0, Number(item.amount) || 0), 0);

  const subtotal = transportCost + accommodationCost + recoverySupportCost + medicalFollowupCost + customItemsCost;
  const contingencyCost = subtotal * (Math.max(0, inputs.contingencyPct) / 100);
  const totalAmount = Math.round((subtotal + contingencyCost) * 100) / 100;

  return {
    transportCost: Math.round(transportCost * 100) / 100,
    accommodationCost: Math.round(accommodationCost * 100) / 100,
    recoverySupportCost: Math.round(recoverySupportCost * 100) / 100,
    medicalFollowupCost: Math.round(medicalFollowupCost * 100) / 100,
    customItemsCost: Math.round(customItemsCost * 100) / 100,
    contingencyCost: Math.round(contingencyCost * 100) / 100,
    totalAmount,
  };
}

export function formatCurrency(amount: number, currencyCode: string): string {
  const info = SUPPORTED_CURRENCIES.find((c) => c.code === currencyCode) ?? SUPPORTED_CURRENCIES[0];
  return `${info.symbol}${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}
