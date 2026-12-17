import React, { useEffect, useState } from 'react';
import { Card, Button } from '../components/ui';
import { api } from '../services/mockApi';
import { Service } from '../types';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CalendarClock, MessageCircle } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { Money } from '../components/Money';
import {
  extractHealingTime,
  getPainDisplay,
  getServiceFallbackInfo,
  translateCategoryHe,
} from '../shared/serviceInfo';
import { isStudioCompletelyClosed } from '../shared/availability';
import { toWhatsAppPhone972 } from '../shared/validation';
import { DEFAULT_STUDIO_DETAILS } from '../constants';

const m = motion as any;

const ServicesPage: React.FC = () => {
  const [services, setServices] = useState<Service[]>([]);
  const [showPainLevel, setShowPainLevel] = useState(true);
  const [isStudioClosed, setIsStudioClosed] = useState(false);
  const [studioPhone, setStudioPhone] = useState(DEFAULT_STUDIO_DETAILS.phone);
  const navigate = useNavigate();

  useEffect(() => {
    api
      .getBootstrap()
      .then((boot) => {
        setServices(boot.services.filter((s) => s.is_active !== false));
        setShowPainLevel(boot.settings?.show_pain_level !== false);
        setIsStudioClosed(isStudioCompletelyClosed(boot.settings?.working_hours));
        if (boot.settings?.studio_details?.phone) {
          setStudioPhone(boot.settings.studio_details.phone);
        }
      })
      .catch(() => {
        api.getServices().then(setServices).catch(() => {});
      });
  }, []);

  const handleBookService = (service: Service) => {
    navigate('/booking', { state: { preSelectedServices: [service] } });
  };

  const whatsappPhone = toWhatsAppPhone972(studioPhone || DEFAULT_STUDIO_DETAILS.phone);
  const whatsappUrl = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
    'היי יובל, אשמח לתאם תור או להצטרף לרשימת ההמתנה בסטודיו'
  )}`;

  return (
    <div className="pt-24 pb-20">
      <section className="relative py-20 bg-brand-surface/30 mb-14">
        <div className="container mx-auto px-6 text-center relative z-10">
          <m.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
            className="will-change-transform"
          >
            <h1 className="text-5xl font-serif text-white mb-6">השירותים שלנו</h1>
            <p className="text-slate-400 max-w-2xl mx-auto text-lg font-light">
              בחרי טיפול ממגוון שירותי הפירסינג המקצועיים שלנו, המבוצעים בסטנדרטים הגבוהים ביותר של היגיינה ואסתטיקה.
            </p>
          </m.div>
        </div>
      </section>

      <div className="container mx-auto px-6">
        {isStudioClosed && (
          <div
            role="status"
            className="mb-10 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 sm:p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3.5 text-right">
              <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-serif text-white">
                  הזמנת התורים אונליין סגורה זמנית
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  יומן התורים אינו פתוח להזמנה מקוונת כרגע. תוכלי לפנות ישירות ליובל בוואטסאפ לתיאום מועד או להצטרף לרשימת ההמתנה ולקבל עדכון ברגע שייפתחו תורים.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full lg:w-auto">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 lg:flex-none min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 text-emerald-200 font-medium text-sm flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <MessageCircle className="w-4 h-4" />
                <span>פנייה בוואטסאפ</span>
              </a>
              <button
                type="button"
                onClick={() => navigate('/booking')}
                className="flex-1 lg:flex-none min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-primaryHover text-brand-dark font-bold text-sm flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <span>הצטרפי לרשימת ההמתנה</span>
              </button>
            </div>
          </div>
        )}

        <h2 className="sr-only">רשימת טיפולי הפירסינג והמחירים</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {services.map((service, i) => {
            const fallbackInfo = getServiceFallbackInfo(service.name);
            const pain = showPainLevel ? getPainDisplay(service.pain_level) : null;
            const healing = extractHealingTime(service) || fallbackInfo?.healingTime || null;
            const rawDesc = typeof service.description === 'string' ? service.description.trim() : '';
            const descWithoutHealing = rawDesc
              .replace(/(?:זמן החלמה(?:\s+משוער)?|החלמה(?:\s+מלאה)?)\s*:\s*[^.;\n]+[.;]?/gi, '')
              .trim();
            const description =
              descWithoutHealing.length >= 12
                ? rawDesc
                : fallbackInfo?.description || rawDesc;
            const categoryLabel = translateCategoryHe(service.category, service.name);

            return (
              <m.div
                key={service.id}
                initial={{ opacity: 0, transform: 'translateY(16px)' }}
                whileInView={{ opacity: 1, transform: 'translateY(0px)' }}
                viewport={{ once: true, margin: '50px' }}
                transition={{ delay: i * 0.04, duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
                className="will-change-transform"
              >
                <Card className="h-full flex flex-col">
                  <div className="aspect-square w-full mb-6 overflow-hidden rounded-lg bg-brand-dark/50">
                    <SmartImage
                      src={service.image_url}
                      alt={service.name}
                      className="w-full h-full opacity-90"
                    />
                  </div>
                  <div className="mb-1.5">
                    <span className="inline-block text-[11px] font-medium text-brand-primary/90 bg-brand-primary/10 border border-brand-primary/20 px-2.5 py-0.5 rounded-full">
                      {categoryLabel}
                    </span>
                  </div>
                  <div className="flex justify-between items-start gap-3 mb-3">
                    <h3 className="text-xl font-medium text-white">{service.name}</h3>
                    <Money amount={service.price} className="text-brand-primary font-serif text-lg shrink-0" />
                  </div>
                  {(pain || healing || Number(service.duration_minutes) > 0) && (
                    <div className="flex flex-wrap gap-2 mb-3 text-xs text-slate-300">
                      {Number(service.duration_minutes) > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10">
                          {service.duration_minutes} דק&apos;
                        </span>
                      )}
                      {pain && (
                        <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10">
                          כאב {pain.label}
                        </span>
                      )}
                      {healing && (
                        <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10">
                          החלמה משוערת: {healing}
                        </span>
                      )}
                    </div>
                  )}
                  <p className="text-slate-400 text-sm mb-6 flex-grow leading-relaxed">
                    {description}
                  </p>
                  <div className="w-full">
                    <Button
                      variant="outline"
                      className="w-full hover:bg-brand-primary hover:text-brand-dark"
                      onClick={() => handleBookService(service)}
                    >
                      {isStudioClosed ? 'לתיאום / רשימת המתנה' : 'הזמיני תור'}
                    </Button>
                  </div>
                </Card>
              </m.div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default ServicesPage;
