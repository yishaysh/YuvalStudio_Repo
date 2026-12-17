
import React, { useEffect, useState, Suspense, lazy } from 'react';
import { HashRouter as Router, Routes, Route, Link, useLocation, Navigate } from 'react-router-dom';
import { Instagram, MapPin, Clock } from 'lucide-react';
import { api } from './services/mockApi';
import { getStudioWhatsAppPhone } from './services/notifications';
import { DEFAULT_STUDIO_DETAILS, DEFAULT_WORKING_HOURS } from './constants';
import { AuthProvider } from './contexts/AuthContext';
import { AccessibilityProvider } from './contexts/AccessibilityContext';
import { Navbar } from './components/Navbar';
import { RouteMeta } from './components/RouteMeta';
import { StudioLogoMark } from './components/StudioLogoMark';
import { NavigationModal } from './components/ui';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AccessibilityMenu } from './components/ui/AccessibilityMenu';
import { CookieConsentProvider, useCookieConsent } from './contexts/CookieConsentContext';
import { CookieBanner } from './components/ui/CookieBanner';
import { CookieSettingsModal } from './components/ui/CookieSettingsModal';
import { CookieManagerTrigger } from './components/ui/CookieManagerTrigger';
import { JewelryCartProvider } from './contexts/JewelryCartContext';
import { JewelryCartDrawer } from './components/jewelry/JewelryCartDrawer';
import { QuickBuyModal } from './components/jewelry/QuickBuyModal';
import { FloatingCartButton } from './components/jewelry/FloatingCartButton';
import { formatIsraeliPhone, sanitizeExternalUrl } from './shared/validation';
import { formatMinutesToHHMM, isStudioCompletelyClosed, parseTimeEndpointToMinutes, type WorkingHoursMap } from './shared/availability';

// Lazy Load Pages - Must use explicit string literals for static analysis
const Home = lazy(() => import('./pages/Home'));
const Booking = lazy(() => import('./pages/Booking'));
const Admin = lazy(() => import('./pages/Admin'));
const ServicesPage = lazy(() => import('./pages/Services'));
const JewelryPage = lazy(() => import('./pages/Jewelry'));
const AftercarePage = lazy(() => import('./pages/Aftercare'));
const StyleMatcherPage = lazy(() => import('./pages/StyleMatcher'));
const PersonalArea = lazy(() => import('./pages/PersonalArea'));
const UserGallery = lazy(() => import('./components/dashboard/UserGallery').then(module => ({ default: module.UserGallery })));
const UserSettings = lazy(() => import('./components/dashboard/UserSettings').then(module => ({ default: module.UserSettings })));
const AccessibilityStatement = lazy(() => import('./pages/AccessibilityStatement').then(module => ({ default: module.AccessibilityStatement })));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const RefundPolicy = lazy(() => import('./pages/RefundPolicy'));
const ShippingPolicy = lazy(() => import('./pages/ShippingPolicy'));
const NotFound = lazy(() => import('./pages/NotFound'));

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

// Loading Component - Tasteful dark skeleton placeholder
const PageLoader = () => (
  <div
    className="min-h-[60vh] container mx-auto px-6 py-12 space-y-8 animate-pulse"
    aria-busy="true"
    aria-label="טוען עמוד"
  >
    <div className="max-w-xl mx-auto space-y-4 flex flex-col items-center">
      <div className="h-4 w-32 rounded-full bg-brand-surface border border-white/5" />
      <div className="h-10 w-72 sm:w-96 rounded-2xl bg-brand-surface border border-white/5" />
      <div className="h-4 w-64 rounded-full bg-brand-surface/70" />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
      <div className="h-48 rounded-2xl bg-brand-surface/80 border border-white/5" />
      <div className="h-48 rounded-2xl bg-brand-surface/80 border border-white/5" />
      <div className="h-48 rounded-2xl bg-brand-surface/80 border border-white/5" />
    </div>
  </div>
);

const ReferralTracker = () => {
  const { search } = useLocation();
  useEffect(() => {
    const params = new URLSearchParams(search);
    const ref = params.get('ref');
    if (ref) {
      localStorage.setItem('referred_by', ref);
    }
  }, [search]);
  return null;
};

// Footer Cookie Settings Trigger Button
const FooterCookieButton: React.FC<{ className?: string; label?: string }> = ({
  className = "min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors text-right",
  label = "ניהול העדפות עוגיות"
}) => {
  const { openSettingsModal } = useCookieConsent();
  return (
    <button
      type="button"
      onClick={openSettingsModal}
      className={className}
    >
      {label}
    </button>
  );
};

