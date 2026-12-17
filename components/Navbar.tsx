import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, Lock, User, Sparkles, ShoppingBag } from 'lucide-react';
import { api } from '../services/mockApi';
import { useAuth } from '../contexts/AuthContext';
import { useJewelryCart } from '../contexts/JewelryCartContext';
import { LoginModal } from './LoginModal';
import { StudioLogoMark } from './StudioLogoMark';

const m = motion as any;

export const Navbar: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [showStyleMatcher, setShowStyleMatcher] = useState(false);
  const location = useLocation();
  const { user } = useAuth();
  const { openCart, totalCount } = useJewelryCart();

  useEffect(() => {
    setIsOpen(false);
  }, [location]);

  useEffect(() => {
    api
      .getBootstrap()
      .then((boot) => {
        setShowStyleMatcher(boot.settings.enable_style_matcher === true);
      })
      .catch(() => {});
  }, []);

  return (
    <>
      <nav
        aria-label="ניווט ראשי"
        className="fixed top-0 left-0 right-0 z-50 bg-brand-dark/80 backdrop-blur-lg border-b border-white/5 transition-colors duration-200 ease-emil-out"
      >
        <div className="container mx-auto px-3 sm:px-6 h-20 flex items-center justify-between gap-2">
          {/* Static Brand Mark & Label */}
          <Link to="/" className="group flex items-center gap-2 sm:gap-3 min-w-0">
            <StudioLogoMark
              aria-hidden="true"
              className="h-8 sm:h-10 w-auto shrink-0 text-brand-primary transition-[filter,color] duration-200 ease-emil-out group-hover:brightness-110 group-hover:drop-shadow-[0_0_8px_rgba(212,181,133,0.3)]"
            />
            <span className="text-base sm:text-xl font-serif text-white tracking-wide whitespace-nowrap truncate group-hover:text-brand-primary transition-colors">
              Yuval Studio
            </span>
          </Link>

          {/* Desktop Links */}
          <div className="hidden md:flex items-center gap-8 shrink-0">
            <div className="flex items-center gap-8">
              {[
                { label: 'שירותים', path: '/services' },
                { label: 'גלריה', path: '/jewelry' },
                { label: 'הוראות טיפול', path: '/aftercare' },
                ...(showStyleMatcher ? [{ label: "סטייל מאצ'ר ✨", path: '/style-matcher' }] : []),
              ].map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  className="text-sm font-medium text-slate-400 hover:text-white transition-colors relative group"
                >
                  {item.label}
                  <span className="absolute -bottom-1 left-0 w-full h-[1px] bg-brand-primary scale-x-0 origin-right transition-transform duration-200 ease-emil-out group-hover:scale-x-100"></span>
                </Link>
              ))}
            </div>

            <div className="w-[1px] h-6 bg-white/10 mx-2"></div>

            <Link
              to="/booking"
              className="px-6 py-2.5 bg-brand-primary text-brand-dark font-medium rounded-full hover:bg-brand-primaryHover transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] shadow-lg shadow-brand-primary/10"
            >
              הזמן תור
            </Link>

            {/* Desktop Cart Button */}
            <button
              type="button"
              onClick={openCart}
              title="סל תכשיטים"
              aria-label="סל תכשיטים"
              className="relative w-10 h-10 flex items-center justify-center rounded-full text-brand-primary bg-brand-primary/10 hover:bg-brand-primary hover:text-brand-dark transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] border border-brand-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              {totalCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-brand-primary text-brand-dark font-bold text-[11px] flex items-center justify-center shadow-lg">
                  {totalCount}
                </span>
              )}
            </button>

            {/* Admin / User Area */}
            {user ? (
              <Link
                to="/dashboard"
                title="אזור אישי"
                aria-label="אזור אישי"
                className="w-10 h-10 flex items-center justify-center rounded-full text-brand-primary bg-brand-primary/10 hover:bg-brand-primary hover:text-brand-dark transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] border border-brand-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <User className="w-4 h-4" aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setIsLoginOpen(true)}
                title="התחברות לאזור אישי"
                aria-label="התחברות לאזור אישי"
                className="w-10 h-10 flex items-center justify-center rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <User className="w-4 h-4" aria-hidden="true" />
              </button>
            )}

            <Link
              to="/admin"
              title="כניסת מנהל"
              aria-label="כניסת מנהל"
              className="w-10 h-10 flex items-center justify-center rounded-full text-slate-500 hover:text-brand-primary hover:bg-white/5 transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          {/* Mobile Controls */}
          <div className="md:hidden flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Mobile Cart Button */}
            <button
              type="button"
              onClick={openCart}
              title="סל תכשיטים"
              aria-label="סל תכשיטים"
              className="relative w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-brand-primary bg-brand-primary/10 hover:bg-brand-primary hover:text-brand-dark transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] border border-brand-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <ShoppingBag className="w-5 h-5" aria-hidden="true" />
              {totalCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-brand-primary text-brand-dark font-bold text-[11px] flex items-center justify-center shadow-lg">
                  {totalCount}
                </span>
              )}
            </button>

            {/* User Icon (Mobile) */}
            {user ? (
              <Link
                to="/dashboard"
                title="אזור אישי"
                aria-label="אזור אישי"
                className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-brand-primary bg-brand-primary/10 hover:bg-brand-primary hover:text-brand-dark transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] border border-brand-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <User className="w-5 h-5" aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setIsLoginOpen(true)}
                title="התחברות לאזור אישי"
                aria-label="התחברות לאזור אישי"
                className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <User className="w-5 h-5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              aria-expanded={isOpen}
              aria-label={isOpen ? 'סגור תפריט ניווט' : 'פתח תפריט ניווט ראשי'}
              className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-white hover:text-brand-primary transition-colors p-2 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              {isOpen ? <X className="w-6 h-6" aria-hidden="true" /> : <Menu className="w-6 h-6" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {isOpen && (
            <m.div
              initial={{ opacity: 0, transform: 'translateY(-16px)' }}
              animate={{ opacity: 1, transform: 'translateY(0px)' }}
              exit={{ opacity: 0, transform: 'translateY(-16px)' }}
              transition={{ ease: [0.23, 1, 0.32, 1], duration: 0.25 }}
              className="md:hidden bg-brand-dark/95 backdrop-blur-xl absolute top-20 left-0 right-0 border-b border-white/5 shadow-2xl h-[calc(100dvh-5rem)] overflow-y-auto pb-safe will-change-transform"
            >
              <div className="flex flex-col p-8 gap-8 items-center text-center pt-10">
                <m.div initial={{ opacity: 0, transform: 'translateY(-8px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} transition={{ ease: [0.23, 1, 0.32, 1], duration: 0.2, delay: 0.04 * 0 }}>
                  <Link to="/" className="text-2xl font-serif text-white hover:text-brand-primary transition-colors">דף הבית</Link>
                </m.div>
                <m.div initial={{ opacity: 0, transform: 'translateY(-8px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} transition={{ ease: [0.23, 1, 0.32, 1], duration: 0.2, delay: 0.04 * 1 }}>
                  <Link to="/booking" className="text-2xl font-serif text-white hover:text-brand-primary transition-colors">הזמן תור</Link>
                </m.div>
                <m.div initial={{ opacity: 0, transform: 'translateY(-8px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} transition={{ ease: [0.23, 1, 0.32, 1], duration: 0.2, delay: 0.04 * 2 }}>
                  <Link to="/services" className="text-2xl font-serif text-white hover:text-brand-primary transition-colors">שירותים ומחירים</Link>
                </m.div>
                <m.div initial={{ opacity: 0, transform: 'translateY(-8px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} transition={{ ease: [0.23, 1, 0.32, 1], duration: 0.2, delay: 0.04 * 3 }}>
                  <Link to="/jewelry" className="text-2xl font-serif text-white hover:text-brand-primary transition-colors">גלריה ותכשיטים</Link>
                </m.div>
                <m.div initial={{ opacity: 0, transform: 'translateY(-8px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} transition={{ ease: [0.23, 1, 0.32, 1], duration: 0.2, delay: 0.04 * 4 }}>
                  <Link to="/aftercare" className="text-2xl font-serif text-white hover:text-brand-primary transition-colors">הוראות טיפול</Link>
                </m.div>
                <m.div initial={{ opacity: 0, transform: 'translateY(-8px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} transition={{ ease: [0.23, 1, 0.32, 1], duration: 0.2, delay: 0.04 * 4 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      openCart();
                    }}
                    className="text-2xl font-serif text-brand-primary hover:text-white flex items-center justify-center gap-2 transition-colors"
                  >
                    <ShoppingBag className="w-6 h-6" aria-hidden="true" /> שקית תכשיטים {totalCount > 0 ? `(${totalCount})` : ''}
                  </button>
                </m.div>

                {showStyleMatcher && (
                  <m.div initial={{ opacity: 0, transform: 'translateY(-8px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} transition={{ ease: [0.23, 1, 0.32, 1], duration: 0.2, delay: 0.04 * 5 }}>
                    <Link to="/style-matcher" className="text-2xl font-serif text-brand-primary hover:text-white flex items-center gap-2 transition-colors">
                      <Sparkles className="w-5 h-5" aria-hidden="true" /> סטייל מאצ'ר
                    </Link>
                  </m.div>
                )}
                <div className="w-12 h-[1px] bg-white/10 my-2"></div>
                <m.div initial={{ opacity: 0, transform: 'translateY(-8px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} transition={{ ease: [0.23, 1, 0.32, 1], duration: 0.2, delay: 0.04 * 6 }}>
                  {user ? (
                    <Link to="/dashboard" className="text-xl font-serif text-brand-primary">אזור אישי</Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        setIsLoginOpen(true);
                      }}
                      className="text-xl font-serif text-slate-300 hover:text-white transition-colors"
                    >
                      התחברות
                    </button>
                  )}
                </m.div>
                <m.div initial={{ opacity: 0, transform: 'translateY(-8px)' }} animate={{ opacity: 1, transform: 'translateY(0px)' }} transition={{ ease: [0.23, 1, 0.32, 1], duration: 0.2, delay: 0.04 * 7 }}>
                  <Link
                    to="/admin"
                    className="text-sm text-slate-500 hover:text-white border border-white/10 px-6 py-2 rounded-full transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97]"
                  >
                    כניסת מנהל
                  </Link>
                </m.div>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </nav>
      <LoginModal isOpen={isLoginOpen} onClose={() => setIsLoginOpen(false)} />
    </>
  );
};
