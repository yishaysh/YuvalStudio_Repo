
import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Feather, Shield, CalendarClock, MessageCircle } from 'lucide-react';
import { SectionHeading, Card } from '../components/ui';
import { SmartImage } from '../components/SmartImage';
import { api } from '../services/mockApi';
import { getStudioWhatsAppPhone } from '../services/notifications';
import { DEFAULT_STUDIO_DETAILS } from '../constants';
import { isStudioCompletelyClosed } from '../shared/availability';

import { useAuth } from '../contexts/AuthContext';
import { AnimatedLogo } from '../components/AnimatedLogo';

const m = motion as any;

const HERO_CTA_BASE =
  'relative inline-flex items-center justify-center gap-2 min-w-[180px] min-h-[48px] px-6 py-3.5 sm:py-4 text-base sm:text-lg font-medium tracking-wide rounded-xl overflow-hidden shadow-lg hover:shadow-xl transition duration-[160ms] ease-emil-out active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark';

const Home: React.FC = () => {
  const [showStyleMatcher, setShowStyleMatcher] = useState(false);
  const [storyTitle, setStoryTitle] = useState<string>('');
  const [storyBody, setStoryBody] = useState<string>('');
  const [isCalendarClosed, setIsCalendarClosed] = useState(false);
  const [studioPhone, setStudioPhone] = useState(DEFAULT_STUDIO_DETAILS.phone);
  const { user, signInWithGoogle } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    api.getBootstrap().then(boot => {
      setShowStyleMatcher(boot.settings.enable_style_matcher === true);
      if (boot.settings.working_hours) {
        setIsCalendarClosed(isStudioCompletelyClosed(boot.settings.working_hours));
      }
      if (boot.settings.studio_details?.phone) {
        setStudioPhone(boot.settings.studio_details.phone);
      }
      const storyTitleFromDetails = boot.settings.studio_details?.studio_story_title;
      const storyBodyFromDetails = boot.settings.studio_details?.studio_story_body;
      if (storyTitleFromDetails) {
        setStoryTitle(storyTitleFromDetails);
      }
      if (storyBodyFromDetails) {
        setStoryBody(storyBodyFromDetails);
      }
    }).catch(() => {});
  }, []);

  const waPhone = getStudioWhatsAppPhone(studioPhone);

  return (
    <div className="min-h-screen bg-brand-dark text-white overflow-x-hidden font-sans">
      {/* Hero Section */}
      <section className="relative min-h-[calc(100svh-5rem)] py-8 md:py-12 flex items-center justify-center">
        {/* Background - Optimized Image */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          <SmartImage
            src="https://images.unsplash.com/photo-1598300042247-d088f8ab3a91?q=60&w=1280&auto=format&fit=crop"
            alt="אווירת סטודיו יובל פירסינג בוטיק"
            className="w-full h-full opacity-50 grayscale contrast-110"
            priority={true}
          />
          {/* Gradient Overlay */}
          <div className="absolute inset-0 bg-gradient-to-b from-brand-dark/95 via-brand-dark/10 to-brand-dark pointer-events-none"></div>
          {/* Radial vignette */}
          <div className="absolute inset-0 bg-radial-vignette opacity-40 pointer-events-none"></div>
        </div>

        <div className="container mx-auto px-4 sm:px-6 relative z-10 text-center">
          <div>
            <AnimatedLogo className="w-44 sm:w-56 md:w-72 lg:w-80 mx-auto mb-6 md:mb-8 text-brand-primary drop-shadow-[0_0_15px_rgba(212,181,133,0.3)]" />

            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brand-dark/60 backdrop-blur-md border border-white/20 mb-5 md:mb-6 shadow-lg">
              <Sparkles className="w-3 h-3 text-brand-primary" aria-hidden="true" />
              <span className="text-xs uppercase tracking-widest text-slate-200 font-medium">אומנות הגוף והנפש</span>
            </div>
            <h1
              aria-label="הסטודיו של יובל"
              className="text-4xl sm:text-5xl md:text-7xl lg:text-8xl font-serif mb-4 md:mb-6 leading-tight text-white tracking-tight drop-shadow-2xl"
            >
              <span aria-hidden="true">הסטודיו של{'\u00A0'}</span>
              <span aria-hidden="true" className="text-brand-primary italic">יובל</span>
            </h1>
            <p className="text-white text-base sm:text-lg md:text-2xl font-light max-w-2xl mx-auto mb-7 md:mb-9 leading-relaxed drop-shadow-lg text-shadow-sm">
              חלל אינטימי ומקצועי המוקדש לאסתטיקה ודיוק.
              <br className="hidden md:block" /> מוזמנת לחוויה של יופי, סטריליות ורוגע.
            </p>
            {isCalendarClosed && (
              <div
                role="status"
                className="max-w-2xl mx-auto mb-6 px-4 py-3 rounded-2xl bg-amber-500/15 border border-amber-400/30 backdrop-blur-md text-amber-100 text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-lg"
              >
                <CalendarClock className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
                <span>יומן התורים האונליין סגור זמנית — ניתן לתאם בוואטסאפ או להצטרף לרשימת ההמתנה</span>
              </div>
            )}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 flex-wrap">
              <Link
                to="/booking"
                className={`${HERO_CTA_BASE} bg-brand-primary text-brand-dark hover:bg-brand-primaryHover shadow-xl shadow-brand-primary/20`}
              >
                {isCalendarClosed ? 'רשימת המתנה / תיאום תור' : 'הזמיני תור'}
              </Link>
              {isCalendarClosed && waPhone && (
                <a
                  href={`https://wa.me/${waPhone}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${HERO_CTA_BASE} bg-emerald-500/20 backdrop-blur-sm border border-emerald-400/40 text-emerald-100 hover:bg-emerald-500/30`}
                >
                  <MessageCircle className="w-5 h-5" aria-hidden="true" />
                  תיאום בוואטסאפ
                </a>
              )}
              <Link
                to="/services"
                className={`${HERO_CTA_BASE} bg-brand-dark/40 backdrop-blur-sm border border-white/30 text-white hover:bg-white/20`}
              >
                גלי את השירותים
              </Link>
              {showStyleMatcher && (
                <Link
                  to="/style-matcher"
                  className={`${HERO_CTA_BASE} border border-brand-primary/50 text-brand-primary bg-brand-primary/5 hover:bg-brand-primary/10`}
                >
                  <Sparkles className="w-5 h-5" aria-hidden="true" /> סטייל מאצ'ר
                </Link>
              )}
            </div>

            {!user && (
              <div className="mt-6 md:mt-8 flex justify-center">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await signInWithGoogle();
                      navigate('/dashboard');
                    } catch (err) {
                      console.error('Google Sign-In failed:', err);
                    }
                  }}
                  className="flex items-center gap-2 min-h-[44px] text-sm text-slate-400 hover:text-white transition-colors bg-white/5 hover:bg-white/10 px-4 py-2 rounded-full border border-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
                  כניסה לאזור אישי עם Google
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-24 container mx-auto px-6 relative">
        <div className="absolute inset-0 bg-soft-glow opacity-30 pointer-events-none"></div>
        <SectionHeading title="הערכים שלנו" subtitle="סטנדרט חדש של איכות" />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            { icon: Shield, title: 'בטיחות מעל הכל', desc: 'סטריליזציה ברמה רפואית ומחטים חד-פעמיות לכל לקוחה.' },
            { icon: Feather, title: 'מגע עדין', desc: 'טכניקות ניקוב מדויקות להפחתת אי-נוחות ולתמיכה בהחלמה תקינה.' },
            { icon: Sparkles, title: 'תכשיטי יוקרה', desc: 'קולקציית זהב 14K וטיטניום ASTM F-136 המותאמת אישית לאנטומיה שלך.' }
          ].map((item, i) => (
            <m.div
              key={i}
              initial={{ opacity: 0, transform: "translateY(16px)" }}
              whileInView={{ opacity: 1, transform: "translateY(0px)" }}
              viewport={{ once: true, margin: "100px" }}
              transition={{ delay: i * 0.05, duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
              className="will-change-transform"
            >
              <Card className="h-full text-center hover:bg-brand-surface/80 transition-colors group border-transparent hover:border-brand-primary/20">
                <div className="w-12 h-12 bg-brand-dark rounded-2xl flex items-center justify-center mx-auto mb-6 text-brand-primary group-hover:scale-105 transition-transform duration-[160ms] ease-emil-out">
                  <item.icon className="w-6 h-6" aria-hidden="true" />
                </div>
                <h3 className="text-xl font-medium text-white mb-3">{item.title}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{item.desc}</p>
              </Card>
            </m.div>
          ))}
        </div>

        {/* U1 Studio Story (rendered only when configured by owner) */}
        {(storyTitle || storyBody) && (
          <div className="mt-16 max-w-3xl mx-auto">
            <Card className="p-8 bg-brand-surface/60 border-white/10 text-center space-y-4">
              {storyTitle && (
                <h2 className="text-2xl md:text-3xl font-serif text-white">{storyTitle}</h2>
              )}
              {storyBody && (
                <p className="text-slate-300 leading-relaxed whitespace-pre-line">{storyBody}</p>
              )}
            </Card>
          </div>
        )}
      </section>
    </div>
  );
};

export default Home;
