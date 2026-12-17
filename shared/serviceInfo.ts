import type { Service } from '../types.js';

/**
 * Extracts an explicit healing duration from the service record without inventing
 * category-based fallback timelines.
 */
export function extractHealingTime(service?: Partial<Service> | null): string | null {
  if (!service) return null;

  const direct = typeof service.healing_time === 'string' ? service.healing_time.trim() : '';
  if (direct) return direct;

  const desc = typeof service.description === 'string' ? service.description : '';
  if (!desc) return null;

  const match = desc.match(/(?:זמן החלמה(?:\s+משוער)?|החלמה(?:\s+מלאה)?)\s*:\s*([^.;\n]+)/i);
  if (match && match[1]) {
    const cleaned = match[1].trim();
    return cleaned || null;
  }

  return null;
}

/**
 * Returns pain level metadata only when an explicit positive rating (1-10) exists.
 */
export function getPainDisplay(
  painLevel: unknown
): { value: number; max: 10; label: string } | null {
  if (typeof painLevel !== 'number' || !Number.isFinite(painLevel)) return null;
  if (painLevel <= 0) return null;
  const clamped = Math.min(10, Math.max(1, Math.round(painLevel)));
  return {
    value: clamped,
    max: 10,
    label: `${clamped}/10`,
  };
}

const SERVICE_FALLBACK_ENTRIES: Array<{
  keywords: string[];
  info: { description: string; healingTime: string };
}> = [
  {
    keywords: ['אליקס', 'הליקס', 'helix'],
    info: {
      description: 'ניקוב בסחוס העליון של האוזן באמצעות מחט סטרילית חד-פעמית ותכשיט טיטניום רפואי.',
      healingTime: '6–9 חודשים',
    },
  },
  {
    keywords: ['פלאט', 'flat'],
    info: {
      description: 'ניקוב באזור הסחוס השטוח של האפרכסת, מושלם לעגילים מעוצבים ונקודתיים.',
      healingTime: '6–9 חודשים',
    },
  },
  {
    keywords: ['קונץ', 'conch'],
    info: {
      description: 'ניקוב במרכז אפרכסת האוזן, מתאים לחישוק עוטף או עגיל נקודתי בולט.',
      healingTime: '6–9 חודשים',
    },
  },
  {
    keywords: ['דיית', 'daith'],
    info: {
      description: 'ניקוב בקפל הסחוס הפנימי של האוזן, אידיאלי לחישוקי קליק מעוצבים.',
      healingTime: '6–12 חודשים',
    },
  },
  {
    keywords: ['טרגוס', 'tragus'],
    info: {
      description: 'ניקוב בסחוס הקטן בקדמת האוזן למראה עדין ונקי.',
      healingTime: '4–8 חודשים',
    },
  },
  {
    keywords: ['רוק', 'rook'],
    info: {
      description: 'ניקוב בקפל הסחוס העליון הפנימי של האוזן עם תכשיט בננה מעוקל.',
      healingTime: '6–12 חודשים',
    },
  },
];

/**
 * Returns curated Hebrew description and estimated healing time fallbacks
 * for common studio piercing services when database metadata is blank.
 */
export function getServiceFallbackInfo(
  name?: string | null
): { description: string; healingTime: string } | null {
  if (typeof name !== 'string') return null;
  const normalized = name.trim().toLowerCase().replace(/[׳']/g, '');
  if (!normalized) return null;

  for (const entry of SERVICE_FALLBACK_ENTRIES) {
    if (entry.keywords.some((kw) => normalized.includes(kw))) {
      return entry.info;
    }
  }

  return null;
}

const AFTERCARE_NAME_KEYWORDS = ['מי מלח', 'ספריי', 'חיטוי', 'saline'];

const CATEGORY_HE_MAP: Record<string, string> = {
  ear: 'אוזן',
  face: 'פנים',
  body: 'גוף',
  jewelry: 'תכשיט',
  aftercare: 'טיפוח והחלמה',
  care: 'טיפוח והחלמה',
};

/**
 * Translates raw English service/product categories into Hebrew UI labels,
 * reclassifying saline/aftercare products into the aftercare category.
 */
export function translateCategoryHe(
  category?: string | null,
  itemName?: string | null
): string {
  const normalizedName = typeof itemName === 'string' ? itemName.trim().toLowerCase() : '';
  if (normalizedName && AFTERCARE_NAME_KEYWORDS.some((kw) => normalizedName.includes(kw))) {
    return 'טיפוח והחלמה';
  }

  const rawCategory = typeof category === 'string' ? category.trim() : '';
  if (!rawCategory) return 'תכשיט';

  const mapped = CATEGORY_HE_MAP[rawCategory.toLowerCase()];
  return mapped || rawCategory;
}

/**
 * Returns guaranteed non-empty Hebrew material and description specs for a jewelry item
 * so product modals never omit material or description when DB fields are blank.
 */
export function getJewelryDisplaySpecs(item?: {
  name?: string | null;
  category?: string | null;
  material?: string | null;
  description?: string | null;
} | null): { material: string; description: string } {
  const name = typeof item?.name === 'string' ? item.name.trim() : '';
  const lowerName = name.toLowerCase();
  const isAftercare = AFTERCARE_NAME_KEYWORDS.some((kw) => lowerName.includes(kw));

  const explicitMaterial = typeof item?.material === 'string' ? item.material.trim() : '';
  const material =
    explicitMaterial ||
    (isAftercare
      ? 'תמיסת מי מלח סטרילית 0.9%'
      : lowerName.includes('זהב') || lowerName.includes('gold')
        ? 'זהב מלא 14K'
        : lowerName.includes('טיטניום') || lowerName.includes('titanium')
          ? 'טיטניום רפואי ASTM F-136'
          : 'טיטניום רפואי ASTM F-136 / זהב 14K');

  const explicitDescription = typeof item?.description === 'string' ? item.description.trim() : '';
  const description =
    explicitDescription ||
    (isAftercare
      ? 'תמיסת מי מלח סטרילית לניקוי עדין ויומיומי של פירסינג בתהליך החלמה.'
      : `תכשיט פירסינג היפואלרגני ואיכותי מהקולקציה של סטודיו יובל (${material}), מותאם לשימוש יומיומי ולהחלמה בטוחה.`);

  return { material, description };
}