const HEBREW_DAY_LABELS: Record<string, string> = {
  sunday: 'ראשון',
  monday: 'שני',
  tuesday: 'שלישי',
  wednesday: 'רביעי',
  thursday: 'חמישי',
  friday: 'שישי',
  saturday: 'שבת',
};

function getFooterHoursLines(workingHours: WorkingHoursMap): string[] {
  if (isStudioCompletelyClosed(workingHours)) {
    return ['קבלת קהל בתיאום תור מראש דרך האתר'];
  }
  const ordered = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const lines: string[] = [];
  for (const key of ordered) {
    const cfg = workingHours[key];
    if (cfg?.isOpen && Array.isArray(cfg.ranges) && cfg.ranges.length > 0) {
      const rangeStr = cfg.ranges
        .map((r: { start: number | string; end: number | string }) => {
          const s = parseTimeEndpointToMinutes(r.start);
          const e = parseTimeEndpointToMinutes(r.end);
          return s !== null && e !== null
            ? `${formatMinutesToHHMM(s)}–${formatMinutesToHHMM(e)}`
            : null;
        })
        .filter(Boolean)
        .join(', ');
      if (rangeStr) {
        lines.push(`${HEBREW_DAY_LABELS[key] || key}: ${rangeStr}`);
      }
    }
  }
  return lines.length > 0 ? lines : ['קבלת קהל בתיאום תור מראש דרך האתר'];
}

function normalizeInstagramUrl(url?: string): string {
  if (!url || url.includes('/stories/highlights/')) {
    return 'https://www.instagram.com/yuval_studio/';
  }
  return url;
}

