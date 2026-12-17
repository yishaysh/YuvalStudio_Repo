import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion';
import { Sparkles, X, Heart, RefreshCw, LogOut, AlertCircle, Calendar, ShoppingBag } from 'lucide-react';
import { api } from '../services/mockApi';
import { useNavigate } from 'react-router-dom';
import { Money } from '../components/Money';
import { getPainDisplay } from '../shared/serviceInfo';
import { pluralizeHebrew } from '../shared/validation';

const m = motion as any;

const SwipeCard = ({ card, active, onSwipe, zIndex, exitDirection }: any) => {
    const x = useMotionValue(0);
    const rotate = useTransform(x, [-200, 200], [-15, 15]);

    // Indicators mapping - Right is Like, Left is Nope
    const likeOpacity = useTransform(x, [20, 100], [0, 1]);
    const nopeOpacity = useTransform(x, [-20, -100], [0, 1]);

    const handleDragEnd = (event: any, info: any) => {
        const threshold = 100;
        if (info.offset.x > threshold) {
            onSwipe('right');
        } else if (info.offset.x < -threshold) {
            onSwipe('left');
        }
    };

    return (
        <m.div
            className="absolute inset-0 rounded-2xl overflow-hidden shadow-2xl bg-brand-dark border border-white/10 origin-bottom"
            style={{
                zIndex,
                x: active ? x : 0,
                rotate: active ? rotate : 0,
                scale: active ? 1 : 0.95,
                y: active ? 0 : 20,
                touchAction: 'none'
            }}
            initial={{ scale: 0.95, y: 30, opacity: 0 }}
            animate={{ scale: active ? 1 : 0.95, y: active ? 0 : 20, opacity: 1 }}
            exit={{
                x: exitDirection === 'right' ? 500 : -500,
                opacity: 0,
                rotate: exitDirection === 'right' ? 20 : -20,
                transition: { duration: 0.25, ease: [0.23, 1, 0.32, 1] }
            }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            drag={active ? "x" : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={1}
            onDragEnd={handleDragEnd}
        >
            <img src={card.image_url} alt="" className="w-full h-full object-cover pointer-events-none" draggable={false} />
            <div className="absolute inset-x-0 bottom-0 top-1/2 bg-gradient-to-t from-brand-dark via-brand-dark/70 to-transparent pointer-events-none" />

            <div className="absolute bottom-6 left-6 right-6 flex flex-col items-start pointer-events-none" dir="rtl">
                <h3 className="text-2xl font-serif text-white mb-1 drop-shadow-md text-right w-full">{card.name}</h3>
                <Money amount={card.price} className="text-brand-primary font-medium text-lg drop-shadow-md text-right w-full" />
                <div className="flex gap-3 mt-3 text-xs text-slate-300 w-full flex-row">
                    {(() => {
                        const pain = getPainDisplay(card.pain_level);
                        return pain ? (
                            <div className="bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10">
                                כאב {pain.label}
                            </div>
                        ) : null;
                    })()}
                    {Number(card.duration_minutes) > 0 && (
                        <div className="bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10">
                            {card.duration_minutes} דק&apos;
                        </div>
                    )}
                </div>
            </div>

            {/* Like/Nope Overlays */}
            {active && (
                <>
                    <m.div style={{ opacity: likeOpacity }} className="absolute top-8 left-8 w-16 h-16 border-4 border-green-500 text-green-500 rounded-full flex items-center justify-center rotate-[-15deg] bg-brand-dark/40 backdrop-blur-sm shadow-xl z-10 pointer-events-none">
                        <Heart className="w-8 h-8 fill-current" />
                    </m.div>
                    <m.div style={{ opacity: nopeOpacity }} className="absolute top-8 right-8 w-16 h-16 border-4 border-red-500 text-red-500 rounded-full flex items-center justify-center rotate-[15deg] bg-brand-dark/40 backdrop-blur-sm shadow-xl z-10 pointer-events-none">
                        <X className="w-8 h-8" />
                    </m.div>
                </>
            )}
        </m.div>
    );
};

const StyleMatcher: React.FC = () => {
    const [cards, setCards] = useState<any[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [likedItems, setLikedItems] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [isFeatureDisabled, setIsFeatureDisabled] = useState(false);
    const [isFinished, setIsFinished] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [retryKey, setRetryKey] = useState(0);
    const [exitDirection, setExitDirection] = useState<'left' | 'right'>('right');
    const isAdvancingRef = useRef(false);
    const navigate = useNavigate();

    useEffect(() => {
        let cancelled = false;
        const loadCards = async () => {
            setLoading(true);
            setError(null);
            setIsFeatureDisabled(false);
            try {
                const bootstrap = await api.getBootstrap();
                if (cancelled) return;

                if (bootstrap.settings?.enable_style_matcher === false) {
                    setIsFeatureDisabled(true);
                    setCards([]);
                    return;
                }

                const activeServices = (bootstrap.services || []).filter((s: any) => s && s.is_active !== false);
                const shuffled = [...activeServices].sort(() => 0.5 - Math.random());
                const selectedCards = shuffled.slice(0, 10);

                // Preload images to reduce flicker during card transitions
                await Promise.all(
                    selectedCards.map(card => {
                        if (!card.image_url) return Promise.resolve();
                        return new Promise((resolve) => {
                            const img = new Image();
                            img.src = card.image_url;
                            img.onload = resolve;
                            img.onerror = resolve;
                        });
                    })
                );

                if (cancelled) return;
                setCards(selectedCards);
                setCurrentIndex(0);
                setLikedItems([]);
                setIsFinished(false);
            } catch (err) {
                if (cancelled) return;
                console.error("Error loading style cards", err);
                setError('לא הצלחנו לטעון את סגנונות הפירסינג כרגע עקב בעיית תקשורת זמנית. ניתן לנסות שוב או לעבור ישירות לגלריה.');
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };
        loadCards();
        return () => {
            cancelled = true;
        };
    }, [retryKey]);

    const handleSwipe = useCallback((direction: 'left' | 'right') => {
        if (isAdvancingRef.current || currentIndex >= cards.length) return;

        isAdvancingRef.current = true;
        setExitDirection(direction);
        const currentCard = cards[currentIndex];

        if (direction === 'right' && currentCard) {
            setLikedItems(prev => (prev.some(item => item.id === currentCard.id) ? prev : [...prev, currentCard]));
        }

        window.setTimeout(() => {
            if (currentIndex + 1 >= cards.length) {
                setIsFinished(true);
            } else {
                setCurrentIndex(prev => prev + 1);
            }
            isAdvancingRef.current = false;
        }, 150);
    }, [cards, currentIndex]);

    useEffect(() => {
        if (loading || error || isFeatureDisabled || isFinished || cards.length === 0) return;
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'ArrowRight') handleSwipe('right');
            if (e.key === 'ArrowLeft') handleSwipe('left');
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [loading, error, isFeatureDisabled, isFinished, cards.length, handleSwipe]);

    const resetMatcher = () => {
        isAdvancingRef.current = false;
        setIsFinished(false);
        setCurrentIndex(0);
        setLikedItems([]);
    };

    const endMatcherEarly = () => {
        setIsFinished(true);
    };

    if (error) {
        return (
            <div className="min-h-screen flex items-center justify-center px-6 bg-brand-dark pt-24 pb-12" dir="rtl">
                <m.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    role="alert"
                    className="w-full max-w-md bg-white/5 border border-red-500/20 rounded-3xl p-8 backdrop-blur-xl text-center shadow-2xl"
                >
                    <div className="w-20 h-20 bg-red-500/10 text-red-400 rounded-full flex items-center justify-center mx-auto mb-6 relative">
                        <AlertCircle className="w-10 h-10" />
                    </div>
                    <h1 className="text-2xl font-serif text-white mb-3">לא הצלחנו לטעון את מתאים הסגנון</h1>
                    <p className="text-slate-400 mb-8 leading-relaxed text-sm">
                        {error}
                    </p>
                    <button
                        type="button"
                        onClick={() => setRetryKey(k => k + 1)}
                        className="min-h-[44px] flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-brand-primary text-brand-dark font-bold text-base hover:bg-white transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] shadow-lg"
                    >
                        <RefreshCw className="w-5 h-5" /> נסה שוב
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate('/jewelry')}
                        className="mt-3 min-h-[44px] flex items-center justify-center gap-2 w-full py-3.5 rounded-xl border border-white/10 text-slate-200 font-medium hover:bg-white/5 transition-colors"
                    >
                        <ShoppingBag className="w-4 h-4 text-brand-primary" /> מעבר לגלריית ההשראה והמלאי
                    </button>
                </m.div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-brand-dark text-slate-400" role="status" aria-label="טוען סגנונות...">
                <div className="w-8 h-8 border-2 border-brand-primary border-t-transparent animate-spin rounded-full"></div>
                <span className="text-sm">טוען סגנונות פירסינג...</span>
            </div>
        );
    }

    if (isFeatureDisabled || cards.length === 0) {
        return (
            <div className="min-h-screen flex items-center justify-center px-6 bg-brand-dark pt-24 pb-12" dir="rtl">
                <m.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="w-full max-w-md bg-white/5 border border-white/10 rounded-3xl p-8 backdrop-blur-xl text-center shadow-2xl space-y-5"
                >
                    <div className="w-16 h-16 bg-brand-primary/15 text-brand-primary rounded-full flex items-center justify-center mx-auto border border-brand-primary/30">
                        <Sparkles className="w-8 h-8" />
                    </div>
                    <h1 className="text-2xl font-serif text-white">
                        {isFeatureDisabled ? 'מתאים הסגנון אינו זמין כרגע' : 'אין סגנונות זמינים להצגה כרגע'}
                    </h1>
                    <p className="text-slate-400 text-sm leading-relaxed">
                        {isFeatureDisabled
                            ? 'כלי בחירת הסגנון מושבת כרגע בהגדרות הסטודיו. בינתיים ניתן לעיין בגלריית ההשראה או לקבוע תור ישירות.'
                            : 'לא נמצאו שירותים פעילים להצגה בכלי זה כרגע. ניתן לעיין בגלריה או לקבוע תור ישירות.'}
                    </p>
                    <div className="flex flex-col gap-3 pt-2">
                        <button
                            type="button"
                            onClick={() => navigate('/jewelry')}
                            className="min-h-[44px] flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-brand-primary text-brand-dark font-bold text-sm hover:bg-white transition-colors"
                        >
                            <ShoppingBag className="w-4 h-4" /> לגלריית ההשראה והמלאי
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate('/booking')}
                            className="min-h-[44px] flex items-center justify-center gap-2 w-full py-3.5 rounded-xl border border-white/10 text-slate-200 text-sm font-medium hover:bg-white/5 transition-colors"
                        >
                            <Calendar className="w-4 h-4 text-brand-primary" /> לקביעת תור בסטודיו
                        </button>
                    </div>
                </m.div>
            </div>
        );
    }

    if (isFinished) {
        return (
            <div className="min-h-screen pt-24 pb-12 px-6 flex flex-col items-center bg-brand-dark" dir="rtl">
                <m.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="w-full max-w-md bg-white/5 border border-white/10 rounded-2xl p-8 backdrop-blur-xl text-center"
                >
                    <div className="w-16 h-16 bg-brand-primary/20 text-brand-primary rounded-full flex items-center justify-center mx-auto mb-6">
                        <Sparkles className="w-8 h-8" />
                    </div>
                    <h2 className="text-2xl font-serif text-white mb-4">הבחירות שלך מוכנות!</h2>

                    {likedItems.length > 0 ? (
                        <>
                            <p className="text-slate-400 mb-6 text-sm leading-relaxed">
                                בחרת {pluralizeHebrew(likedItems.length, 'סגנון אחד', `${likedItems.length} סגנונות`)} שאהבת. ניתן להמשיך ישירות לקביעת תור עם הבחירות שלך או להתחיל סיבוב חדש.
                            </p>

                            <div className="grid grid-cols-3 gap-2 mb-6">
                                {likedItems.slice(0, 6).map((item, idx) => (
                                    <div key={item.id || idx} className="aspect-square rounded-lg overflow-hidden border border-white/10 relative">
                                        <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                                    </div>
                                ))}
                            </div>

                            <div className="space-y-3">
                                <button
                                    type="button"
                                    onClick={() => navigate('/booking', { state: { preSelectedServices: likedItems, skipAi: true } })}
                                    className="min-h-[44px] block w-full py-3.5 rounded-xl bg-brand-primary text-brand-dark font-bold hover:bg-white transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] shadow-lg"
                                >
                                    המשך לקביעת תור ({pluralizeHebrew(likedItems.length, 'סגנון אחד', `${likedItems.length} סגנונות`)})
                                </button>
                                <button
                                    type="button"
                                    onClick={resetMatcher}
                                    className="min-h-[44px] flex items-center justify-center gap-2 w-full py-3 rounded-xl border border-white/10 text-slate-300 text-sm hover:bg-white/5 transition-colors"
                                >
                                    <RefreshCw className="w-4 h-4" /> התחל מחדש
                                </button>
                            </div>
                        </>
                    ) : (
                        <>
                            <p className="text-slate-400 mb-8 text-sm leading-relaxed">
                                לא נבחרו סגנונות בסיבוב הזה. ניתן לנסות שוב או לקבוע תור להתייעצות אישית בסטודיו.
                            </p>
                            <div className="space-y-3">
                                <button
                                    type="button"
                                    onClick={resetMatcher}
                                    className="min-h-[44px] flex items-center justify-center gap-2 w-full py-3.5 rounded-xl border border-brand-primary text-brand-primary font-medium hover:bg-brand-primary/10 transition-[background-color,border-color,color,transform] duration-[160ms] ease-emil-out active:scale-[0.97]"
                                >
                                    <RefreshCw className="w-5 h-5" /> נסה שוב
                                </button>
                                <button
                                    type="button"
                                    onClick={() => navigate('/booking', { state: { skipAi: true } })}
                                    className="min-h-[44px] flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-sm font-medium transition-colors"
                                >
                                    <Calendar className="w-4 h-4 text-brand-primary" /> לקביעת תור בסטודיו
                                </button>
                            </div>
                        </>
                    )}
                </m.div>
            </div>
        );
    }

    const progressPercent = Math.round(((currentIndex + 1) / cards.length) * 100);

    return (
        <div className="min-h-[100dvh] flex flex-col items-center bg-brand-dark font-sans pt-24 pb-12 px-4 overflow-y-auto">
            <div className="w-full max-w-sm mb-3 flex items-center justify-between gap-3" dir="rtl">
                <div className="text-right">
                    <h1 className="text-2xl sm:text-3xl font-serif text-white flex items-center gap-2">
                        <Sparkles className="text-brand-primary w-6 h-6 shrink-0" />
                        מתאים הסגנון
                    </h1>
                    <p className="text-slate-400 mt-1 text-xs sm:text-sm leading-relaxed">
                        סמנו אהבתי או דלג (בהחלקה או בכפתורים למטה) לבחירת סגנונות לקראת התור.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={endMatcherEarly}
                    className="min-h-[44px] shrink-0 text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 px-3.5 py-2 rounded-full transition-colors flex items-center gap-1.5 text-xs border border-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                >
                    <span>סיום</span>
                    <LogOut className="w-4 h-4" />
                </button>
            </div>

            {/* Visible Progress Indicator */}
            <div className="w-full max-w-sm mb-4 space-y-1.5" dir="rtl">
                <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>כרטיס {currentIndex + 1} מתוך {cards.length}</span>
                    {likedItems.length > 0 && (
                        <span className="text-brand-primary font-medium">
                            נבחרו: {likedItems.length}
                        </span>
                    )}
                </div>
                <div
                    role="progressbar"
                    aria-valuenow={currentIndex + 1}
                    aria-valuemin={1}
                    aria-valuemax={cards.length}
                    aria-label={`התקדמות בבחירת סגנון: ${currentIndex + 1} מתוך ${cards.length}`}
                    className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden"
                >
                    <div
                        className="h-full bg-brand-primary transition-[width] duration-200 ease-out rounded-full"
                        style={{ width: `${progressPercent}%` }}
                    />
                </div>
            </div>

            <div className="relative w-full max-w-sm aspect-[3/4] sm:aspect-[4/5] perspective-1000 mt-1" dir="ltr">
                <AnimatePresence>
                    {cards.map((card, index) => {
                        if (index < currentIndex || index > currentIndex + 2) return null;

                        const isTop = index === currentIndex;

                        return (
                            <SwipeCard
                                key={card.id || index}
                                card={card}
                                active={isTop}
                                zIndex={cards.length - index}
                                onSwipe={handleSwipe}
                                exitDirection={exitDirection}
                            />
                        );
                    })}
                </AnimatePresence>
            </div>

            {/* Explicit Non-Swipe Controls (Accessible & >=44x44px) */}
            <div className="flex flex-row-reverse gap-8 mt-6 w-full max-w-sm justify-center px-4" dir="ltr">
                <button
                    type="button"
                    aria-label="דלג - פחות מתאים"
                    onClick={() => handleSwipe('left')}
                    className="min-w-[64px] min-h-[64px] px-4 py-2 bg-white/5 border border-white/10 rounded-full flex flex-col items-center justify-center text-red-400 hover:bg-red-400/20 hover:text-red-300 transition-[transform,background-color] duration-[160ms] ease-emil-out hover:scale-105 active:scale-[0.95] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                >
                    <X className="w-6 h-6" />
                    <span className="text-[11px] font-medium mt-0.5">דלג</span>
                </button>
                <button
                    type="button"
                    aria-label="אהבתי - הוסף לבחירות שלי"
                    onClick={() => handleSwipe('right')}
                    className="min-w-[64px] min-h-[64px] px-4 py-2 bg-brand-primary/15 border border-brand-primary/30 rounded-full flex flex-col items-center justify-center text-brand-primary hover:bg-brand-primary/30 transition-[transform,background-color] duration-[160ms] ease-emil-out hover:scale-105 active:scale-[0.95] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                >
                    <Heart className="w-6 h-6 fill-current" />
                    <span className="text-[11px] font-medium mt-0.5">אהבתי</span>
                </button>
            </div>
        </div>
    );
};

export default StyleMatcher;
