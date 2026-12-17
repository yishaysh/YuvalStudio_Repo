import React, { useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAccessibility } from '../../contexts/AccessibilityContext';
import { 
    Accessibility, X, Eye, Type, Link, RefreshCcw, ZoomIn, ZoomOut, Play, Square, Settings2 
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useDialogA11y } from '../../hooks/useDialogA11y';

export const AccessibilityMenu = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [anchorMode, setAnchorMode] = useState<'bottom-right' | 'top-left' | null>(null);
    const { settings, updateSetting, resetSettings } = useAccessibility();
    const navigate = useNavigate();
    const location = useLocation();
    const isBookingPage = location.pathname === '/booking';

    const closeMenu = useCallback(() => {
        setIsOpen(false);
        setAnchorMode(null);
    }, []);

    const handleToggleMenu = () => {
        if (isOpen) {
            closeMenu();
            return;
        }
        const isOtherDialogOpen = document.documentElement.dataset.dialogOpen === 'true';
        setAnchorMode(isOtherDialogOpen ? 'top-left' : 'bottom-right');
        setIsOpen(true);
    };

    const panelRef = useDialogA11y({ isOpen, onClose: closeMenu });

    const handleZoomIn = () => {
        if (settings.fontSize < 1.4) {
            updateSetting('fontSize', settings.fontSize + 0.1);
        }
    };

    const handleZoomOut = () => {
        if (settings.fontSize > 1) {
            updateSetting('fontSize', settings.fontSize - 0.1);
        }
    };

    return (
        <div
            data-a11y-anchored={anchorMode ?? undefined}
            className={`a11y-menu-anchor fixed right-4 sm:right-6 ${isOpen ? 'z-[125]' : 'z-[120] floating-widget-suppress-on-modal'} print:hidden transition-[bottom,top] duration-200 ease-emil-out ${
                isBookingPage ? 'bottom-[calc(5.5rem+env(safe-area-inset-bottom))] sm:bottom-6' : 'bottom-[calc(1.25rem+env(safe-area-inset-bottom))] sm:bottom-6'
            }`}
        >
            {/* Main Toggle Button */}
            <button
                type="button"
                data-a11y-trigger="true"
                onClick={handleToggleMenu}
                className={`a11y-menu-trigger w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-2xl transition-[background-color,border-color,transform] duration-[160ms] ease-emil-out active:scale-[0.97] focus:outline-none focus:ring-4 focus:ring-brand-primary/50 ${
                    isOpen ? 'bg-brand-surface border border-white/10 text-white' : 'bg-brand-primary text-brand-dark hover:scale-[1.03]'
                }`}
                aria-label="תפריט נגישות"
                aria-expanded={isOpen}
            >
                <Accessibility className="w-6 h-6 sm:w-7 sm:h-7" />
            </button>

            {/* Panel */}
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        ref={panelRef}
                        data-a11y-dialog="true"
                        role="dialog"
                        aria-modal="true"
                        aria-label="תפריט התאמות נגישות"
                        tabIndex={-1}
                        initial={{ opacity: 0, transform: anchorMode === 'top-left' ? "scale(0.95) translateY(-12px)" : "scale(0.95) translateY(12px)" }}
                        animate={{ opacity: 1, transform: "scale(1) translateY(0px)" }}
                        exit={{ opacity: 0, transform: anchorMode === 'top-left' ? "scale(0.95) translateY(-12px)" : "scale(0.95) translateY(12px)" }}
                        transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                        className={`absolute z-[125] bg-brand-surface/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden focus:outline-none w-[min(22rem,calc(100vw-1.5rem))] ${
                            anchorMode === 'top-left'
                                ? 'top-12 left-0 origin-top-left'
                                : 'bottom-16 right-0 origin-bottom-right'
                        }`}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between gap-2 p-4 border-b border-white/10 bg-brand-dark/50">
                            <h2 className="text-lg font-bold text-white flex items-center gap-2 min-w-0">
                                <Settings2 className="w-5 h-5 text-brand-primary shrink-0" />
                                <span className="min-w-0 leading-snug whitespace-normal">התאמות נגישות</span>
                            </h2>
                            <button
                                type="button"
                                onClick={closeMenu}
                                className="shrink-0 min-w-[44px] min-h-[44px] p-2 flex items-center justify-center hover:bg-white/10 text-slate-400 hover:text-white rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                                aria-label="סגור תפריט נגישות"
                            >
                                <X className="w-5 h-5 shrink-0" />
                            </button>
                        </div>

                        {/* Content */}
                        <div className="p-4 max-h-[65vh] overflow-y-auto space-y-4 custom-scrollbar">
                            
                            {/* Font Size controls */}
                            <div className="bg-white/5 rounded-xl p-3">
                                <span className="text-sm font-medium text-slate-300 mb-2 block leading-snug">גודל טקסט: {Math.round(settings.fontSize * 100)}%</span>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onClick={handleZoomIn}
                                        className="flex-1 min-w-[4.5rem] min-h-[44px] flex items-center justify-center gap-1.5 bg-white/5 hover:bg-white/10 disabled:opacity-50 text-white px-2.5 py-2 rounded-lg transition-colors whitespace-normal text-right leading-snug"
                                        disabled={settings.fontSize >= 1.4}
                                        aria-label="הגדל טקסט"
                                    >
                                        <ZoomIn className="w-4 h-4 shrink-0" />
                                        <span className="min-w-0">הגדל</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => updateSetting('fontSize', 1)}
                                        className="min-w-[3.75rem] min-h-[44px] px-2.5 py-2 flex items-center justify-center bg-white/5 hover:bg-white/10 text-white rounded-lg transition-colors border border-white/10 whitespace-normal leading-snug shrink-0"
                                        aria-label="אפס גודל טקסט"
                                    >
                                        100%
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleZoomOut}
                                        className="flex-1 min-w-[4.5rem] min-h-[44px] flex items-center justify-center gap-1.5 bg-white/5 hover:bg-white/10 disabled:opacity-50 text-white px-2.5 py-2 rounded-lg transition-colors whitespace-normal text-right leading-snug"
                                        disabled={settings.fontSize <= 1}
                                        aria-label="הקטן טקסט"
                                    >
                                        <ZoomOut className="w-4 h-4 shrink-0" />
                                        <span className="min-w-0">הקטן</span>
                                    </button>
                                </div>
                            </div>

                            {/* Toggles */}
                            <div className="space-y-2">
                                <ToggleRow 
                                    active={settings.highContrast} 
                                    onClick={() => updateSetting('highContrast', !settings.highContrast)}
                                    icon={<Eye className="w-4 h-4" />}
                                    label="ניגודיות גבוהה"
                                    description="צבעים בולטים לקריאה נוחה"
                                />
                                <ToggleRow 
                                    active={settings.grayscale} 
                                    onClick={() => updateSetting('grayscale', !settings.grayscale)}
                                    icon={<div className="w-4 h-4 rounded-full bg-gradient-to-r from-gray-300 to-gray-600"></div>}
                                    label="גווני אפור"
                                    description="ביטול צבעים ססגוניים באתר"
                                />
                                <ToggleRow 
                                    active={settings.readableFont} 
                                    onClick={() => updateSetting('readableFont', !settings.readableFont)}
                                    icon={<Type className="w-4 h-4" />}
                                    label="פונט קריא"
                                    description="שימוש בגופן מערכת פשוט"
                                />
                                <ToggleRow 
                                    active={settings.highlightLinks} 
                                    onClick={() => updateSetting('highlightLinks', !settings.highlightLinks)}
                                    icon={<Link className="w-4 h-4" />}
                                    label="הדגשת קישורים"
                                    description="קו תחתון לכל כפתור או קישור"
                                />
                                <ToggleRow 
                                    active={settings.stopAnimations} 
                                    onClick={() => updateSetting('stopAnimations', !settings.stopAnimations)}
                                    icon={settings.stopAnimations ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4" />}
                                    label="עצירת אנימציות"
                                    description="ביטול תנועות והנפשות שאינן חובה"
                                />
                            </div>

                            {/* Options */}
                            <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        resetSettings();
                                        closeMenu();
                                    }}
                                    className="w-full min-h-[44px] px-3 flex items-center justify-center gap-2 py-2.5 text-slate-400 hover:text-white hover:bg-white/5 rounded-xl transition-colors font-medium text-sm whitespace-normal text-right leading-snug"
                                >
                                    <RefreshCcw className="w-4 h-4 shrink-0" />
                                    <span className="min-w-0">איפוס כל ההגדרות</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        navigate('/accessibility-statement');
                                        closeMenu();
                                    }}
                                    className="w-full min-h-[44px] px-3 flex items-center justify-center gap-2 py-2.5 bg-brand-primary/10 text-brand-primary hover:bg-brand-primary/20 rounded-xl transition-colors font-medium text-sm border border-brand-primary/20 whitespace-normal text-right leading-snug"
                                >
                                    <span className="min-w-0">הצהרת נגישות מרכזית</span>
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

// Helper component for toggle rows
const ToggleRow = ({ active, onClick, icon, label, description }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string, description: string }) => {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`w-full min-h-[44px] whitespace-normal text-right leading-snug flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                active 
                ? 'bg-brand-primary/10 border-brand-primary/30 text-white' 
                : 'bg-white/5 border-transparent hover:bg-white/10 text-slate-300'
            }`}
            aria-pressed={active}
        >
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${active ? 'bg-brand-primary text-brand-dark' : 'bg-white/10 text-slate-400'}`}>
                {icon}
            </div>
            <div className="min-w-0 flex-1 flex flex-col text-right">
                <span className="font-semibold text-sm leading-snug break-words">{label}</span>
                <span className="text-xs text-slate-400 mt-0.5 leading-snug break-words">{description}</span>
            </div>
            <div className={`w-10 h-6 rounded-full flex items-center p-1 transition-colors shrink-0 ${active ? 'bg-brand-primary' : 'bg-white/20'}`}>
                <div className={`w-4 h-4 bg-white rounded-full transition-transform ${active ? '-translate-x-4 shadow-sm' : 'translate-x-0'}`} />
            </div>
        </button>
    );
};
