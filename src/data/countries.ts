// Country-adaptive defaults. Switching a project's country changes its
// default code, currency and tax — the user can still override the code,
// but the label always says "code stated by user — not verified by CVEDR".
import type { CountryCode, DesignCodeId, LandUnit } from './types.ts'

export interface CountryDefaults {
  code: CountryCode
  nameEn: string
  nameAr: string
  currency: string
  currencyAr: string
  taxRate: number
  taxLabel: string
  defaultCode: DesignCodeId
  defaultLandUnit: LandUnit
}

export const COUNTRIES: CountryDefaults[] = [
  { code: 'EG', nameEn: 'Egypt', nameAr: 'مصر', currency: 'EGP', currencyAr: 'جنيه مصري', taxRate: 0.14, taxLabel: 'VAT 14%', defaultCode: 'ECP203', defaultLandUnit: 'feddan' },
  { code: 'SA', nameEn: 'Saudi Arabia', nameAr: 'السعودية', currency: 'SAR', currencyAr: 'ريال سعودي', taxRate: 0.15, taxLabel: 'VAT 15%', defaultCode: 'SBC304', defaultLandUnit: 'm2' },
  { code: 'AE', nameEn: 'UAE', nameAr: 'الإمارات', currency: 'AED', currencyAr: 'درهم إماراتي', taxRate: 0.05, taxLabel: 'VAT 5%', defaultCode: 'EC2', defaultLandUnit: 'm2' },
  { code: 'QA', nameEn: 'Qatar', nameAr: 'قطر', currency: 'QAR', currencyAr: 'ريال قطري', taxRate: 0, taxLabel: 'No VAT', defaultCode: 'QCS2014', defaultLandUnit: 'm2' },
  { code: 'KW', nameEn: 'Kuwait', nameAr: 'الكويت', currency: 'KWD', currencyAr: 'دينار كويتي', taxRate: 0, taxLabel: 'No VAT', defaultCode: 'ACI318', defaultLandUnit: 'm2' },
  { code: 'BH', nameEn: 'Bahrain', nameAr: 'البحرين', currency: 'BHD', currencyAr: 'دينار بحريني', taxRate: 0.10, taxLabel: 'VAT 10%', defaultCode: 'EC2', defaultLandUnit: 'm2' },
  { code: 'OM', nameEn: 'Oman', nameAr: 'عُمان', currency: 'OMR', currencyAr: 'ريال عُماني', taxRate: 0.05, taxLabel: 'VAT 5%', defaultCode: 'EC2', defaultLandUnit: 'm2' },
  { code: 'JO', nameEn: 'Jordan', nameAr: 'الأردن', currency: 'JOD', currencyAr: 'دينار أردني', taxRate: 0.16, taxLabel: 'Sales tax 16%', defaultCode: 'ACI318', defaultLandUnit: 'donum' },
  { code: 'MA', nameEn: 'Morocco', nameAr: 'المغرب', currency: 'MAD', currencyAr: 'درهم مغربي', taxRate: 0.20, taxLabel: 'VAT 20%', defaultCode: 'EC2', defaultLandUnit: 'hectare' },
  { code: 'IN', nameEn: 'India', nameAr: 'الهند', currency: 'INR', currencyAr: 'روبية هندية', taxRate: 0.18, taxLabel: 'GST 18%', defaultCode: 'ACI318', defaultLandUnit: 'hectare' },
  { code: 'GB', nameEn: 'United Kingdom', nameAr: 'المملكة المتحدة', currency: 'GBP', currencyAr: 'جنيه إسترليني', taxRate: 0.20, taxLabel: 'VAT 20%', defaultCode: 'EC2', defaultLandUnit: 'hectare' },
  { code: 'US', nameEn: 'United States', nameAr: 'الولايات المتحدة', currency: 'USD', currencyAr: 'دولار أمريكي', taxRate: 0, taxLabel: 'No federal VAT', defaultCode: 'ACI318', defaultLandUnit: 'm2' },
  { code: 'FR', nameEn: 'France', nameAr: 'فرنسا', currency: 'EUR', currencyAr: 'يورو', taxRate: 0.20, taxLabel: 'VAT 20%', defaultCode: 'EC2', defaultLandUnit: 'hectare' },
  { code: 'ES', nameEn: 'Spain', nameAr: 'إسبانيا', currency: 'EUR', currencyAr: 'يورو', taxRate: 0.21, taxLabel: 'VAT 21%', defaultCode: 'EC2', defaultLandUnit: 'hectare' },
  { code: 'OTHER', nameEn: 'Other', nameAr: 'أخرى', currency: 'EGP', currencyAr: 'جنيه مصري', taxRate: 0, taxLabel: '—', defaultCode: 'EC2', defaultLandUnit: 'm2' },
]

export function countryDefaults(code: CountryCode): CountryDefaults {
  return COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[COUNTRIES.length - 1]
}

/** Land-unit conversions to m² (regional converter, §11 of the spec). */
export const LAND_UNIT_M2: Record<LandUnit, number> = {
  feddan: 4200,
  qirat: 175,
  m2: 1,
  hectare: 10000,
  donum: 1000,
  sahm: 7.293,
}

export function landAreaToM2(area: number | null, unit: LandUnit): number | null {
  if (area == null || !Number.isFinite(area)) return null
  return area * LAND_UNIT_M2[unit]
}

/** Egypt + non-ECP code = non-blocking warning (SPEC §2 / research §1.1). */
export function isEgyptNonEcpWarning(country: CountryCode, code: DesignCodeId): boolean {
  return country === 'EG' && !code.startsWith('ECP')
}
