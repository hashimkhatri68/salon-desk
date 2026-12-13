/** Countries a salon can be set up in. The shop code starts with the country code, e.g. QA4821. */
export interface Country { code: string; name: string; flag: string; currency: string; timezone: string }

export const COUNTRIES: Country[] = [
  { code: 'QA', name: 'Qatar', flag: '🇶🇦', currency: 'QAR', timezone: 'Asia/Qatar' },
  { code: 'AE', name: 'UAE', flag: '🇦🇪', currency: 'AED', timezone: 'Asia/Dubai' },
  { code: 'SA', name: 'Saudi Arabia', flag: '🇸🇦', currency: 'SAR', timezone: 'Asia/Riyadh' },
  { code: 'KW', name: 'Kuwait', flag: '🇰🇼', currency: 'KWD', timezone: 'Asia/Kuwait' },
  { code: 'BH', name: 'Bahrain', flag: '🇧🇭', currency: 'BHD', timezone: 'Asia/Bahrain' },
  { code: 'OM', name: 'Oman', flag: '🇴🇲', currency: 'OMR', timezone: 'Asia/Muscat' },
];

export const countryByCode = (code?: string | null) => COUNTRIES.find((c) => c.code === code) ?? null;

/** Best first choice: the phone's time zone, else Qatar. */
export const defaultCountry = (timezone?: string) => COUNTRIES.find((c) => c.timezone === timezone) ?? COUNTRIES[0];
