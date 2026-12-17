import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

interface RouteMetaEntry {
  title: string;
  description: string;
}

const ROUTE_META: Record<string, RouteMetaEntry> = {
  '/': {
    title: 'הסטודיו לפירסינג של יובל | פירסינג בוטיק, תכשיטי טיטניום F-136 וזהב 14K',
    description:
      'הסטודיו לפירסינג של יובל — פירסינג מקצועי בסטריליזציה רפואית מלאה, מחטים חד-פעמיות, תכשיטי טיטניום ASTM F-136 וזהב מלא 14K, גלריית השראה וקביעת תורים אונליין.',
  },
  '/services': {
    title: 'מחירון שירותי פירסינג | הסטודיו של יובל',
    description:
      'מחירון מלא לשירותי פירסינג בוטיק בסטודיו של יובל — תנוך, הליקס, קונץ׳, טראגוס, נזם, פופיק ועוד, בסטריליזציה רפואית מלאה.',
  },
  '/jewelry': {
    title: 'קולקציית תכשיטי פירסינג | טיטניום F-136 וזהב 14K | הסטודיו של יובל',
    description:
      'קולקציית תכשיטי גוף ופירסינג מטיטניום רפואי ASTM F-136 וזהב מלא 14K. עגילים, חישוקים ולאברטים להזמנה אונליין או באיסוף מהסטודיו.',
  },
  '/booking': {
    title: 'קביעת תור לפירסינג | הסטודיו של יובל',
    description:
      'קביעת תור אונליין לפירסינג בסטודיו של יובל או הצטרפות לרשימת ההמתנה. בחרי טיפול, מועד נוח ואישור מיידי.',
  },
  '/aftercare': {
    title: 'הוראות טיפול והחלמה לפירסינג | הסטודיו של יובל',
    description:
      'מדריך מקצועי ומפורט לטיפול בפירסינג חדש, זמני החלמה, ניקוי במי מלח סטריליים והמלצות לשמירה על החלמה בטוחה ותקינה.',
  },
  '/style-matcher': {
    title: "סטייל מאצ'ר — התאמת עגילים אישית | הסטודיו של יובל",
    description:
      'כלי התאמת תכשיטים חכם לבחירת עגילי פירסינג ומיקומים המותאמים אישית למבנה האוזן ולסגנון שלך.',
  },
  '/terms': {
    title: 'תקנון ותנאי שימוש | הסטודיו של יובל',
    description:
      'תקנון השימוש באתר, תנאי קביעת תורים, גיל כשירות, הצהרת בריאות ותקני הסטריליזציה בסטודיו של יובל.',
  },
  '/privacy': {
    title: 'מדיניות פרטיות ואבטחת מידע | הסטודיו של יובל',
    description:
      'מדיניות הפרטיות ואבטחת המידע של הסטודיו של יובל בהתאם לחוק הגנת הפרטיות הישראלי ועקרון צמצום המידע.',
  },
  '/refunds': {
    title: 'מדיניות ביטולים והחזרים | הסטודיו של יובל',
    description:
      'מדיניות ביטול ושינוי מועד תורים, החזרת תכשיטים באריזה סטרילית סגורה וזכויות צרכן בסטודיו של יובל.',
  },
  '/shipping': {
    title: 'מדיניות משלוחים ואיסוף עצמי | הסטודיו של יובל',
    description:
      'מידע על משלוחים עד הבית, עלויות משלוח, זמני אספקה ואיסוף עצמי מהסטודיו של יובל.',
  },
  '/accessibility-statement': {
    title: 'הצהרת נגישות | הסטודיו של יובל',
    description:
      'הצהרת הנגישות של אתר הסטודיו של יובל והסדרי הנגישות הפיזיים בסטודיו בהתאם לתקן ת"י 5568 רמה AA.',
  },
  '/dashboard': {
    title: 'אזור אישי | הסטודיו של יובל',
    description:
      'האזור האישי שלך בסטודיו של יובל — צפייה בתורים, היסטוריית טיפולים, הזמנות תכשיטים והגדרות פרופיל.',
  },
  '/admin': {
    title: 'ממשק ניהול סטודיו | הסטודיו של יובל',
    description:
      'פאנל ניהול תורים, קטלוג תכשיטים, לקוחות והגדרות הסטודיו של יובל.',
  },
};

const NOT_FOUND_META: RouteMetaEntry = {
  title: 'העמוד לא נמצא (404) | הסטודיו של יובל',
  description:
    'העמוד שחיפשת לא נמצא באתר הסטודיו של יובל. ניתן לחזור לדף הבית, למחירון השירותים או לקולקציית התכשיטים.',
};

function resolveRouteMeta(pathname: string): RouteMetaEntry {
  if (ROUTE_META[pathname]) {
    return ROUTE_META[pathname];
  }
  if (pathname.startsWith('/dashboard/')) {
    return ROUTE_META['/dashboard'];
  }
  return NOT_FOUND_META;
}

export const RouteMeta: React.FC = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = resolveRouteMeta(pathname);
    document.title = meta.title;

    let descriptionTag = document.querySelector('meta[name="description"]');
    if (!descriptionTag) {
      descriptionTag = document.createElement('meta');
      descriptionTag.setAttribute('name', 'description');
      document.head.appendChild(descriptionTag);
    }
    descriptionTag.setAttribute('content', meta.description);
  }, [pathname]);

  return null;
};