const App: React.FC = () => {
  const [studioName, setStudioName] = useState(DEFAULT_STUDIO_DETAILS.name);
  const [address, setAddress] = useState(DEFAULT_STUDIO_DETAILS.address);
  const [phone, setPhone] = useState(DEFAULT_STUDIO_DETAILS.phone);
  const [email, setEmail] = useState(DEFAULT_STUDIO_DETAILS.email);
  const [instagramUrl, setInstagramUrl] = useState(normalizeInstagramUrl(DEFAULT_STUDIO_DETAILS.instagram_url));
  const [coordinates, setCoordinates] = useState(DEFAULT_STUDIO_DETAILS.coordinates);
  const [businessName, setBusinessName] = useState(DEFAULT_STUDIO_DETAILS.business_name || 'יובל שבלב - סטודיו לפירסינג ותכשיטים');
  const [registrationNumber, setRegistrationNumber] = useState(DEFAULT_STUDIO_DETAILS.registration_number || 'ע.מ 318854291');
  const [workingHours, setWorkingHours] = useState<WorkingHoursMap>(DEFAULT_WORKING_HOURS);
  const [showStyleMatcher, setShowStyleMatcher] = useState(false);
  const [isNavOpen, setIsNavOpen] = useState(false);

  useEffect(() => {
    // Single sanitized public bootstrap request
    api
      .getBootstrap()
      .then((boot) => {
        const settings = boot.settings;
        setShowStyleMatcher(settings?.enable_style_matcher === true);
        if (settings?.working_hours) {
          setWorkingHours(settings.working_hours);
        }
        if (settings?.studio_details) {
          if (settings.studio_details.name) {
            setStudioName(settings.studio_details.name);
          }
          if (settings.studio_details.address) {
            setAddress(settings.studio_details.address);
          }
          if (settings.studio_details.phone) {
            setPhone(settings.studio_details.phone);
          }
          if (settings.studio_details.email) {
            setEmail(settings.studio_details.email);
          }
          if (settings.studio_details.instagram_url) {
            setInstagramUrl(
              normalizeInstagramUrl(
                sanitizeExternalUrl(
                  settings.studio_details.instagram_url,
                  DEFAULT_STUDIO_DETAILS.instagram_url
                )
              )
            );
          }
          if (settings.studio_details.coordinates) {
            setCoordinates(settings.studio_details.coordinates);
          }
          if (settings.studio_details.business_name) {
            setBusinessName(settings.studio_details.business_name);
          }
          if (settings.studio_details.registration_number) {
            setRegistrationNumber(settings.studio_details.registration_number);
          }
        }
      })
      .catch(() => {});
  }, []);

  const safeInstagramHref = normalizeInstagramUrl(
    sanitizeExternalUrl(instagramUrl, DEFAULT_STUDIO_DETAILS.instagram_url)
  );
  const displayPhone = formatIsraeliPhone(phone);
  const waPhone = getStudioWhatsAppPhone(phone);
  const isClosedSchedule = isStudioCompletelyClosed(workingHours);
  const footerHoursLines = getFooterHoursLines(workingHours);

  return (
    <AccessibilityProvider>
      <CookieConsentProvider>
        <AuthProvider>
          <Router>
          <JewelryCartProvider>
            {/* Accessible Skip Link for Keyboard & Screen Reader Users */}
            <a
              href="#main-content"
              onClick={(e) => {
                e.preventDefault();
                const target = document.getElementById('main-content');
                if (target) {
                  target.tabIndex = -1;
                  target.focus({ preventScroll: true });
                  target.scrollIntoView({ behavior: 'smooth' });
                }
              }}
              className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:right-4 focus:z-[99999] focus:px-6 focus:py-3 focus:bg-brand-primary focus:text-brand-dark focus:font-bold focus:rounded-xl focus:shadow-2xl focus:outline-none focus:ring-4 focus:ring-white"
            >
              דלג לתוכן המרכזי
            </a>

            <ScrollToTop />
            <RouteMeta />
            <ReferralTracker />
            <Navbar />
            <AccessibilityMenu />
            <CookieBanner />
            <CookieSettingsModal />
            <CookieManagerTrigger />
        <main id="main-content" tabIndex={-1} className="min-h-screen bg-brand-dark text-slate-200 pt-20 outline-none">
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/booking" element={<Booking />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/jewelry" element={<JewelryPage />} />
              <Route path="/aftercare" element={<AftercarePage />} />
              <Route path="/style-matcher" element={<StyleMatcherPage />} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <PersonalArea />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/gallery"
                element={
                  <ProtectedRoute>
                    <UserGallery />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard/settings"
                element={
                  <ProtectedRoute>
                    <UserSettings />
                  </ProtectedRoute>
                }
              />
              <Route path="/admin" element={<Admin />} />
              <Route path="/accessibility-statement" element={<AccessibilityStatement />} />
              <Route path="/terms" element={<TermsOfService />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/refunds" element={<RefundPolicy />} />
              <Route path="/shipping" element={<ShippingPolicy />} />
              <Route path="/main-content" element={<Navigate to="/" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>

        <footer role="contentinfo" aria-label="מידע על הסטודיו וקישורים משפטיים" className="bg-brand-surface pt-16 pb-28 sm:pb-24 border-t border-white/5 text-right">
          <div className="container mx-auto px-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">
              {/* Col 1: Business Identity & Registration */}
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <StudioLogoMark className="h-8 w-auto text-brand-primary" />
                  <span className="text-xl font-serif text-white">Yuval Studio</span>
                </div>
                <p className="text-slate-400 text-sm leading-relaxed">
                  סטודיו בוטיק מקצועי לפירסינג ותכשיטנות גוף. סטריליזציה ברמה רפואית, מחטי פירסינג חד-פעמיות, תכשיטי טיטניום ASTM F-136 וזהב מלא 14K.
                </p>
                <div className="pt-2 border-t border-white/5 space-y-1 text-xs text-slate-400">
                  <p className="text-slate-300 font-medium">{businessName}</p>
                  <p>{registrationNumber}</p>
                </div>
              </div>

              {/* Col 2: Quick Links */}
              <div className="space-y-2">
                <h4 className="text-white font-serif font-medium text-base mb-2">ניווט מהיר</h4>
                <ul className="space-y-0.5 text-sm text-slate-400">
                  <li>
                    <Link to="/" className="min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors">דף הבית</Link>
                  </li>
                  <li>
                    <Link to="/booking" className="min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors">הזמנת תור לפירסינג</Link>
                  </li>
                  <li>
                    <Link to="/services" className="min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors">מחירון שירותים</Link>
                  </li>
                  <li>
                    <Link to="/jewelry" className="min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors">גלריית תכשיטים</Link>
                  </li>
                  <li>
                    <Link to="/aftercare" className="min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors">הוראות טיפול והחלמה</Link>
                  </li>
                  {showStyleMatcher && (
                    <li>
                      <Link to="/style-matcher" className="min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors">סטייל מאצ&apos;ר</Link>
                    </li>
                  )}
                </ul>
              </div>

              {/* Col 3: Legal & Regulatory Policies */}
              <div className="space-y-2">
                <h4 className="text-white font-serif font-medium text-base mb-2">תקנון ומדיניות</h4>
                <ul className="space-y-0.5 text-sm text-slate-400">
                  <li>
                    <Link to="/terms" className="min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors">תקנון ותנאי שימוש</Link>
                  </li>
                  <li>
                    <Link to="/privacy" className="min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors">מדיניות פרטיות ואבטחת מידע</Link>
                  </li>
                  <li>
                    <Link to="/refunds" className="min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors">מדיניות ביטולים והחזרים</Link>
                  </li>
                  <li>
                    <Link to="/shipping" className="min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors">מדיניות משלוחים והספקה</Link>
                  </li>
                  <li>
                    <Link to="/accessibility-statement" className="min-h-[44px] inline-flex items-center hover:text-brand-primary transition-colors">הצהרת נגישות (ת&quot;י 5568 AA)</Link>
                  </li>
                  <li>
                    <FooterCookieButton />
                  </li>
                </ul>
              </div>

              {/* Col 4: Verified Contact & Location */}
              <div className="space-y-4">
                <h4 className="text-white font-serif font-medium text-base">
                  {isClosedSchedule ? 'יצירת קשר' : 'יצירת קשר ושעות פעילות'}
                </h4>
                <ul className="space-y-2 text-sm text-slate-400">
                  <li className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-brand-primary shrink-0 mt-3" aria-hidden="true" />
                    <div>
                      <button
                        type="button"
                        onClick={() => setIsNavOpen(true)}
                        className="min-h-[44px] inline-flex items-center hover:text-white hover:underline transition-colors text-right"
                      >
                        {address}
                      </button>
                      <span className="block text-xs text-slate-500">חניה נגישה במקום</span>
                    </div>
                  </li>
                  <li className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-400">טלפון:</span>
                    <a href={`tel:${displayPhone}`} className="min-h-[44px] inline-flex items-center hover:text-white transition-colors">
                      <bdi dir="ltr">{displayPhone}</bdi>
                    </a>
                    {waPhone && (
                      <>
                        <span aria-hidden="true">•</span>
                        <a
                          href={`https://wa.me/${waPhone}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] inline-flex items-center text-emerald-400 hover:underline"
                        >
                          WhatsApp
                        </a>
                      </>
                    )}
                  </li>
                  <li>
                    <a href={`mailto:${email}`} className="min-h-[44px] inline-flex items-center gap-1 hover:text-white transition-colors">
                      <span>דוא&quot;ל:{'\u00A0'}</span><bdi dir="ltr">{email}</bdi>
                    </a>
                  </li>
                  <li className="flex items-start gap-2 pt-1 text-xs text-slate-400">
                    <Clock className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-0.5">
                      {footerHoursLines.map((line, i) => (
                        <p key={i}>{line}</p>
                      ))}
                    </div>
                  </li>
                </ul>
                <div className="pt-2">
                  <h5 className="text-xs text-slate-400 mb-2">עקבו אחרי הסטודיו</h5>
                  <div className="flex gap-3">
                    {safeInstagramHref && (
                      <a
                        href={safeInstagramHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white/5 flex items-center justify-center hover:bg-brand-primary hover:text-brand-dark transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] border border-white/10"
                        aria-label="עמוד האינסטגרם של יובל סטודיו"
                      >
                        <Instagram className="w-4 h-4" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
                <NavigationModal
                  isOpen={isNavOpen}
                  onClose={() => setIsNavOpen(false)}
                  address={address}
                  coordinates={coordinates}
                />
              </div>
            </div>

            {/* Bottom Sub-bar */}
            <div className="border-t border-white/5 pt-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-500">
              <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-right">
                <span aria-label={`© 2026 ${studioName}. כל הזכויות שמורות.`}>
                  <span aria-hidden="true">© 2026{'\u00A0'}{studioName}. כל הזכויות שמורות.</span>
                </span>
                <span className="hidden sm:inline text-white/10">|</span>
                <span>{businessName} ({registrationNumber})</span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                <Link to="/terms" className="min-h-[44px] inline-flex items-center hover:text-slate-300 transition-colors">תקנון</Link>
                <Link to="/privacy" className="min-h-[44px] inline-flex items-center hover:text-slate-300 transition-colors">פרטיות</Link>
                <Link to="/refunds" className="min-h-[44px] inline-flex items-center hover:text-slate-300 transition-colors">ביטולים</Link>
                <Link to="/shipping" className="min-h-[44px] inline-flex items-center hover:text-slate-300 transition-colors">משלוחים</Link>
                <Link to="/accessibility-statement" className="min-h-[44px] inline-flex items-center hover:text-slate-300 transition-colors">הצהרת נגישות</Link>
                <FooterCookieButton
                  className="min-h-[44px] inline-flex items-center hover:text-slate-300 transition-colors"
                  label="הגדרות עוגיות"
                />
              </div>
            </div>
          </div>
        </footer>
            <JewelryCartDrawer />
            <QuickBuyModal />
            <FloatingCartButton />
          </JewelryCartProvider>
      </Router>
    </AuthProvider>
    </CookieConsentProvider>
    </AccessibilityProvider>
  );
};

export default App;
