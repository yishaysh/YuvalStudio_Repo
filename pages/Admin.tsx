import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    LayoutDashboard, Calendar, Settings, Image as ImageIcon, Ticket,
    Search, Filter, X, Check, Trash2, Edit2, Plus, LogOut, Save,
    ChevronRight, ChevronLeft, ChevronDown, ChevronUp, Loader2, Clock, Activity, DollarSign,
    Users, Info, ArrowUpDown, Send, FileText, Tag, Lock, CalendarPlus, RefreshCw, AlertCircle, CheckCircle2, Wand2, Sparkles, Box, AlertTriangle, Upload, PieChart, TrendingUp, TrendingDown, Bell, Zap, ToggleLeft, ToggleRight, ShoppingBag
} from 'lucide-react';
import { api, ApiError, TimeSlot } from '../services/mockApi';
import { useAuth } from '../contexts/AuthContext';
import { formatMinutesToHHMM, parseTimeEndpointToMinutes, DEFAULT_BOOKING_HORIZON_DAYS } from '../shared/availability';
import { formatILS } from '../shared/money';
import { AUTHORITATIVE_SHIPPING_POLICY } from '../shared/shipping';
import { Appointment, Service, StudioSettings, Coupon, Expense, WaitlistRequest } from '../types';
import { Button, Card, Input, Modal, ConfirmationModal, SectionHeading } from '../components/ui';
// @ts-ignore
import { jsPDF } from 'jspdf';
// @ts-ignore
import html2canvas from 'html2canvas';
import { DEFAULT_STUDIO_DETAILS, JEWELRY_CATALOG } from '../constants';
import { calendarService } from '../services/calendarService';
import CheckoutModal from '../components/dashboard/CheckoutModal';
import { QuickSaleModal } from '../components/dashboard/QuickSaleModal';
import { ReceiptModal } from '../components/dashboard/ReceiptModal';
import { JewelryOrdersTab } from '../components/dashboard/JewelryOrdersTab';

const m = motion as any;

// --- Toast Component ---
const Toast = ({ message, type, onClose }: { message: string, type: 'success' | 'error', onClose: () => void }) => {
    useEffect(() => {
        const timer = setTimeout(onClose, 4000);
        return () => clearTimeout(timer);
    }, [onClose]);

    return (
        <m.div
            initial={{ opacity: 0, transform: "translateY(50px) scale(0.9)" }}
            animate={{ opacity: 1, transform: "translateY(0px) scale(1)" }}
            exit={{ opacity: 0, transform: "translateY(20px) scale(0.9)" }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-3 px-6 py-4 rounded-xl shadow-2xl backdrop-blur-md border ${type === 'success'
                ? 'bg-emerald-500/90 text-white border-emerald-400/50'
                : 'bg-red-500/90 text-white border-red-400/50'
                }`}
        >
            {type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            <span className="font-medium text-sm">{message}</span>
            <button onClick={onClose} className="ml-2 hover:bg-white/20 rounded-full p-1 transition-colors duration-150 ease-out active:scale-[0.95]">
                <X className="w-4 h-4" />
            </button>
        </m.div>
    );
};

// --- Helper Functions ---
const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
const getFirstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();
const isToday = (date: Date) => {
    const today = new Date();
    return date.getDate() === today.getDate() &&
        date.getMonth() === today.getMonth() &&
        date.getFullYear() === today.getFullYear();
};

const DEFAULT_WHATSAPP_TEMPLATES = {
    booking_confirmation: `💎 *אישור תור - הסטודיו של יובל* 💎

היי {client_name}, שמחים לאשר את התור שלך!

🗓 *תאריך:* {date}
⌚ *שעה:* {time}
📍 *כתובת:* {address}
💫 *טיפול:* {service}

נתראה בקרוב! ✨`,

    appointment_reminder: `*תזכורת לתור* ⏰

היי {client_name},
רצינו להזכיר לך לגבי התור שקבעת לסטודיו של יובל:

📅 *מחר בשעה:* {time}
📍 *כתובת:* {address}

מחכים לראותך! 🙏`,

    booking_cancellation: `⛔ *עדכון לגבי התור שלך*

היי {client_name},
לצערנו התור שנקבע לתאריך {date} בשעה {time} בוטל.

📝 *סיבת הביטול:* {reason}

ניתן לקבוע מחדש דרך האתר בכל עת.`,

    booking_pending: `⏳ *התור שלך בבדיקה*

היי {client_name},
קיבלנו את בקשתך לתור בסטודיו של יובל לתאריך {date}.

נעדכן ברגע שהתור יאושר סופית. 🕊️`
};

const sendWhatsapp = (apt: any, type: 'status_update' | 'reminder', settings?: StudioSettings) => {
    let msg = '';
    const date = new Date(apt.start_time).toLocaleDateString('he-IL');
    const time = new Date(apt.start_time).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
    const address = settings?.studio_details?.address || DEFAULT_STUDIO_DETAILS.address;
    const templates = settings?.whatsapp_templates || {};

    const replaceVars = (template: string) => {
        return template
            .replace(/{client_name}/g, apt.client_name)
            .replace(/{date}/g, date)
            .replace(/{time}/g, time)
            .replace(/{address}/g, address)
            .replace(/{service}/g, apt.service_name || 'פירסינג')
            .replace(/{reason}/g, apt.notes?.match(/סיבת ביטול: (.*?)(\n|$)/)?.[1] || '');
    };

    if (type === 'reminder') {
        msg = replaceVars(templates.appointment_reminder || DEFAULT_WHATSAPP_TEMPLATES.appointment_reminder);
    } else {
        switch (apt.status) {
            case 'confirmed':
                msg = replaceVars(templates.booking_confirmation || DEFAULT_WHATSAPP_TEMPLATES.booking_confirmation);
                break;
            case 'cancelled':
                msg = replaceVars(templates.booking_cancellation || DEFAULT_WHATSAPP_TEMPLATES.booking_cancellation);
                break;
            default: // pending
                msg = replaceVars(templates.booking_pending || DEFAULT_WHATSAPP_TEMPLATES.booking_pending);
        }
    }

    if (!apt.client_phone) return;
    const phone = apt.client_phone.startsWith('0') ? `972${apt.client_phone.substring(1)}` : apt.client_phone;
    const cleanPhone = phone.replace(/\D/g, '');

    const url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
};


// --- SHARED COMPONENTS ---

// --- User Profile Modal ---
const UserProfileModal = ({ user, isOpen, onClose, appointments }: any) => {
    const [fullProfile, setFullProfile] = useState<any>(null);

    useEffect(() => {
        const fetchProfile = async () => {
            if (user?.client_id && isOpen) {
                try {
                    const data = await api.getAdminProfile(user.client_id);
                    if (data) setFullProfile(data);
                } catch (e) {
                    console.error('Failed to load profile', e);
                }
            } else {
                setFullProfile(null);
            }
        };
        fetchProfile();
    }, [user, isOpen]);

    if (!isOpen || !user) return null;

    const userAppointments = appointments.filter((apt: any) =>
        (user.client_id && apt.client_id === user.client_id) || 
        (user.client_phone && apt.client_phone === user.client_phone)
    ).sort((a: any, b: any) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());

    const totalApts = userAppointments.length;
    const cancelled = userAppointments.filter((a: any) => a.status === 'cancelled').length;
    const completed = userAppointments.filter((a: any) => ['confirmed', 'completed'].includes(a.status)).length;
    // Calculate total revenue from this user
    const revenue = userAppointments.reduce((sum: number, apt: any) => sum + (apt.final_price || apt.services?.price || 0), 0);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="פרופיל לקוח">
            <div className="space-y-6">
                {/* Header */}
                <div className="flex flex-col items-center justify-center p-6 bg-white/5 rounded-2xl border border-white/10">
                    <div className="w-24 h-24 rounded-full bg-brand-primary/10 border-2 border-brand-primary/30 flex items-center justify-center overflow-hidden mb-4 shadow-lg shadow-brand-primary/10">
                        {user.client_avatar_url ? (
                            <img src={user.client_avatar_url} alt={user.client_name} className="w-full h-full object-cover" />
                        ) : (
                            <span className="text-3xl font-serif text-brand-primary">{user.client_name?.charAt(0)}</span>
                        )}
                    </div>
                    <h2 className="text-2xl font-serif text-white">{user.client_name}</h2>
                    <div className="flex items-center gap-2 text-slate-400 mt-1">
                        <span className="text-sm">{user.client_phone}</span>
                        {user.client_email && <span className="text-xs">• {user.client_email}</span>}
                    </div>

                    {fullProfile && (
                        <div className="flex gap-3 mt-4 justify-center flex-wrap">
                            {fullProfile.auth_provider === 'google' ? (
                                <span className="text-xs bg-white/10 text-white px-2 py-1 rounded border border-white/20 flex items-center gap-1">
                                    <svg className="w-3 h-3" viewBox="0 0 24 24"><path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg> Google Login
                                </span>
                            ) : fullProfile.auth_provider === 'email' ? (
                                <span className="text-xs bg-brand-primary/10 text-brand-primary px-2 py-1 rounded border border-brand-primary/20">
                                    Email Login
                                </span>
                            ) : null}

                            {fullProfile.referral_code && (
                                <span className="text-xs bg-purple-500/10 text-purple-400 px-2 py-1 rounded border border-purple-500/20">
                                    קוד הפניה: {fullProfile.referral_code}
                                </span>
                            )}
                            
                            {fullProfile.referred_by && (
                                <span className="text-xs bg-slate-500/10 text-slate-400 px-2 py-1 rounded border border-slate-500/20">
                                    הגיע דרך: {fullProfile.referred_by}
                                </span>
                            )}

                            {Number(fullProfile.credit_balance) > 0 && (
                                <span className="text-xs bg-emerald-500/10 text-emerald-400 px-2 py-1 rounded border border-emerald-500/20 font-bold">
                                    יתרת קרדיט: ₪{fullProfile.credit_balance}
                                </span>
                            )}
                        </div>
                    )}

                    {/* Stats Grid */}
                    <div className="grid grid-cols-3 gap-4 w-full mt-6">
                        <div className="text-center p-3 bg-brand-dark/50 rounded-xl border border-white/5">
                            <div className="text-xl font-bold text-white">{totalApts}</div>
                            <div className="text-[10px] text-slate-500 uppercase tracking-wider">סה"כ תורים</div>
                        </div>
                        <div className="text-center p-3 bg-brand-dark/50 rounded-xl border border-white/5">
                            <div className="text-xl font-bold text-emerald-400">{completed}</div>
                            <div className="text-[10px] text-slate-500 uppercase tracking-wider">הושלמו</div>
                        </div>
                        <div className="text-center p-3 bg-brand-dark/50 rounded-xl border border-white/5">
                            <div className="text-xl font-bold text-brand-primary">₪{revenue}</div>
                            <div className="text-[10px] text-slate-500 uppercase tracking-wider">הכנסות</div>
                        </div>
                    </div>
                </div>

                {/* Recent History */}
                <div>
                    <h3 className="text-lg font-serif text-white mb-3">היסטוריית טיפולים</h3>
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                        {userAppointments.length > 0 ? userAppointments.map((apt: any) => (
                            <div key={apt.id} className="flex items-center justify-between p-3 bg-white/5 rounded-lg border border-white/5 hover:border-brand-primary/30 transition-colors">
                                <div className="flex items-center gap-3">
                                    <div className={`w-2 h-2 rounded-full ${['confirmed', 'completed'].includes(apt.status) ? 'bg-emerald-500' : apt.status === 'cancelled' ? 'bg-red-500' : 'bg-amber-500'}`}></div>
                                    <div>
                                        <div className="text-sm font-medium text-white">
                                            {apt.service_name || 'שירות כללי'}
                                            {apt.cart_items && apt.cart_items.length > 0 && (
                                                <span className="text-xs text-brand-primary mr-2 opacity-80 font-normal">
                                                    (+ {apt.cart_items.map((c: any) => c.quantity > 1 ? `${c.name} x${c.quantity}` : c.name).join(', ')})
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-xs text-slate-500">{new Date(apt.start_time).toLocaleDateString('he-IL')} • {new Date(apt.start_time).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}</div>
                                    </div>
                                </div>
                                <div className="text-sm font-bold text-brand-primary">₪{apt.final_price || apt.services?.price || '-'}</div>
                            </div>
                        )) : (
                            <div className="text-center py-8 text-slate-500 text-sm">אין היסטוריית טיפולים</div>
                        )}
                    </div>
                </div>
            </div>
        </Modal>
    );
};

const AnatomyReviewModal = ({ apt, isOpen, onClose, onRefresh }: any) => {
    const [comment, setComment] = useState(apt?.anatomy_review_comment || '');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (apt) setComment(apt.anatomy_review_comment || '');
    }, [apt]);

    const handleSave = async (status: 'approved' | 'rejected') => {
        if (!apt) return;
        setIsSaving(true);
        try {
            await api.updateAppointment(apt.id, {
                anatomy_status: status,
                anatomy_review_comment: comment
            });
            if (onRefresh) onRefresh(apt.id, apt.status);
            onClose();
        } catch (e) {
            console.error(e);
            alert('שגיאה בשמירת הבדיקה');
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen || !apt) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`בדיקת אנטומיה - ${apt.client_name}`}>
            <div className="space-y-4">
                <div className="w-full h-64 bg-black rounded-xl overflow-hidden flex items-center justify-center border border-white/10">
                    <img src={apt.anatomy_image_url} alt="Anatomy" className="max-w-full max-h-full object-contain" />
                </div>

                <div className="space-y-2">
                    <label className="text-sm text-slate-400">הערות לבדיקה</label>
                    <textarea
                        className="w-full bg-brand-dark/50 border border-white/10 rounded-lg p-3 text-sm text-white focus:border-brand-primary outline-none min-h-[100px]"
                        placeholder="לדוגמה: המבנה קטן מהרגיל, כדאי לשקול מיקום חלופי..."
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                    />
                </div>

                <div className="flex gap-3 pt-4 border-t border-white/10">
                    <Button
                        onClick={() => handleSave('approved')}
                        disabled={isSaving}
                        className="flex-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 gap-2"
                    >
                        {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                        מאשר התאמה
                    </Button>
                    <Button
                        onClick={() => handleSave('rejected')}
                        disabled={isSaving}
                        className="flex-1 bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 gap-2"
                    >
                        {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                        המבנה לא מתאים
                    </Button>
                </div>

                <div className="text-center mt-2">
                    <button
                        onClick={() => {
                            const number = apt.client_phone.startsWith('0') ? `972${apt.client_phone.substring(1)}` : apt.client_phone;
                            const cleanPhone = number.replace(/\D/g, '');
                            const msg = `היי ${apt.client_name}, בדקתי את תמונת האוזן ששלחת עבור התור שקבעת: \n\n${comment}\n\nנא לעדכן אותי כאן איך תרצי/ה להמשיך!`;
                            window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
                        }}
                        className="flex items-center justify-center gap-1.5 text-xs text-brand-primary hover:text-white transition-colors underline decoration-dotted underline-offset-4 w-full"
                    >
                        <Send className="w-3 h-3" />
                        שלח הודעת וואטסאפ ללקוח עם ההערות
                    </button>
                </div>
            </div>
        </Modal>
    );
};

const EditTimeModal = ({ apt, isOpen, onClose, onRefresh, settings }: any) => {
    const [selectedDate, setSelectedDate] = useState<Date | null>(null);
    const [selectedTime, setSelectedTime] = useState<string>('');
    const [durationStr, setDurationStr] = useState<string>('30');
    const [availableSlots, setAvailableSlots] = useState<TimeSlot[]>([]);
    const [isLoadingSlots, setIsLoadingSlots] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (apt && isOpen) {
            const startDate = new Date(apt.start_time);
            setSelectedDate(startDate);
            setSelectedTime(`${startDate.getHours().toString().padStart(2, '0')}:${startDate.getMinutes().toString().padStart(2, '0')}`);

            // Calculate original duration
            const endDate = new Date(apt.end_time);
            if (!isNaN(endDate.getTime())) {
                const diffMins = Math.round((endDate.getTime() - startDate.getTime()) / 60000);
                if (diffMins > 0) {
                    setDurationStr(diffMins.toString());
                } else {
                    setDurationStr('30'); // Fallback if calc fails or is 0
                }
            } else {
                setDurationStr('30'); // Fallback if no end_time originally
            }
        }
    }, [apt, isOpen]);

    useEffect(() => {
        if (selectedDate && isOpen) {
            setIsLoadingSlots(true);
            const dateKey = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`;
            api.getAvailability(dateKey, Number(durationStr) || 30).then(slots => {
                setAvailableSlots(slots);
                setIsLoadingSlots(false);
            });
        }
    }, [selectedDate, isOpen, durationStr]);

    // Validation for enough slots (copied conceptually from Booking.tsx)
    const isSlotValid = useCallback((startIndex: number, durationMins: number) => {
        const slotsNeeded = Math.ceil(durationMins / 30);
        if (startIndex + slotsNeeded > availableSlots.length) return false;

        let isValid = true;
        for (let i = 0; i < slotsNeeded; i++) {
            const slot = availableSlots[startIndex + i];
            // Only consider it busy if it's NOT the current appointment AND it's not available
            if (!slot?.available) {
                isValid = false;
            }
        }
        return isValid;
    }, [availableSlots]);

    const handleSave = async () => {
        if (!apt || !selectedDate || !selectedTime) return;
        setIsSaving(true);

        try {
            const [hours, minutes] = selectedTime.split(':').map(Number);
            const newStart = new Date(selectedDate);
            newStart.setHours(hours, minutes, 0, 0);

            const success = await api.updateAppointmentTime(apt.id, newStart.toISOString(), Number(durationStr));
            if (success) {
                if (onRefresh) onRefresh();
                onClose();
            } else {
                alert('שגיאה בשמירת הזמנים החדשים במסד הנתונים');
            }
        } catch (e) {
            console.error(e);
            alert('שגיאה בתהליך השמירה');
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen || !apt) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`עריכת זמני תור - ${apt.client_name}`}>
            <div className="space-y-6">
                <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-300">בחר תאריך חדש</label>
                    <input
                        type="date"
                        value={selectedDate ? selectedDate.toISOString().split('T')[0] : ''}
                        onChange={(e) => {
                            if (e.target.valueAsDate) setSelectedDate(e.target.valueAsDate);
                        }}
                        className="w-full bg-brand-dark/50 border border-white/10 rounded-lg p-3 text-white outline-none focus:border-brand-primary"
                    />
                </div>

                <div className="space-y-3">
                    <label className="text-sm font-medium text-slate-300">אורך הטיפול החדש</label>
                    <div className="flex gap-2">
                        {['15', '30', '45', '60'].map((mins) => (
                            <button
                                key={mins}
                                onClick={() => setDurationStr(mins)}
                                className={`flex-1 py-2 rounded-lg border transition-colors ${durationStr === mins ? 'bg-brand-primary text-brand-dark border-brand-primary' : 'bg-transparent text-slate-300 border-white/10 hover:border-brand-primary/50'}`}
                            >
                                {mins} דק׳
                            </button>
                        ))}
                    </div>
                </div>

                <div className="space-y-3">
                    <label className="text-sm font-medium text-slate-300">בחר שעה</label>
                    {isLoadingSlots ? (
                        <div className="text-center py-4 text-slate-400 text-sm">טוען שעות...</div>
                    ) : availableSlots.length === 0 ? (
                        <div className="text-center py-4 text-rose-400 text-sm bg-rose-500/10 rounded-lg border border-rose-500/20">הסטודיו סגור ביום זה</div>
                    ) : (
                        <div className="grid grid-cols-4 gap-2 max-h-[160px] overflow-y-auto custom-scrollbar pr-2">
                            {availableSlots.map((slot, i) => {
                                // Since we are editing an EXISTING appointment, we should technically allow them to check their own time.
                                // But simple available check is fine for now; if they try to keep the exact same time, it might show "busy" because their own appt blocks it.
                                // We'll just let them pick any time for admin overrides, or we can just apply styling.
                                const isCurrentApptTime = slot.time === new Date(apt.start_time).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', hour12: false });

                                return (
                                    <button
                                        key={slot.time}
                                        onClick={() => setSelectedTime(slot.time)}
                                        className={`py-2 px-1 rounded-lg text-sm border transition-[background-color,border-color,color] duration-150 ease-out active:scale-[0.98]
                                            ${selectedTime === slot.time
                                                ? 'bg-brand-primary border-brand-primary text-brand-dark shadow-[0_0_15px_rgba(212,181,133,0.3)]'
                                                : isCurrentApptTime
                                                    ? 'bg-white/10 border-brand-primary/50 text-brand-primary'
                                                    : !slot.available
                                                        ? 'bg-transparent border-white/5 text-slate-600'
                                                        : 'bg-transparent border-white/10 text-white hover:border-brand-primary/50'
                                            }
                                        `}
                                    >
                                        {slot.time}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="flex gap-3 pt-4 border-t border-white/10">
                    <Button
                        onClick={handleSave}
                        disabled={isSaving || !selectedDate || !selectedTime}
                        className="flex-1 bg-brand-primary text-brand-dark hover:bg-white"
                        isLoading={isSaving}
                    >
                        שמור זמנים חדשים
                    </Button>
                </div>
            </div>
        </Modal>
    );
};

const AppointmentsList = ({
    appointments,
    onStatusUpdate,
    onCancelRequest,
    onEditRequest,
    onDeleteRequest,
    filterId,
    onClearFilter,
    studioAddress,
    onDownloadPdf,
    showFilters = true,
    allServices = [],
    onSyncToCalendar,
    onBulkSync,
    onViewVisualPlan,
    onViewProfile,
    settings,
    onCompleteCheckout
}: any) => {
    const rowRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [dateRange, setDateRange] = useState({ start: '', end: '' });
    const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>({ key: 'start_time', direction: 'asc' });
    const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
    const [viewImage, setViewImage] = useState<string | null>(null);
    const [reviewApt, setReviewApt] = useState<any | null>(null);
    const [editTimeApt, setEditTimeApt] = useState<any | null>(null);
    const [receiptApt, setReceiptApt] = useState<any | null>(null);

    const toggleExpand = useCallback((id: string) => {
        setExpandedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    }, []);

    useEffect(() => {
        if (filterId) {
            setExpandedIds((prev) => {
                if (prev.has(filterId)) return prev;
                const next = new Set(prev);
                next.add(filterId);
                return next;
            });
        }
        if (filterId && rowRefs.current[filterId]) {
            setTimeout(() => {
                rowRefs.current[filterId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 500);
        }
    }, [filterId]);

    // Filtering
    const filteredAppointments = appointments.filter((apt: any) => {
        if (filterId && apt.id !== filterId) return false;
        if (statusFilter !== 'all' && apt.status !== statusFilter) return false;

        if (dateRange.start) {
            if (new Date(apt.start_time) < new Date(dateRange.start)) return false;
        }
        if (dateRange.end) {
            // End of day logic
            const end = new Date(dateRange.end);
            end.setHours(23, 59, 59, 999);
            if (new Date(apt.start_time) > end) return false;
        }
        return true;
    });

    // Sorting
    const sortedAppointments = [...filteredAppointments].sort((a: any, b: any) => {
        if (!sortConfig) return 0;
        const { key, direction } = sortConfig;

        let aValue = a[key];
        let bValue = b[key];

        // Handle specific keys
        if (key === 'created_at' || key === 'start_time') {
            aValue = new Date(aValue || 0).getTime();
            bValue = new Date(bValue || 0).getTime();
        }

        // Custom multi-level sort for default view
        if (key === 'start_time' && direction === 'asc') {
            const now = Date.now();
            const aIsPending = a.status === 'pending';
            const bIsPending = b.status === 'pending';
            const aIsFuture = aValue >= now && (a.status !== 'completed' && a.status !== 'cancelled');
            const bIsFuture = bValue >= now && (b.status !== 'completed' && b.status !== 'cancelled');

            // 1. Pending always on top
            if (aIsPending && !bIsPending) return -1;
            if (!aIsPending && bIsPending) return 1;

            // 2. Future uncompleted appointments next
            if (aIsFuture && !bIsFuture) return -1;
            if (!aIsFuture && bIsFuture) return 1;

            // 3. Both in same category (both pending, both future, or both past)
            if (aIsFuture || aIsPending) {
                // Future/Pending -> ascending (closer date first)
                if (aValue < bValue) return -1;
                if (aValue > bValue) return 1;
            } else {
                // Past/Completed/Cancelled -> descending (most recent first)
                if (aValue > bValue) return -1;
                if (aValue < bValue) return 1;
            }
            return 0;
        }

        // Standard sort for other columns
        if (aValue < bValue) return direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return direction === 'asc' ? 1 : -1;
        return 0;
    });

    const requestSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const SortIcon = ({ column }: { column: string }) => {
        if (sortConfig?.key !== column) return <ArrowUpDown className="w-3 h-3 text-slate-600 ml-1 inline" />;
        return <ArrowUpDown className={`w-3 h-3 ml-1 inline ${sortConfig.direction === 'asc' ? 'text-brand-primary' : 'text-brand-primary rotate-180'}`} />;
    };

    // --- Enhanced Logic to Calculate Full Price including Extras ---
    const getCalculatedData = (apt: any) => {
        const servicesList: any[] = [];
        let calculatedBasePrice = 0;
        let jewelryPrice = 0;

        // 1. Add Primary Service
        servicesList.push({ name: apt.service_name || 'שירות כללי', type: 'service' });
        calculatedBasePrice += (apt.service_price || 0);

        // 2. Parse Visual Jewelry Items (from ai_recommendation_text JSON)
        if (apt.ai_recommendation_text) {
            try {
                const visualPlan = JSON.parse(apt.ai_recommendation_text);
                if (visualPlan.selected_items && Array.isArray(visualPlan.selected_items)) {
                    // Map IDs to names from JEWELRY_CATALOG
                    visualPlan.selected_items.forEach((id: string) => {
                        const item = JEWELRY_CATALOG.find(j => j.id === id);
                        if (item) {
                            servicesList.push({ name: item.name, type: 'jewelry' });
                            jewelryPrice += item.price;
                        }
                    });
                }
            } catch (e) {
                // Ignore parse error
            }
        }

        calculatedBasePrice += jewelryPrice;

        // 3. Fallback: Parse Notes for Extras if not in visual plan
        if (apt.notes && apt.notes.includes('תוספות:')) {
            const match = apt.notes.match(/תוספות: (.*?)(?:\n|$)/);
            if (match && match[1]) {
                const extras = match[1].split(', ').map((s: string) => s.trim());
                extras.forEach((extraName: string) => {
                    // Avoid duplicates if already added via visual plan
                    if (!servicesList.find(s => s.name === extraName)) {
                        servicesList.push({ name: extraName, type: 'extra' });
                        // Try to find price
                        const serviceObj = allServices.find((s: Service) => s.name === extraName);
                        if (serviceObj) calculatedBasePrice += serviceObj.price;
                    }
                });
            }
        }

        // 4. Determine Final Price & Coupon
        let finalPrice = apt.final_price;
        let couponCode = undefined;

        if (apt.notes && apt.notes.includes('=== פרטי קופון ===')) {
            const codeMatch = apt.notes.match(/קוד: (.*?)(\n|$)/);
            if (codeMatch) couponCode = codeMatch[1].trim();
        }

        if (finalPrice === undefined || finalPrice === null) {
            finalPrice = apt.price !== undefined ? apt.price : calculatedBasePrice;
        }
        if (couponCode === undefined) {
            couponCode = apt.coupon_code;
        }

        const discount = Math.max(0, calculatedBasePrice - finalPrice);

        return { servicesList, calculatedBasePrice, finalPrice, couponCode, discount, jewelryPrice };
    };

    return (
        <>
            <AnatomyReviewModal
                apt={reviewApt}
                isOpen={!!reviewApt}
                onClose={() => setReviewApt(null)}
                onRefresh={onStatusUpdate}
            />
            <EditTimeModal
                apt={editTimeApt}
                isOpen={!!editTimeApt}
                onClose={() => setEditTimeApt(null)}
                onRefresh={onStatusUpdate}
            />
            <Card className="p-0 overflow-hidden bg-brand-surface/30 border-white/5 h-full">
                {/* Filter Bar */}
                {showFilters && (
                    <div className="p-3.5 sm:p-4 bg-brand-primary/5 border-b border-brand-primary/10 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-4 sm:items-end overflow-hidden">
                        <div className="flex flex-col gap-1 w-full sm:w-auto sm:min-w-[140px]">
                            <label className="text-xs text-slate-400">סטטוס</label>
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="bg-brand-dark/50 border border-white/10 rounded-lg text-sm px-3 py-2 text-white outline-none focus:border-brand-primary/50 w-full"
                            >
                                <option value="all">הכל</option>
                                <option value="pending">ממתין</option>
                                <option value="confirmed">מאושר</option>
                                <option value="completed">הושלם</option>
                                <option value="cancelled">בוטל</option>
                            </select>
                        </div>

                        <div className="flex flex-col gap-1 w-full sm:w-auto sm:min-w-[180px]">
                            <label className="text-xs text-slate-400">מיון לפי</label>
                            <select
                                value={sortConfig ? `${sortConfig.key}-${sortConfig.direction}` : 'start_time-asc'}
                                onChange={(e) => {
                                    const [key, direction] = e.target.value.split('-');
                                    setSortConfig({ key, direction: direction as 'asc' | 'desc' });
                                }}
                                className="bg-brand-dark/50 border border-white/10 rounded-lg text-sm px-3 py-2 text-white outline-none focus:border-brand-primary/50 w-full"
                            >
                                <option value="start_time-asc">מועד התור (קרוב לרחוק)</option>
                                <option value="start_time-desc">מועד התור (רחוק לקרוב)</option>
                                <option value="created_at-desc">נוצר ב (הכי חדש תחילה)</option>
                                <option value="created_at-asc">נוצר ב (הכי ישן תחילה)</option>
                                <option value="client_name-asc">שם לקוח (א-ת)</option>
                                <option value="client_name-desc">שם לקוח (ת-א)</option>
                                <option value="status-asc">סטטוס (א-ת)</option>
                            </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full sm:w-auto">
                            <div className="flex flex-col gap-1 min-w-0">
                                <label className="text-xs text-slate-400">מתאריך</label>
                                <input
                                    type="date"
                                    value={dateRange.start}
                                    onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
                                    className="bg-brand-dark/50 border border-white/10 rounded-lg text-sm px-3 py-2 text-white outline-none focus:border-brand-primary/50 w-full min-w-0 max-w-full box-border"
                                />
                            </div>
                            <div className="flex flex-col gap-1 min-w-0">
                                <label className="text-xs text-slate-400">עד תאריך</label>
                                <input
                                    type="date"
                                    value={dateRange.end}
                                    onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
                                    className="bg-brand-dark/50 border border-white/10 rounded-lg text-sm px-3 py-2 text-white outline-none focus:border-brand-primary/50 w-full min-w-0 max-w-full box-border"
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:mr-auto pt-1 sm:pt-0">
                            {sortedAppointments.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const allOpen = sortedAppointments.every((a: any) => expandedIds.has(a.id));
                                        if (allOpen) {
                                            setExpandedIds(new Set());
                                        } else {
                                            setExpandedIds(new Set(sortedAppointments.map((a: any) => a.id)));
                                        }
                                    }}
                                    className="flex items-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 rounded-lg text-xs transition-colors"
                                >
                                    {sortedAppointments.every((a: any) => expandedIds.has(a.id)) ? (
                                        <>
                                            <ChevronUp className="w-3.5 h-3.5" /> קפל הכל
                                        </>
                                    ) : (
                                        <>
                                            <ChevronDown className="w-3.5 h-3.5" /> הרחב הכל
                                        </>
                                    )}
                                </button>
                            )}

                            {/* Clear Filters */}
                            {(statusFilter !== 'all' || dateRange.start || dateRange.end || filterId) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setStatusFilter('all');
                                        setDateRange({ start: '', end: '' });
                                        onClearFilter();
                                    }}
                                    className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 px-2.5 py-2 rounded-lg bg-red-500/10 border border-red-500/20"
                                >
                                    <X className="w-3 h-3" /> נקה סינון
                                </button>
                            )}

                            {/* Google Bulk Sync */}
                            {onBulkSync && (
                                <button
                                    type="button"
                                    onClick={() => onBulkSync(sortedAppointments)}
                                    className="flex items-center gap-2 px-3 py-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded-lg text-xs transition-colors"
                                >
                                    <RefreshCw className="w-3 h-3" /> סנכרן הכל לגוגל
                                </button>
                            )}
                        </div>
                    </div>
                )}

                <div className="w-full p-3 sm:p-4 space-y-3">
                    {sortedAppointments.length > 0 ? sortedAppointments.map((apt: any) => {
                        const isHighlighted = apt.id === filterId;
                        const isExpanded = expandedIds.has(apt.id);
                        const { servicesList, calculatedBasePrice, finalPrice, couponCode, discount, jewelryPrice } = getCalculatedData(apt);
                        const hasVisualPlan = !!(apt.visual_plan || apt.ai_recommendation_text);
                        const isAiInfluenced = hasVisualPlan || jewelryPrice > 0;

                        let imageUrl = null;

                        // 1. Try parsing visual plan for image
                        if (apt.visual_plan) {
                            try {
                                const vp = typeof apt.visual_plan === 'string' ? JSON.parse(apt.visual_plan) : apt.visual_plan;
                                if (vp.original_image) imageUrl = vp.original_image;
                                else if (vp.userImage) imageUrl = vp.userImage;
                            } catch (e) { }
                        } else if (apt.ai_recommendation_text) {
                            try {
                                const vp = typeof apt.ai_recommendation_text === 'string' ? JSON.parse(apt.ai_recommendation_text) : apt.ai_recommendation_text;
                                if (vp.original_image) imageUrl = vp.original_image;
                            } catch (e) { }
                        }

                        // 2. Fallback to notes regex if not found in visual plan
                        if (!imageUrl && apt.notes) {
                            const imageMatch = apt.notes.match(/\[.*?\]\((https?:\/\/[^\)]+)\)/) || apt.notes.match(/(https?:\/\/[^\s]+)/);
                            if (imageMatch) imageUrl = imageMatch[1] || imageMatch[0];
                        }

                        const statusLabel = apt.status === 'confirmed'
                            ? 'מאושר'
                            : apt.status === 'completed'
                                ? 'הושלם'
                                : apt.status === 'cancelled'
                                    ? 'בוטל'
                                    : 'ממתין';
                        const statusClasses = apt.status === 'confirmed'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : apt.status === 'completed'
                                ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                : apt.status === 'cancelled'
                                    ? 'bg-red-500/10 text-red-400 border-red-500/20'
                                    : 'bg-amber-500/10 text-amber-400 border-amber-500/20';

                        const formattedDate = new Date(apt.start_time).toLocaleDateString('he-IL');
                        const formattedTime = new Date(apt.start_time).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });

                        return (
                            <div
                                key={apt.id}
                                ref={(el) => { rowRefs.current[apt.id] = el; }}
                                className={`rounded-2xl border transition-colors duration-200 overflow-hidden ${isHighlighted ? 'bg-brand-primary/15 border-brand-primary/50 shadow-[inset_3px_0_0_0_#d4b585]' : 'bg-brand-surface/80 border-white/10 hover:border-white/15'}`}
                            >
                                {/* Collapsed Summary Header (always visible, click to expand/collapse) */}
                                <div
                                    role="button"
                                    tabIndex={0}
                                    aria-expanded={isExpanded}
                                    onClick={() => toggleExpand(apt.id)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            toggleExpand(apt.id);
                                        }
                                    }}
                                    className="w-full px-3.5 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 cursor-pointer select-none hover:bg-white/[0.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-primary"
                                >
                                    {/* Top row on mobile: avatar + name/phone + status + chevron */}
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (onViewProfile) onViewProfile(apt);
                                            }}
                                            title="צפה בפרופיל לקוחה"
                                            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center overflow-hidden hover:ring-2 ring-brand-primary/50 transition-[box-shadow,transform] duration-150 ease-out active:scale-[0.97] shrink-0"
                                        >
                                            {apt.client_avatar_url ? (
                                                <img src={apt.client_avatar_url} alt={apt.client_name} className="w-full h-full object-cover" />
                                            ) : (
                                                <span className="text-brand-primary font-bold text-sm">{apt.client_name?.charAt(0)}</span>
                                            )}
                                        </button>

                                        <div className="min-w-0 flex-1 text-right">
                                            <div className={`font-medium text-sm sm:text-base truncate ${isHighlighted ? 'text-brand-primary' : 'text-white'}`}>
                                                {apt.client_name}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                                                <span dir="ltr">{formattedDate} • {formattedTime}</span>
                                                {servicesList[0] && (
                                                    <>
                                                        <span className="text-slate-600">•</span>
                                                        <span className="text-slate-300 truncate max-w-[140px] sm:max-w-[200px]">
                                                            {servicesList[0].name}{servicesList.length > 1 ? ` (+${servicesList.length - 1})` : ''}
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className="font-bold text-emerald-400 text-sm whitespace-nowrap">
                                                ₪{finalPrice}
                                            </span>
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${statusClasses}`}>
                                                {statusLabel}
                                            </span>
                                            <span
                                                aria-hidden="true"
                                                className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-slate-300"
                                            >
                                                {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Expanded Details & Actions */}
                                {isExpanded && (
                                    <div className="px-3.5 pb-4 pt-3 sm:px-5 sm:pb-5 border-t border-white/10 bg-brand-dark/40 space-y-4 text-sm">
                                        {/* Info Grid */}
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                            <div className="bg-white/[0.03] rounded-xl p-2.5 border border-white/5">
                                                <div className="text-slate-500 mb-0.5">טלפון</div>
                                                <div className="text-slate-200 font-medium" dir="ltr">{apt.client_phone || '-'}</div>
                                            </div>
                                            <div className="bg-white/[0.03] rounded-xl p-2.5 border border-white/5">
                                                <div className="text-slate-500 mb-0.5">מועד התור</div>
                                                <div className="text-slate-200 font-medium" dir="ltr">{formattedDate} {formattedTime}</div>
                                            </div>
                                            <div className="bg-white/[0.03] rounded-xl p-2.5 border border-white/5">
                                                <div className="text-slate-500 mb-0.5">נוצר ב</div>
                                                <div className="text-slate-300" dir="ltr">{apt.created_at ? new Date(apt.created_at).toLocaleDateString('he-IL') : '-'}</div>
                                            </div>
                                            <div className="bg-white/[0.03] rounded-xl p-2.5 border border-white/5">
                                                <div className="text-slate-500 mb-0.5">פירוט מחיר</div>
                                                <div className="text-emerald-400 font-bold flex items-center gap-1">
                                                    <span>₪{finalPrice}</span>
                                                    {isAiInfluenced && <Sparkles className="w-3 h-3 text-brand-primary" />}
                                                </div>
                                                {(discount > 0 || jewelryPrice > 0 || couponCode || apt.total_profit !== undefined) && (
                                                    <div className="text-[11px] text-slate-400 mt-1 space-y-0.5">
                                                        <div>טיפולים: ₪{calculatedBasePrice - jewelryPrice}</div>
                                                        {jewelryPrice > 0 && <div className="text-brand-primary/90">תכשיטים: ₪{jewelryPrice}</div>}
                                                        {discount > 0 && <div className="text-emerald-400">הנחה: -₪{discount}</div>}
                                                        {couponCode && (
                                                            <div className="inline-flex items-center gap-1 text-brand-primary">
                                                                <Ticket className="w-2.5 h-2.5" /> {couponCode}
                                                            </div>
                                                        )}
                                                        {apt.total_profit !== undefined && <div className="text-emerald-300">רווח: ₪{apt.total_profit}</div>}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Services & Notes */}
                                        <div className="space-y-2">
                                            {servicesList.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {servicesList.map((svc: any, idx: number) => (
                                                        <div key={idx} className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs border gap-1 ${svc.type === 'jewelry' ? 'bg-brand-primary/10 border-brand-primary/30 text-brand-primary' : 'bg-white/5 border-white/10 text-slate-200'}`}>
                                                            {svc.type === 'jewelry' && <Sparkles className="w-2.5 h-2.5" />}
                                                            {svc.name}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            {apt.notes && !apt.notes.includes('--- חבילת שירותים משולבת ---') && (
                                                <div className="text-xs text-slate-300 bg-white/[0.03] rounded-xl p-2.5 border border-white/5 whitespace-pre-wrap break-words">
                                                    {apt.notes}
                                                </div>
                                            )}
                                        </div>

                                        {/* Media / Anatomy Badges */}
                                        {(imageUrl || apt.anatomy_image_url) && (
                                            <div className="flex flex-wrap gap-2">
                                                {imageUrl && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); setViewImage(imageUrl); }}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors"
                                                    >
                                                        <ImageIcon className="w-3.5 h-3.5 text-brand-primary" />
                                                        תמונת לקוח / השראה
                                                    </button>
                                                )}
                                                {apt.anatomy_image_url && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); setReviewApt(apt); }}
                                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border transition-colors ${apt.anatomy_status === 'approved' ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20 hover:bg-emerald-500/20' :
                                                            apt.anatomy_status === 'rejected' ? 'text-red-400 bg-red-500/10 border-red-500/20 hover:bg-red-500/20' :
                                                                'text-amber-400 bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/20'
                                                            }`}
                                                    >
                                                        <Activity className="w-3.5 h-3.5" />
                                                        בדיקת אנטומיה: {apt.anatomy_status === 'approved' ? 'אושר' : apt.anatomy_status === 'rejected' ? 'הערות' : 'ממתין לבדיקה'}
                                                    </button>
                                                )}
                                            </div>
                                        )}

                                        {/* Action Buttons */}
                                        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/10">
                                            {hasVisualPlan && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); onViewVisualPlan(apt); }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-purple-300 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/20 rounded-lg transition-colors"
                                                    title="צפה בתוכנית AI ותמונה"
                                                >
                                                    <Wand2 className="w-3.5 h-3.5" /> תוכנית AI
                                                </button>
                                            )}

                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); sendWhatsapp(apt, 'status_update', settings); }}
                                                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-lg border transition-colors ${apt.status === 'confirmed'
                                                    ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20 hover:bg-emerald-500/20'
                                                    : (apt.status === 'cancelled' ? 'text-red-300 bg-red-500/10 border-red-500/20 hover:bg-red-500/20' : 'text-slate-200 bg-white/5 border-white/10 hover:bg-white/10')
                                                    }`}
                                                title={apt.status === 'cancelled' ? "שלח הודעת ביטול" : "שלח הודעת סטטוס"}
                                            >
                                                <Send className="w-3.5 h-3.5" /> וואטסאפ
                                            </button>

                                            {apt.status === 'confirmed' && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); sendWhatsapp(apt, 'reminder', settings); }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-slate-200 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors"
                                                    title="שלח תזכורת"
                                                >
                                                    <Clock className="w-3.5 h-3.5" /> תזכורת
                                                </button>
                                            )}

                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); apt.signature && onDownloadPdf(apt); }}
                                                disabled={!apt.signature}
                                                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-lg border transition-colors ${apt.signature
                                                    ? 'text-slate-200 bg-white/5 border-white/10 hover:bg-white/10'
                                                    : 'text-slate-600 bg-white/[0.02] border-white/5 cursor-not-allowed opacity-50'
                                                    }`}
                                                title={apt.signature ? "הורד הצהרת בריאות (PDF)" : "אין חתימה זמינה להורדה"}
                                            >
                                                <FileText className="w-3.5 h-3.5" /> הצהרה
                                            </button>

                                            {(apt.status === 'pending' || apt.status === 'confirmed') && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); setEditTimeApt(apt); }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 rounded-lg transition-colors"
                                                    title="ערוך זמני תור"
                                                >
                                                    <Clock className="w-3.5 h-3.5" /> שנה מועד
                                                </button>
                                            )}

                                            {apt.status !== 'cancelled' && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); onSyncToCalendar(apt); }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-blue-300 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-lg transition-colors"
                                                    title="סנכרן ליומן גוגל"
                                                >
                                                    <CalendarPlus className="w-3.5 h-3.5" /> יומן גוגל
                                                </button>
                                            )}

                                            {apt.status === 'pending' && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); onStatusUpdate(apt.id, 'confirmed'); }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-brand-dark bg-brand-primary hover:bg-brand-primaryHover font-bold rounded-lg transition-colors"
                                                    title="אשר תור"
                                                >
                                                    <Check className="w-3.5 h-3.5" /> אשר תור
                                                </button>
                                            )}

                                            {(apt.status === 'confirmed' || apt.status === 'completed') && onCompleteCheckout && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); onCompleteCheckout(apt); }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 font-medium rounded-lg transition-colors"
                                                    title="קופה / תשלום מול לקוח"
                                                >
                                                    <DollarSign className="w-3.5 h-3.5" /> קופה
                                                </button>
                                            )}

                                            {apt.status === 'completed' && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); setReceiptApt(apt); }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-brand-primary bg-brand-primary/10 hover:bg-brand-primary/20 border border-brand-primary/25 rounded-lg transition-colors"
                                                    title="הפק קבלה / סיכום חשבון"
                                                >
                                                    <FileText className="w-3.5 h-3.5" /> קבלה
                                                </button>
                                            )}

                                            {(apt.notes && apt.notes.includes('מכירה מהירה')) && onEditRequest && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); onEditRequest(apt); }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 rounded-lg transition-colors"
                                                    title="ערוך קופה מהירה"
                                                >
                                                    <Edit2 className="w-3.5 h-3.5" /> ערוך
                                                </button>
                                            )}

                                            {((apt.notes && apt.notes.includes('מכירה מהירה')) || apt.status === 'cancelled') && onDeleteRequest && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); onDeleteRequest(apt); }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-lg transition-colors"
                                                    title="מחק לצמיתות"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" /> מחק
                                                </button>
                                            )}

                                            {apt.status !== 'cancelled' && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); onCancelRequest(apt); }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-lg transition-colors mr-auto"
                                                    title="בטל תור"
                                                >
                                                    <X className="w-3.5 h-3.5" /> בטל תור
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    }) : (
                        <div className="py-12 px-6 text-center text-slate-500">
                            לא נמצאו תורים
                        </div>
                    )}
                </div>
            </Card>

            {
                viewImage && (
                    <Modal isOpen={!!viewImage} onClose={() => setViewImage(null)} title="תמונת לקוח">
                        <div className="flex justify-center items-center p-4">
                            <img src={viewImage || ''} alt="Client" className="max-w-full max-h-[70vh] rounded-lg object-contain shadow-2xl" />
                        </div>
                        <div className="flex justify-center pb-4">
                            <Button onClick={() => window.open(viewImage || '', '_blank')} variant="outline" className="text-xs">
                                פתח בחלון חדש
                            </Button>
                        </div>
                    </Modal>
                )
            }
            
            {/* Receipt Modal */}
            {receiptApt && (
                <ReceiptModal 
                    isOpen={!!receiptApt}
                    onClose={() => setReceiptApt(null)}
                    appointment={receiptApt}
                    studioDetails={settings?.studio_details}
                />
            )}
        </>
    );
};

const InventoryTab = ({ settings, onUpdate }: any) => {
    // Local state for items list, initialized from settings
    const [items, setItems] = useState<any[]>([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<any>(null);
    const [formData, setFormData] = useState({ name: '', category: 'Ear', price: 0, cost_price: 0, stock_quantity: 0, image_url: '', in_stock: true, material: '', gauge: '', diameter: '' });
    const [isUploading, setIsUploading] = useState(false);

    useEffect(() => {
        // Hydrate from settings or fallback to constant
        // @ts-ignore
        if (settings.inventory_items && Array.isArray(settings.inventory_items)) {
            // @ts-ignore
            setItems(settings.inventory_items);
        } else {
            // Initialize with default catalog if empty
            const initialCatalog = JEWELRY_CATALOG.map(item => ({ ...item, in_stock: true }));
            setItems(initialCatalog);
            // Save immediately to persist initial state
            onUpdate({ ...settings, inventory_items: initialCatalog }, true);
        }
    }, [settings]);

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);
        try {
            const url = await api.uploadImage(file, 'service-images');
            if (url) {
                setFormData(prev => ({ ...prev, image_url: url }));
            } else {
                alert('שגיאה בהעלאת התמונה');
            }
        } catch (error) {
            console.error('Error uploading image:', error);
            alert('שגיאה בהעלאת התמונה');
        } finally {
            setIsUploading(false);
        }
    };

    const handleSaveItem = () => {
        let newItems;
        if (editingItem) {
            newItems = items.map(i => i.id === editingItem.id ? { ...i, ...formData } : i);
        } else {
            const newItem = {
                id: `custom_${Math.random().toString(36).substr(2, 9)}`,
                ...formData
            };
            newItems = [...items, newItem];
        }

        setItems(newItems);
        // Persist to settings
        onUpdate({ ...settings, inventory_items: newItems }, true);
        setIsModalOpen(false);
        setEditingItem(null);
        setFormData({ name: '', category: 'Ear', price: 0, cost_price: 0, stock_quantity: 0, image_url: '', in_stock: true, material: '', gauge: '', diameter: '' });
    };

    const handleDelete = (id: string) => {
        if (window.confirm('האם למחוק פריט זה?')) {
            const newItems = items.filter(i => i.id !== id);
            setItems(newItems);
            onUpdate({ ...settings, inventory_items: newItems }, true);
        }
    };

    const toggleStock = (id: string) => {
        const newItems = items.map(i => i.id === id ? { ...i, in_stock: !i.in_stock } : i);
        setItems(newItems);
        onUpdate({ ...settings, inventory_items: newItems }, true);
    };

    const openModal = (item?: any) => {
        if (item) {
            setEditingItem(item);
            setFormData(item);
        } else {
            setEditingItem(null);
            setFormData({ name: '', category: 'Ear', price: 0, cost_price: 0, stock_quantity: 0, image_url: '', in_stock: true, material: '', gauge: '', diameter: '' });
        }
        setIsModalOpen(true);
    };

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <div>
                    <h3 className="text-xl font-serif text-white">ניהול מלאי תכשיטים</h3>
                    <p className="text-sm text-slate-400">פריטים שאינם במלאי לא יוצגו בהמלצות ה-AI ובגלריה</p>
                </div>
                <Button onClick={() => openModal()} className="flex items-center gap-2 text-sm"><Plus className="w-4 h-4" /> פריט חדש</Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {items.map((item) => {
                    const inStock = item.in_stock !== false;
                    return (
                        <div key={item.id} className={`relative group p-4 rounded-xl border transition-[background-color,border-color,opacity] duration-150 ease-out flex items-center gap-4 ${inStock ? 'bg-brand-surface/30 border-white/5' : 'bg-red-500/5 border-red-500/20 opacity-75'}`}>

                            {/* Action Buttons Overlay */}
                            <div className="absolute top-2 left-2 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                                <button onClick={() => openModal(item)} className="p-1.5 bg-brand-surface rounded-full text-brand-primary hover:bg-brand-primary hover:text-brand-dark border border-white/10"><Edit2 className="w-3 h-3" /></button>
                                <button onClick={() => handleDelete(item.id)} className="p-1.5 bg-brand-surface rounded-full text-red-400 hover:bg-red-500 hover:text-white border border-white/10"><Trash2 className="w-3 h-3" /></button>
                            </div>

                            <div className="w-16 h-16 rounded-lg overflow-hidden bg-black shrink-0 relative">
                                <img src={item.image_url} alt={item.name} className={`w-full h-full object-cover ${!inStock ? 'grayscale' : ''}`} />
                                {!inStock && (
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                                        <X className="w-6 h-6 text-red-400" />
                                    </div>
                                )}
                            </div>
                            <div className="flex-1 min-w-0">
                                <h4 className="text-sm font-medium text-white truncate">{item.name}</h4>
                                <p className="text-xs text-slate-500 mb-2">{item.category}</p>
                                <div className="text-[10px] text-slate-400 flex gap-3 mb-1">
                                    <span>עלות: ₪{item.cost_price || 0}</span>
                                    <span>מלאי: {item.stock_quantity || 0}</span>
                                </div>
                                <div className="flex items-center justify-between mt-1">
                                    <div className="flex items-center gap-2">
                                        <span className="text-brand-primary text-xs font-bold">₪{item.price}</span>
                                    </div>

                                    <label className="relative inline-flex items-center cursor-pointer" title="In Stock Toggle">
                                        <input
                                            type="checkbox"
                                            className="sr-only peer"
                                            checked={inStock}
                                            onChange={() => toggleStock(item.id)}
                                        />
                                        <div className={`w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-transform after:duration-150 after:ease-emil-out ${inStock ? 'peer-checked:bg-emerald-500' : 'peer-checked:bg-slate-700'}`}></div>
                                    </label>
                                </div>
                            </div>
                        </div >
                    );
                })}
            </div >

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingItem ? 'עריכת פריט' : 'פריט חדש'}>
                <div className="space-y-4">
                    <Input label="שם הפריט" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} />
                    <div className="grid grid-cols-3 gap-4">
                        <Input label="מחיר (₪)" type="number" value={formData.price} onChange={e => setFormData({ ...formData, price: Number(e.target.value) })} />
                        <Input label="עלות (₪)" type="number" value={formData.cost_price || 0} onChange={e => setFormData({ ...formData, cost_price: Number(e.target.value) })} />
                        <Input label="מלאי זמין" type="number" value={formData.stock_quantity || 0} onChange={e => setFormData({ ...formData, stock_quantity: Number(e.target.value) })} />
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                        <Input label="חומר (אופציונלי)" value={(formData as any).material || ''} onChange={e => setFormData({ ...formData, material: e.target.value } as any)} placeholder="טיטניום / זהב 14K" />
                        <Input label="עובי / Gauge" value={(formData as any).gauge || ''} onChange={e => setFormData({ ...formData, gauge: e.target.value } as any)} placeholder="1.2mm / 16G" />
                        <Input label="קוטר / אורך" value={(formData as any).diameter || ''} onChange={e => setFormData({ ...formData, diameter: e.target.value } as any)} placeholder="8mm" />
                    </div>
                    <div>
                        <label className="text-sm font-medium text-slate-400 block mb-2">קטגוריה</label>
                        <select
                            className="w-full bg-brand-dark/50 border border-brand-border text-white px-4 py-3 rounded-xl outline-none"
                            value={formData.category}
                            onChange={e => setFormData({ ...formData, category: e.target.value })}
                        >
                            <option value="Ear">Ear</option>
                            <option value="Face">Face</option>
                            <option value="Body">Body</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-sm font-medium text-slate-400 block mb-2">תמונה</label>
                        <div className="flex items-center gap-4">
                            {formData.image_url && (
                                <img src={formData.image_url} alt="Preview" className="w-16 h-16 rounded-lg object-cover border border-white/10" />
                            )}
                            <div className="flex-1">
                                <label className="flex items-center justify-center gap-2 w-full p-4 border-2 border-dashed border-white/10 rounded-xl hover:border-brand-primary/50 hover:bg-brand-primary/5 transition-[background-color,border-color] duration-150 ease-out cursor-pointer active:scale-[0.98] bg-brand-dark/30 group">
                                    {isUploading ? (
                                        <Loader2 className="w-5 h-5 text-brand-primary animate-spin" />
                                    ) : (
                                        <>
                                            <Upload className="w-5 h-5 text-slate-400 group-hover:text-brand-primary transition-colors" />
                                            <span className="text-sm text-slate-400 group-hover:text-white transition-colors">בחר תמונה לשמירה או עריכה</span>
                                        </>
                                    )}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={handleImageUpload}
                                        disabled={isUploading}
                                    />
                                </label>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                        <label className="relative inline-flex items-center cursor-pointer">
                            <input
                                type="checkbox"
                                className="sr-only peer"
                                checked={formData.in_stock}
                                onChange={() => setFormData({ ...formData, in_stock: !formData.in_stock })}
                            />
                            <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform after:duration-150 after:ease-emil-out peer-checked:bg-emerald-500"></div>
                        </label>
                        <span className="text-sm text-slate-400">זמין במלאי</span>
                    </div>

                    <Button onClick={handleSaveItem} className="w-full mt-4">שמור</Button>
                </div>
            </Modal>
        </div >
    );
};

const CouponsTab = ({ settings, onUpdate }: any) => {
    const [coupons, setCoupons] = useState<Coupon[]>(settings.coupons || []);
    const [deleteId, setDeleteId] = useState<string | null>(null);

    useEffect(() => { setCoupons(settings.coupons || []); }, [settings.coupons]);

    const handleSilentSave = (newCoupons: Coupon[]) => {
        onUpdate({ ...settings, coupons: newCoupons }, true);
    };

    const addCoupon = () => {
        const newCoupon: Coupon = {
            id: Math.random().toString(36).substr(2, 9),
            code: '',
            discountType: 'fixed',
            value: 0,
            minOrderAmount: 0,
            isActive: true,
            maxUses: 0,
            usedCount: 0
        };
        const newCoupons = [...coupons, newCoupon];
        setCoupons(newCoupons);
        handleSilentSave(newCoupons);
    };

    const updateLocal = (id: string, field: keyof Coupon, value: any) => {
        setCoupons(prev => prev.map(c => c.id === id ? { ...c, [field]: value } : c));
    };

    const handleBlur = () => {
        handleSilentSave(coupons);
    };

    const updateImmediate = (id: string, field: keyof Coupon, value: any) => {
        const newCoupons = coupons.map(c => c.id === id ? { ...c, [field]: value } : c);
        setCoupons(newCoupons);
        handleSilentSave(newCoupons);
    };

    const confirmDelete = () => {
        if (deleteId) {
            const newCoupons = coupons.filter(c => c.id !== deleteId);
            setCoupons(newCoupons);
            handleSilentSave(newCoupons);
            setDeleteId(null);
        }
    };

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-serif text-white">ניהול קופונים</h3>
                <Button onClick={addCoupon} className="flex items-center gap-2 text-sm"><Plus className="w-4 h-4" /> הוסף קופון</Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {coupons.map((coupon, index) => (
                    <Card key={coupon.id} className="relative group border border-white/5 hover:border-brand-primary/30 transition-colors">
                        <div className="flex justify-between items-start mb-4">
                            <div className="w-full">
                                <label className="text-xs text-slate-500 mb-1 block">קוד קופון</label>
                                <input
                                    type="text"
                                    className="bg-brand-dark/50 border border-white/10 rounded-lg px-3 py-2 text-white w-full uppercase font-bold tracking-wider focus:border-brand-primary/50 outline-none"
                                    value={coupon.code}
                                    onChange={(e) => updateLocal(coupon.id, 'code', e.target.value)}
                                    onBlur={handleBlur}
                                    placeholder="CODE"
                                />
                            </div>
                            <button onClick={() => setDeleteId(coupon.id)} className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-full transition-colors mr-2">
                                <Trash2 className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-4 mb-4">
                            <div>
                                <label className="text-xs text-slate-500 mb-1 block">סוג הנחה</label>
                                <select
                                    className="bg-brand-dark/50 border border-white/10 rounded-lg px-3 py-2 text-white w-full text-sm outline-none"
                                    value={coupon.discountType}
                                    onChange={(e) => updateImmediate(coupon.id, 'discountType', e.target.value)}
                                >
                                    <option value="fixed">שקלים (₪)</option>
                                    <option value="percentage">אחוזים (%)</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-xs text-slate-500 mb-1 block">ערך ההנחה</label>
                                <input
                                    type="number"
                                    className="bg-brand-dark/50 border border-white/10 rounded-lg px-3 py-2 text-white w-full text-sm outline-none"
                                    value={coupon.value}
                                    onChange={(e) => updateLocal(coupon.id, 'value', Number(e.target.value))}
                                    onBlur={handleBlur}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 mb-4">
                            <div>
                                <label className="text-xs text-slate-500 mb-1 block">מינימום הזמנה (₪)</label>
                                <input
                                    type="number"
                                    className="bg-brand-dark/50 border border-white/10 rounded-lg px-3 py-2 text-white w-full text-sm outline-none"
                                    value={coupon.minOrderAmount}
                                    onChange={(e) => updateLocal(coupon.id, 'minOrderAmount', Number(e.target.value))}
                                    onBlur={handleBlur}
                                />
                            </div>
                            <div>
                                <label className="text-xs text-slate-500 mb-1 block">הגבלת שימוש</label>
                                <input
                                    type="number"
                                    className="bg-brand-dark/50 border border-white/10 rounded-lg px-3 py-2 text-white w-full text-sm outline-none"
                                    value={coupon.maxUses || 0}
                                    onChange={(e) => updateLocal(coupon.id, 'maxUses', Number(e.target.value))}
                                    onBlur={handleBlur}
                                    placeholder="0 ללא הגבלה"
                                />
                            </div>
                        </div>

                        <div className="flex justify-between items-center border-t border-white/5 pt-3">
                            <div className="flex items-center gap-2 text-xs text-slate-400">
                                <Users className="w-3 h-3" />
                                <span>נוצל: {coupon.usedCount || 0} פעמים</span>
                            </div>

                            <label className="flex items-center gap-2 cursor-pointer">
                                <span className={`text-xs ${coupon.isActive ? 'text-emerald-400' : 'text-slate-500'}`}>{coupon.isActive ? 'פעיל' : 'לא פעיל'}</span>
                                <div className="relative inline-flex items-center">
                                    <input type="checkbox" className="sr-only peer" checked={coupon.isActive} onChange={() => updateImmediate(coupon.id, 'isActive', !coupon.isActive)} />
                                    <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-transform after:duration-150 after:ease-emil-out peer-checked:bg-emerald-500"></div>
                                </div>
                            </label>
                        </div>
                    </Card>
                ))}
            </div>

            <ConfirmationModal
                isOpen={!!deleteId}
                onClose={() => setDeleteId(null)}
                onConfirm={confirmDelete}
                title="מחיקת קופון"
                description="האם אתה בטוח שברצונך למחוק קופון זה? הפעולה אינה הפיכה."
                confirmText="מחק"
                variant="danger"
            />
        </div>
    );
};

// --- Reports & Expenses Tab ---
const ReportsTab = ({ appointments, stats }: { appointments: Appointment[], stats: any }) => {
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedMonth, setSelectedMonth] = useState<number>(new Date().getMonth());
    const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
    
    // New Expense Form State
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [newExpense, setNewExpense] = useState<Partial<Expense>>({
        category: 'business',
        amount: 0,
        description: '',
        expense_date: new Date().toISOString().split('T')[0]
    });

    const fetchExpenses = async () => {
        setIsLoading(true);
        const data = await api.getExpenses(selectedMonth, selectedYear);
        setExpenses(data);
        setIsLoading(false);
    };

    useEffect(() => {
        fetchExpenses();
    }, [selectedMonth, selectedYear]);

    const handleAddExpense = async () => {
        if (!newExpense.amount || !newExpense.description || !newExpense.category || !newExpense.expense_date) {
            alert("יש למלא את כל השדות");
            return;
        }

        const added = await api.addExpense(newExpense as any);
        if (added) {
            setIsAddModalOpen(false);
            setNewExpense({ category: 'business', amount: 0, description: '', expense_date: new Date().toISOString().split('T')[0] });
            fetchExpenses();
        }
    };

    const handleDeleteExpense = async (id: string) => {
        if (window.confirm("האם למחוק הוצאה זו?")) {
            await api.deleteExpense(id);
            fetchExpenses();
        }
    };

    // Calculate Financials for the selected month
    const totalExpenses = expenses.reduce((sum, exp) => sum + Number(exp.amount), 0);
    
    // Total Revenue & gross profit from appointments this month
    const monthApts = appointments.filter(apt => {
        const d = new Date(apt.start_time);
        return d.getMonth() === selectedMonth && d.getFullYear() === selectedYear && apt.status === 'completed';
    });
    
    const totalRevenue = monthApts.reduce((sum, apt) => sum + (apt.final_price ?? (apt as any).services?.price ?? 0), 0);
    const grossProfit = monthApts.reduce((sum, apt) => sum + (apt.total_profit || 0), 0);
    
    const netProfit = grossProfit - totalExpenses;

    return (
        <div className="space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="flex items-center gap-4">
                    <h3 className="text-2xl font-serif text-white flex items-center gap-2">
                        <PieChart className="w-6 h-6 text-brand-primary" />
                        דוחות והוצאות
                    </h3>
                    <div className="flex gap-2">
                        <select 
                            className="bg-brand-dark border border-white/10 rounded-lg px-3 py-2 text-white outline-none"
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(Number(e.target.value))}
                        >
                            {Array.from({length: 12}).map((_, i) => (
                                <option key={i} value={i}>{new Date(2000, i, 1).toLocaleString('he-IL', { month: 'long' })}</option>
                            ))}
                        </select>
                        <select 
                            className="bg-brand-dark border border-white/10 rounded-lg px-3 py-2 text-white outline-none"
                            value={selectedYear}
                            onChange={(e) => setSelectedYear(Number(e.target.value))}
                        >
                            {[new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1].map(y => (
                                <option key={y} value={y}>{y}</option>
                            ))}
                        </select>
                    </div>
                </div>
                
                <Button onClick={() => setIsAddModalOpen(true)} className="flex items-center gap-2">
                    <Plus className="w-4 h-4" /> הוסף הוצאה חדשה
                </Button>
            </div>

            {/* Financial Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <Card className="p-6 border-white/5">
                    <div className="text-sm text-slate-400 mb-2">סה״כ הכנסות (ברוטו)</div>
                    <div className="text-3xl font-serif font-bold text-white">₪{totalRevenue.toLocaleString()}</div>
                    <div className="text-xs text-slate-500 mt-2">רלוונטי לתורים שהושלמו החודש</div>
                </Card>
                <Card className="p-6 border-brand-primary/20 bg-brand-primary/5">
                    <div className="text-sm text-brand-primary mb-2">רווח גולמי (תורים)</div>
                    <div className="text-3xl font-serif font-bold text-brand-primary">₪{grossProfit.toLocaleString()}</div>
                    <div className="text-xs text-brand-primary/60 mt-2">הכנסות פחות עלויות מלאי מידיות</div>
                </Card>
                <Card className="p-6 border-red-500/20 bg-red-500/5">
                    <div className="text-sm text-red-400 mb-2 flex items-center gap-2">
                        <TrendingDown className="w-4 h-4" /> סה״כ הוצאות
                    </div>
                    <div className="text-3xl font-serif font-bold text-red-400">₪{totalExpenses.toLocaleString()}</div>
                    <div className="text-xs text-red-400/60 mt-2">הוצאות עסק, קורסים ומלאי עקיף</div>
                </Card>
                <Card className={`p-6 border ${netProfit >= 0 ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-red-500/30 bg-red-500/10'}`}>
                    <div className={`text-sm mb-2 flex items-center gap-2 ${netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {netProfit >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />} 
                        רווח נקי
                    </div>
                    <div className={`text-3xl font-serif font-bold ${netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        ₪{netProfit.toLocaleString()}
                    </div>
                    <div className={`text-xs mt-2 ${netProfit >= 0 ? 'text-emerald-400/60' : 'text-red-400/60'}`}>רווח גולמי פחות הוצאות חודשיות</div>
                </Card>
            </div>

            {/* Expenses Table */}
            <Card className="overflow-hidden border border-white/10">
                <div className="p-4 border-b border-white/5 bg-white/5 font-medium text-white">
                    פירוט הוצאות לחודש הנבחר
                </div>
                {isLoading ? (
                    <div className="p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-brand-primary" /></div>
                ) : expenses.length === 0 ? (
                    <div className="p-8 text-center text-slate-500">לא הוזנו הוצאות בחודש זה</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-right">
                            <thead className="text-xs text-slate-400 bg-black/20">
                                <tr>
                                    <th className="px-4 py-3 font-medium">תאריך</th>
                                    <th className="px-4 py-3 font-medium">תיאור</th>
                                    <th className="px-4 py-3 font-medium">קטגוריה</th>
                                    <th className="px-4 py-3 font-medium">סכום</th>
                                    <th className="px-4 py-3 font-medium text-left">פעולות</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 text-sm max-h-[400px] overflow-y-auto">
                                {expenses.map(exp => (
                                    <tr key={exp.id} className="hover:bg-white/5 transition-colors">
                                        <td className="px-4 py-3 text-slate-300">{new Date(exp.expense_date).toLocaleDateString('he-IL')}</td>
                                        <td className="px-4 py-3 text-white">{exp.description}</td>
                                        <td className="px-4 py-3">
                                            <span className={`px-2 py-1 rounded text-xs ${
                                                exp.category === 'business' ? 'bg-blue-500/20 text-blue-400' :
                                                exp.category === 'course' ? 'bg-purple-500/20 text-purple-400' :
                                                exp.category === 'products' ? 'bg-amber-500/20 text-amber-400' :
                                                'bg-slate-500/20 text-slate-400'
                                            }`}>
                                                {exp.category === 'business' ? 'עסק קבועות' :
                                                 exp.category === 'course' ? 'קורסים' :
                                                 exp.category === 'products' ? 'מוצרים ומלאי' : 'אחר'}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 font-bold text-red-400 font-sans">₪{exp.amount}</td>
                                        <td className="px-4 py-3 text-left">
                                            <button onClick={() => handleDeleteExpense(exp.id)} className="text-slate-500 hover:text-red-400 transition-colors p-1">
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            {/* Add Expense Modal */}
            <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="הוספת הוצאה חדשה">
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-sm text-slate-400 mb-1 block">תאריך הוצאה</label>
                            <Input 
                                label=""
                                type="date" 
                                value={newExpense.expense_date as string} 
                                onChange={e => setNewExpense({...newExpense, expense_date: e.target.value})} 
                            />
                        </div>
                        <div>
                            <label className="text-sm text-slate-400 mb-1 block">סכום (₪)</label>
                            <Input 
                                label=""
                                type="number" 
                                placeholder="0" 
                                value={newExpense.amount || ''} 
                                onChange={e => setNewExpense({...newExpense, amount: Number(e.target.value)})} 
                            />
                        </div>
                    </div>
                    <div>
                        <label className="text-sm text-slate-400 mb-1 block">קטגוריה</label>
                        <select 
                            className="bg-brand-dark/50 border border-white/10 rounded-lg px-4 py-3 text-white w-full outline-none focus:border-brand-primary/50 transition-colors"
                            value={newExpense.category}
                            onChange={e => setNewExpense({...newExpense, category: e.target.value as any})}
                        >
                            <option value="business">הוצאות עסק (שכירות, חשמל, שיווק...)</option>
                            <option value="course">קורסים והשתלמויות</option>
                            <option value="products">מוצרים נלווים ומלאי</option>
                            <option value="other">אחר</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-sm text-slate-400 mb-1 block">תיאור (עבור מה?)</label>
                        <Input 
                            label=""
                            placeholder="לדוג׳: הזמנת ציוד מאמזון, קמפיין פייסבוק" 
                            value={newExpense.description || ''} 
                            onChange={e => setNewExpense({...newExpense, description: e.target.value})} 
                        />
                    </div>
                    <Button onClick={handleAddExpense} className="w-full mt-4">שמור הוצאה</Button>
                </div>
            </Modal>
        </div>
    );
};

const TomorrowsPrepCard = ({ appointments }: { appointments: Appointment[] }) => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const tomorrowApts = appointments.filter((apt: any) => {
        const d = new Date(apt.start_time);
        return d.getDate() === tomorrow.getDate() && 
               d.getMonth() === tomorrow.getMonth() && 
               d.getFullYear() === tomorrow.getFullYear() && 
               apt.status !== 'cancelled' && apt.status !== 'completed';
    });

    // Filter out checkups/consultations to get actual piercing count
    const piercingApts = tomorrowApts.filter((apt: any) => {
        const name = apt.service_name || '';
        return !name.includes('ביקורת') && !name.includes('ייעוץ') && !name.includes('החלפת');
    });

    const totalPiercings = piercingApts.length;
    
    // Smart Prep Logic based on Yuval's rules
    const prepList = {
        stud8mm: 0,
        stud10mm: 0,
        hoop10mm: 0,
        banana10mm: 0,
        horseshoe10mm: 0,
    };

    piercingApts.forEach((apt: any) => {
        const name = apt.service_name || '';
        if (name.includes('נזם') || name.includes('אליקס קדמי') || name.includes('פורוורד')) {
            prepList.stud8mm += 1;
        } else if (name.includes('דיית')) {
            prepList.hoop10mm += 1;
        } else if (name.includes('רוק')) {
            prepList.banana10mm += 1;
        } else if (name.includes('ספטום')) {
            prepList.horseshoe10mm += 1;
        } else {
            // Default to 10mm stud for אליקס, טרגוס, פלאט, קונץ, תנוך
            prepList.stud10mm += 1;
        }
    });

    // Needles & Clamps: 1 per piercing + 2 backup
    const needlesToSterilize = totalPiercings > 0 ? totalPiercings + 2 : 0;
    const toolsToSterilize = totalPiercings > 0 ? totalPiercings + 2 : 0; // מלקחיים

    // Group piercings by name for display
    const piercingTypes = piercingApts.reduce((acc: Record<string, number>, apt: any) => {
        const name = apt.service_name || 'פירסינג כללי';
        acc[name] = (acc[name] || 0) + 1;
        return acc;
    }, {});

    return (
        <Card className="p-6 bg-gradient-to-br from-brand-surface/80 to-brand-dark border-brand-primary/20 relative overflow-hidden">
            {/* Background Decoration */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-brand-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>
            
            <div className="relative z-10">
                <div className="flex items-center gap-3 mb-6 border-b border-white/10 pb-4">
                    <div className="w-10 h-10 bg-brand-primary/10 rounded-xl flex items-center justify-center text-brand-primary">
                        <Wand2 className="w-5 h-5" />
                    </div>
                    <div>
                        <h3 className="text-xl font-serif text-white">הכנות למחר (אוטוקלאב)</h3>
                        <p className="text-sm text-slate-400">
                            {tomorrow.toLocaleDateString('he-IL')} • {tomorrowApts.length} תורים מתוכננים ({totalPiercings} ניקובים)
                        </p>
                    </div>
                </div>

                {totalPiercings === 0 ? (
                    <div className="flex flex-col items-center justify-center py-6 text-slate-500 bg-black/20 rounded-xl border border-white/5">
                        <CheckCircle2 className="w-8 h-8 mb-2 opacity-50" />
                        <p>אין ניקובים מתוכננים למחר. אין צורך בהכנות מיוחדות לאוטוקלאב.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-4">
                            <h4 className="text-sm font-medium text-brand-primary flex items-center gap-2">
                                <Box className="w-4 h-4" /> ציוד לעיקור וארגון
                            </h4>
                            
                            <div className="space-y-3">
                                {prepList.stud8mm > 0 && (
                                    <div className="p-3 bg-white/5 rounded-lg border border-white/5 flex justify-between items-center">
                                        <div>
                                            <div className="font-medium text-white">מוט 8mm (נזם / אליקס קדמי)</div>
                                        </div>
                                        <div className="text-xl font-bold text-brand-primary">{prepList.stud8mm}</div>
                                    </div>
                                )}
                                {prepList.stud10mm > 0 && (
                                    <div className="p-3 bg-white/5 rounded-lg border border-white/5 flex justify-between items-center">
                                        <div>
                                            <div className="font-medium text-white">מוט 10mm (תנוך / אליקס / פלאט / קונץ / טרגוס)</div>
                                        </div>
                                        <div className="text-xl font-bold text-brand-primary">{prepList.stud10mm}</div>
                                    </div>
                                )}
                                {prepList.hoop10mm > 0 && (
                                    <div className="p-3 bg-white/5 rounded-lg border border-white/5 flex justify-between items-center">
                                        <div>
                                            <div className="font-medium text-white">חישוק 10mm (דיית)</div>
                                        </div>
                                        <div className="text-xl font-bold text-brand-primary">{prepList.hoop10mm}</div>
                                    </div>
                                )}
                                {prepList.banana10mm > 0 && (
                                    <div className="p-3 bg-white/5 rounded-lg border border-white/5 flex justify-between items-center">
                                        <div>
                                            <div className="font-medium text-white">בננה 10mm (רוק)</div>
                                        </div>
                                        <div className="text-xl font-bold text-brand-primary">{prepList.banana10mm}</div>
                                    </div>
                                )}
                                {prepList.horseshoe10mm > 0 && (
                                    <div className="p-3 bg-white/5 rounded-lg border border-white/5 flex justify-between items-center">
                                        <div>
                                            <div className="font-medium text-white">פרסה 10mm (ספטום)</div>
                                        </div>
                                        <div className="text-xl font-bold text-brand-primary">{prepList.horseshoe10mm}</div>
                                    </div>
                                )}
                                
                                <div className="p-3 bg-white/5 rounded-lg border border-white/5 flex justify-between items-center">
                                    <div>
                                        <div className="font-medium text-white">מחטים</div>
                                        <div className="text-xs text-slate-400">מחט לכל ניקוב + 2 מחטי רזרבה</div>
                                    </div>
                                    <div className="text-xl font-bold text-emerald-400">{needlesToSterilize}</div>
                                </div>
                                
                                <div className="p-3 bg-white/5 rounded-lg border border-white/5 flex justify-between items-center">
                                    <div>
                                        <div className="font-medium text-white">מלקחיים</div>
                                        <div className="text-xs text-slate-400">מלקחיים לכל ניקוב + 2 רזרבה</div>
                                    </div>
                                    <div className="text-xl font-bold text-blue-400">{toolsToSterilize}</div>
                                </div>
                                
                                <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-sm text-red-200 mt-2">
                                    <strong>שימי לב:</strong> כלים ומוליכים שתמיד בהם שימוש חייבים לעבור עיקור בסוף כל יום.
                                </div>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <h4 className="text-sm font-medium text-brand-primary flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4" /> סוגי הניקובים המתוכננים
                            </h4>
                            <div className="bg-black/20 rounded-xl p-4 border border-white/5 h-[calc(100%-2rem)]">
                                <ul className="space-y-2">
                                    {Object.entries(piercingTypes).map(([name, count]) => (
                                        <li key={name} className="flex justify-between items-center text-sm">
                                            <span className="text-white flex items-center gap-2">
                                                <span className="w-1.5 h-1.5 rounded-full bg-brand-primary"></span>
                                                {name}
                                            </span>
                                            <span className="text-slate-400 font-medium bg-white/5 px-2 py-0.5 rounded">x{count}</span>
                                        </li>
                                    ))}
                                </ul>
                                <div className="mt-4 pt-4 border-t border-white/10 text-xs text-slate-500">
                                    * יש לוודא שקיות פאוץ' תקינות לפי פג תוקף. תכשיט מעוקר שלא נפתח נשמר סטרילי לשימוש עתידי.
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </Card>
    );
};

const DashboardTab = ({ stats, appointments, onViewAppointment, settings, onUpdateSettings, services, onSyncToCalendar, onViewVisualPlan, onCompleteCheckout, onEditRequest, onDeleteRequest }: any) => {
    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
                <Card className="p-6 flex items-center gap-4 bg-gradient-to-br from-brand-surface to-brand-surface/50 border-brand-primary/20">
                    <div className="w-12 h-12 bg-brand-primary/10 rounded-full flex items-center justify-center text-brand-primary">
                        <DollarSign className="w-6 h-6" />
                    </div>
                    <div>
                        <div className="text-sm text-slate-400">הכנסות החודש</div>
                        <div className="text-2xl font-serif font-bold text-white">₪{stats.revenue.toLocaleString()}</div>
                        <div className="text-xs text-brand-primary/70 mt-1">יעד: ₪{settings.monthly_goals.revenue.toLocaleString()}</div>
                    </div>
                </Card>
                <Card className="p-6 flex items-center gap-4">
                    <div className="w-12 h-12 bg-emerald-500/10 rounded-full flex items-center justify-center text-emerald-400">
                        <DollarSign className="w-6 h-6" />
                    </div>
                    <div>
                        <div className="text-sm text-slate-400">רווח חודשי</div>
                        <div className="text-2xl font-serif font-bold text-emerald-400">₪{stats.profit?.toLocaleString() || 0}</div>
                        <div className="text-xs text-slate-500 mt-1">אחרי ניכוי מלאי ועלויות</div>
                    </div>
                </Card>
                <Card className="p-6 flex items-center gap-4">
                    <div className="w-12 h-12 bg-blue-500/10 rounded-full flex items-center justify-center text-blue-400">
                        <Activity className="w-6 h-6" />
                    </div>
                    <div>
                        <div className="text-sm text-slate-400">תורים החודש</div>
                        <div className="text-2xl font-serif font-bold text-white">{stats.appointments}</div>
                        <div className="text-xs text-slate-500 mt-1">יעד: {settings.monthly_goals.appointments}</div>
                    </div>
                </Card>
                <Card className="p-6 flex items-center gap-4">
                    <div className="w-12 h-12 bg-amber-500/10 rounded-full flex items-center justify-center text-amber-400">
                        <Clock className="w-6 h-6" />
                    </div>
                    <div>
                        <div className="text-sm text-slate-400">ממתינים לאישור</div>
                        <div className="text-2xl font-serif font-bold text-white">{stats.pending}</div>
                        <div className="text-xs text-amber-500/70 mt-1">דורש טיפול</div>
                    </div>
                </Card>
            </div>

            {/* Tomorrow's Preparations Widget */}
            <TomorrowsPrepCard appointments={appointments} />

            <div>
                <h3 className="text-xl font-serif text-white mb-4">תורים אחרונים</h3>
                <AppointmentsList
                    appointments={appointments.slice(0, 5)}
                    onStatusUpdate={() => { }}
                    onCancelRequest={() => { }}
                    onEditRequest={onEditRequest}
                    onDeleteRequest={onDeleteRequest}
                    filterId={null}
                    onClearFilter={() => { }}
                    studioAddress={settings.studio_details.address}
                    onDownloadPdf={() => { }}
                    allServices={services}
                    onSyncToCalendar={onSyncToCalendar}
                    onViewVisualPlan={onViewVisualPlan}
                    onCompleteCheckout={onCompleteCheckout}
                />
            </div>
        </div>
    );
};

const CalendarTab = ({ appointments, onStatusUpdate, onCancelRequest, studioAddress, onDownloadPdf, services, onSyncToCalendar, onViewVisualPlan, onCompleteCheckout, onEditRequest, onDeleteRequest }: any) => {
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
    const appointmentsRef = useRef<HTMLDivElement>(null);

    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const daysInMonth = getDaysInMonth(year, month);
    const firstDay = getFirstDayOfMonth(year, month);

    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
    const blanks = Array.from({ length: firstDay }, (_, i) => i);

    const getDayAppointments = (day: number) => {
        return appointments.filter((apt: any) => {
            const d = new Date(apt.start_time);
            return d.getDate() === day && d.getMonth() === month && d.getFullYear() === year && apt.status !== 'cancelled';
        });
    };

    const selectedDateAppointments = selectedDate ? appointments.filter((apt: any) => {
        const d = new Date(apt.start_time);
        return d.getDate() === selectedDate.getDate() && d.getMonth() === selectedDate.getMonth() && d.getFullYear() === selectedDate.getFullYear();
    }) : [];

    return (
        <div className="flex flex-col lg:flex-row gap-6 h-auto lg:h-[calc(100vh-200px)]">
            <div className="flex-1 flex flex-col h-full bg-brand-surface/30 rounded-2xl border border-white/5 overflow-hidden">
                <div className="flex items-center justify-between p-4 border-b border-white/5">
                    <button onClick={() => setCurrentDate(new Date(year, month - 1, 1))} className="p-2 hover:bg-white/5 rounded-full"><ChevronRight /></button>
                    <h2 className="text-xl font-serif text-white">{currentDate.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}</h2>
                    <button onClick={() => setCurrentDate(new Date(year, month + 1, 1))} className="p-2 hover:bg-white/5 rounded-full"><ChevronLeft /></button>
                </div>

                <div className="grid grid-cols-7 text-center py-2 bg-brand-dark/30 text-xs text-slate-500 border-b border-white/5">
                    <div>א'</div><div>ב'</div><div>ג'</div><div>ד'</div><div>ה'</div><div>ו'</div><div>ש'</div>
                </div>

                <div className="flex-1 grid grid-cols-7 auto-rows-fr min-h-[300px]">
                    {blanks.map((x, i) => <div key={`blank-${i}`} className="border-b border-l border-white/5 bg-brand-dark/20"></div>)}
                    {days.map((day) => {
                        const dayAppts = getDayAppointments(day);
                        const isSelected = selectedDate?.getDate() === day && selectedDate?.getMonth() === month;
                        const isTodayDate = isToday(new Date(year, month, day));

                        return (
                            <div
                                key={day}
                                onClick={() => {
                                    setSelectedDate(new Date(year, month, day));
                                    if (window.innerWidth < 1024) {
                                        setTimeout(() => {
                                            appointmentsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                        }, 100);
                                    }
                                }}
                                className={`border-b border-l border-white/5 p-2 cursor-pointer transition-colors relative hover:bg-white/5 ${isSelected ? 'bg-brand-primary/10' : ''}`}
                            >
                                <div className={`text-sm w-6 h-6 flex items-center justify-center rounded-full mb-1 ${isTodayDate ? 'bg-brand-primary text-brand-dark font-bold' : 'text-slate-400'}`}>
                                    {day}
                                </div>
                                <div className="space-y-1">
                                    {dayAppts.slice(0, 3).map((apt: any, i: number) => (
                                        <div key={i} className={`h-1.5 rounded-full ${apt.status === 'confirmed' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                                    ))}
                                    {dayAppts.length > 3 && <div className="text-[10px] text-slate-600">+{dayAppts.length - 3}</div>}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div ref={appointmentsRef} className="w-full lg:w-96 bg-brand-surface rounded-2xl border border-white/5 flex flex-col h-full overflow-hidden">
                <div className="p-4 border-b border-white/5 bg-brand-dark/50">
                    <h3 className="text-lg font-medium text-white">{selectedDate?.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
                    <p className="text-sm text-slate-400">{selectedDateAppointments.length} תורים רשומים</p>
                </div>

                <div className="flex-1 overflow-hidden">
                    <AppointmentsList
                        appointments={selectedDateAppointments}
                        onStatusUpdate={onStatusUpdate}
                        onCancelRequest={onCancelRequest}
                        onEditRequest={onEditRequest}
                        onDeleteRequest={onDeleteRequest}
                        filterId={null}
                        onClearFilter={() => { }}
                        studioAddress={studioAddress}
                        onDownloadPdf={onDownloadPdf}
                        showFilters={false}
                        allServices={services}
                        onSyncToCalendar={onSyncToCalendar}
                        onViewVisualPlan={onViewVisualPlan}
                        onCompleteCheckout={onCompleteCheckout}
                    />
                </div>
            </div>
        </div>
    );
};

const ServicesTab = ({ services, onAddService, onUpdateService, onDeleteService }: any) => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingService, setEditingService] = useState<Service | null>(null);
    const [formData, setFormData] = useState<Partial<Service>>({ category: 'Ear', pain_level: 1 });
    const [isUploading, setIsUploading] = useState(false);

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploading(true);
        try {
            const uploadedUrl = await api.uploadImage(file, 'service-images');
            if (uploadedUrl) {
                setFormData({ ...formData, image_url: uploadedUrl });
            }
        } catch (error) {
            console.error('Error uploading image:', error);
            alert('שגיאה בהעלאת התמונה');
        } finally {
            setIsUploading(false);
        }
    };

    const openModal = (service?: Service) => {
        if (service) {
            setEditingService(service);
            setFormData(service);
        } else {
            setEditingService(null);
            setFormData({ category: 'Ear', pain_level: 1, duration_minutes: 30, price: 100 });
        }
        setIsModalOpen(true);
    };

    const handleSubmit = async () => {
        if (editingService) {
            await onUpdateService(editingService.id, formData);
        } else {
            await onAddService(formData);
        }
        setIsModalOpen(false);
    };

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-serif text-white">ניהול שירותים</h3>
                <Button onClick={() => openModal()} className="flex items-center gap-2 text-sm"><Plus className="w-4 h-4" /> הוסף שירות</Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {services.map((service: Service) => (
                    <Card key={service.id} className="relative group hover:border-brand-primary/30 transition-[border-color,box-shadow] duration-200 ease-emil-out">
                        <div className="absolute top-4 left-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                            <button onClick={() => openModal(service)} className="p-2 bg-brand-surface rounded-full text-brand-primary hover:bg-brand-primary hover:text-brand-dark"><Edit2 className="w-4 h-4" /></button>
                            <button onClick={() => onDeleteService(service.id)} className="p-2 bg-brand-surface rounded-full text-red-400 hover:bg-red-500 hover:text-white"><Trash2 className="w-4 h-4" /></button>
                        </div>
                        <div className="h-40 bg-brand-dark/50 rounded-lg mb-4 overflow-hidden">
                            <img src={service.image_url} alt={service.name} className="w-full h-full object-cover opacity-70 group-hover:scale-105 transition-transform duration-500" />
                        </div>
                        <h4 className="text-lg font-medium text-white mb-1">{service.name}</h4>
                        <div className="flex justify-between items-center text-sm text-slate-400 mb-2">
                            <span>{service.category}</span>
                            <span className="text-brand-primary font-bold">₪{service.price}</span>
                        </div>
                        <p className="text-xs text-slate-500 line-clamp-2">{service.description}</p>
                    </Card>
                ))}
            </div>

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingService ? 'עריכת שירות' : 'שירות חדש'}>
                <div className="space-y-4">
                    <Input label="שם השירות" value={formData.name || ''} onChange={e => setFormData({ ...formData, name: e.target.value })} />
                    <Input label="תיאור" value={formData.description || ''} onChange={e => setFormData({ ...formData, description: e.target.value })} />
                    <Input label="טווח החלמה מאומת (אופציונלי, מוצג ללקוחות)" value={formData.healing_time || ''} onChange={e => setFormData({ ...formData, healing_time: e.target.value })} placeholder="לדוגמה: כ-6 עד 12 חודשים" />
                    <div className="grid grid-cols-2 gap-4">
                        <Input label="מחיר (₪)" type="number" value={formData.price || ''} onChange={e => setFormData({ ...formData, price: Number(e.target.value) })} />
                        <Input label="משך (דקות)" type="number" value={formData.duration_minutes || ''} onChange={e => setFormData({ ...formData, duration_minutes: Number(e.target.value) })} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-sm font-medium text-slate-400 block mb-2">קטגוריה</label>
                            <select
                                className="w-full bg-brand-dark/50 border border-brand-border text-white px-4 py-3 rounded-xl outline-none"
                                value={formData.category}
                                onChange={e => setFormData({ ...formData, category: e.target.value as any })}
                            >
                                <option value="Ear">אוזן</option>
                                <option value="Face">פנים</option>
                                <option value="Body">גוף</option>
                                <option value="Jewelry">תכשיט</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-sm font-medium text-slate-400 block mb-2">תמונה</label>
                            <div className="flex items-center gap-4">
                                {formData.image_url && (
                                    <img src={formData.image_url} alt="Preview" className="w-16 h-16 rounded-lg object-cover border border-white/10" />
                                )}
                                <div className="flex-1">
                                    <label className="flex items-center justify-center gap-2 w-full p-3 border-2 border-dashed border-white/20 rounded-xl hover:border-brand-primary/50 hover:bg-brand-primary/5 transition-[background-color,border-color] duration-150 ease-out cursor-pointer active:scale-[0.98] bg-brand-dark/30 group">
                                        {isUploading ? (
                                            <span className="text-brand-primary">מעלה...</span>
                                        ) : (
                                            <>
                                                <Upload className="w-5 h-5 text-slate-400 group-hover:text-brand-primary transition-colors" />
                                                <span className="text-sm text-slate-400 group-hover:text-white transition-colors">בחר תמונה לשמירה</span>
                                            </>
                                        )}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={handleImageUpload}
                                            disabled={isUploading}
                                        />
                                    </label>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div>
                        <label className="text-sm font-medium text-slate-400 block mb-2">
                            רמת כאב ({formData.pain_level ? `${formData.pain_level}/10` : 'לא צוינה'})
                        </label>
                        <input
                            type="range" min="0" max="10"
                            className="w-full accent-brand-primary"
                            value={formData.pain_level ?? 0}
                            onChange={e => setFormData({ ...formData, pain_level: Number(e.target.value) })}
                        />
                    </div>
                    <Button onClick={handleSubmit} className="w-full mt-4">שמור</Button>
                </div>
            </Modal>
        </div>
    );
};

const SettingsTab = ({ settings, onUpdate }: any) => {
    const [localSettings, setLocalSettings] = useState<StudioSettings>(settings);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => { setLocalSettings(settings); }, [settings]);

    const handleSilentSave = async () => {
        setIsSaving(true);
        await onUpdate(localSettings, true);
        setIsSaving(false);
    };

    const toggleDay = (dayKey: string) => {
        const newHours = { ...localSettings.working_hours };
        newHours[dayKey] = { ...newHours[dayKey], isOpen: !newHours[dayKey].isOpen };
        if (!newHours[dayKey].ranges || newHours[dayKey].ranges.length === 0) {
            newHours[dayKey].ranges = [{ start: "09:00", end: "17:00" }];
        }
        setLocalSettings({ ...localSettings, working_hours: newHours });
        onUpdate({ ...localSettings, working_hours: newHours }, true);
    };

    const updateRange = (dayKey: string, rIdx: number, field: 'start' | 'end', val: number | string) => {
        const newHours = { ...localSettings.working_hours };
        newHours[dayKey].ranges[rIdx][field] = val;
        setLocalSettings({ ...localSettings, working_hours: newHours });
        onUpdate({ ...localSettings, working_hours: newHours }, true);
    };

    const addRange = (dayKey: string) => {
        const newHours = { ...localSettings.working_hours };
        newHours[dayKey].ranges.push({ start: "09:00", end: "17:00" });
        setLocalSettings({ ...localSettings, working_hours: newHours });
        onUpdate({ ...localSettings, working_hours: newHours }, true);
    };

    const removeRange = (dayKey: string, rIdx: number) => {
        const newHours = { ...localSettings.working_hours };
        newHours[dayKey].ranges.splice(rIdx, 1);
        setLocalSettings({ ...localSettings, working_hours: newHours });
        onUpdate({ ...localSettings, working_hours: newHours }, true);
    };

    const days = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

    return (
        <div className="space-y-8 pb-12">
            <Card>
                <SectionHeading title="פרטי הסטודיו" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Input
                        label="שם העסק"
                        value={localSettings.studio_details.name}
                        onChange={e => setLocalSettings({ ...localSettings, studio_details: { ...localSettings.studio_details, name: e.target.value } })}
                        onBlur={handleSilentSave}
                    />
                    <Input
                        label="טלפון"
                        value={localSettings.studio_details.phone}
                        onChange={e => setLocalSettings({ ...localSettings, studio_details: { ...localSettings.studio_details, phone: e.target.value } })}
                        onBlur={handleSilentSave}
                    />
                    <Input
                        label="כתובת"
                        value={localSettings.studio_details.address}
                        onChange={e => setLocalSettings({ ...localSettings, studio_details: { ...localSettings.studio_details, address: e.target.value } })}
                        onBlur={handleSilentSave}
                    />
                    <div className="grid grid-cols-2 gap-4">
                        <Input
                            label="קו רוחב (Latitude)"
                            value={localSettings.studio_details.coordinates?.lat || ''}
                            onChange={e => setLocalSettings({
                                ...localSettings,
                                studio_details: {
                                    ...localSettings.studio_details,
                                    coordinates: {
                                        ...localSettings.studio_details.coordinates || { lat: 0, lng: 0 },
                                        lat: Number(e.target.value)
                                    }
                                }
                            })}
                            onBlur={handleSilentSave}
                            placeholder="לדוגמה: 32.0853"
                        />
                        <Input
                            label="קו אורך (Longitude)"
                            value={localSettings.studio_details.coordinates?.lng || ''}
                            onChange={e => setLocalSettings({
                                ...localSettings,
                                studio_details: {
                                    ...localSettings.studio_details,
                                    coordinates: {
                                        ...localSettings.studio_details.coordinates || { lat: 0, lng: 0 },
                                        lng: Number(e.target.value)
                                    }
                                }
                            })}
                            onBlur={handleSilentSave}
                            placeholder="לדוגמה: 34.7818"
                        />
                    </div>
                    <div className="text-xs text-slate-500 -mt-2 mb-2">
                        * ניתן למצוא את הקואורדינטות ב-Google Maps (לחיצה ימנית על המיקום).
                    </div>
                    <Input
                        label="אימייל"
                        value={localSettings.studio_details.email}
                        onChange={e => setLocalSettings({ ...localSettings, studio_details: { ...localSettings.studio_details, email: e.target.value } })}
                        onBlur={handleSilentSave}
                    />
                    <Input
                        label="קישור לאינסטגרם"
                        value={localSettings.studio_details.instagram_url || ''}
                        onChange={e => setLocalSettings({ ...localSettings, studio_details: { ...localSettings.studio_details, instagram_url: e.target.value } })}
                        onBlur={handleSilentSave}
                        placeholder="https://www.instagram.com/yuval_studio"
                    />
                    <Input
                        label="שעות פעילות לתצוגה בפוטר (אופציונלי)"
                        value={localSettings.studio_details.hours_text || ''}
                        onChange={e => setLocalSettings({ ...localSettings, studio_details: { ...localSettings.studio_details, hours_text: e.target.value } })}
                        onBlur={handleSilentSave}
                        placeholder="לדוגמה: א'-ה' 10:00–19:00 | בתיאום תור מראש"
                    />
                    <Input
                        label="טווח ימים פתוח להזמנות (Horizon Days)"
                        type="number"
                        value={localSettings.studio_details.booking_horizon_days ?? DEFAULT_BOOKING_HORIZON_DAYS}
                        onChange={e => setLocalSettings({
                            ...localSettings,
                            booking_horizon_days: Number(e.target.value),
                            studio_details: { ...localSettings.studio_details, booking_horizon_days: Number(e.target.value) }
                        })}
                        onBlur={handleSilentSave}
                    />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6 pt-6 border-t border-white/10">
                    <Input
                        label="דמי משלוח רגילים (₪)"
                        type="number"
                        value={localSettings.studio_details.shipping_fee ?? AUTHORITATIVE_SHIPPING_POLICY.deliveryFeeShekels}
                        onChange={e => setLocalSettings({
                            ...localSettings,
                            shipping_fee: Number(e.target.value),
                            studio_details: { ...localSettings.studio_details, shipping_fee: Number(e.target.value) }
                        })}
                        onBlur={handleSilentSave}
                    />
                    <Input
                        label="סף משלוח חינם (₪)"
                        type="number"
                        value={localSettings.studio_details.free_shipping_threshold ?? AUTHORITATIVE_SHIPPING_POLICY.freeShippingThresholdShekels}
                        onChange={e => setLocalSettings({
                            ...localSettings,
                            free_shipping_threshold: Number(e.target.value),
                            studio_details: { ...localSettings.studio_details, free_shipping_threshold: Number(e.target.value) }
                        })}
                        onBlur={handleSilentSave}
                    />
                    <Input
                        label="זמן משלוח משוער"
                        value={localSettings.studio_details.shipping_eta || AUTHORITATIVE_SHIPPING_POLICY.estimatedDeliveryTime}
                        onChange={e => setLocalSettings({
                            ...localSettings,
                            shipping_eta: e.target.value,
                            studio_details: { ...localSettings.studio_details, shipping_eta: e.target.value }
                        })}
                        onBlur={handleSilentSave}
                    />
                </div>
                <div className="grid grid-cols-1 gap-4 mt-6 pt-6 border-t border-white/10">
                    <Input
                        label="כותרת אודות הסטודיו (מוצגת בדף הבית אם הוגדרה)"
                        value={localSettings.studio_details.studio_story_title || ''}
                        onChange={e => setLocalSettings({ ...localSettings, studio_details: { ...localSettings.studio_details, studio_story_title: e.target.value } })}
                        onBlur={handleSilentSave}
                        placeholder="אופציונלי — השאירי ריק אם אינך רוצה להציג מקטע סיפור"
                    />
                    <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1.5">טקסט אודות / הסיפור של הסטודיו</label>
                        <textarea
                            className="w-full bg-brand-dark/50 border border-white/10 rounded-xl p-3 text-white text-sm focus:border-brand-primary outline-none min-h-[90px]"
                            value={localSettings.studio_details.studio_story_body || ''}
                            onChange={e => setLocalSettings({ ...localSettings, studio_details: { ...localSettings.studio_details, studio_story_body: e.target.value } })}
                            onBlur={handleSilentSave}
                            placeholder="כתבי כאן במילים שלך על הניסיון, הסטנדרטים והגישה שלך..."
                        />
                    </div>
                </div>
            </Card>

            <Card>
                <SectionHeading title="יעדים חודשיים" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Input
                        label="יעד הכנסות (₪)"
                        type="number"
                        value={localSettings.monthly_goals.revenue}
                        onChange={e => setLocalSettings({ ...localSettings, monthly_goals: { ...localSettings.monthly_goals, revenue: Number(e.target.value) } })}
                        onBlur={handleSilentSave}
                    />
                    <Input
                        label="יעד תורים"
                        type="number"
                        value={localSettings.monthly_goals.appointments}
                        onChange={e => setLocalSettings({ ...localSettings, monthly_goals: { ...localSettings.monthly_goals, appointments: Number(e.target.value) } })}
                        onBlur={handleSilentSave}
                    />
                </div>
            </Card>

            <Card>
                <div className="flex justify-between items-center mb-6">
                    <SectionHeading title="שעות פעילות" />
                </div>

                <div className="space-y-4">
                    {days.map((dayName, index) => {
                        const dayKey = index.toString();
                        const dayConfig = localSettings.working_hours[dayKey] || { isOpen: false, ranges: [] };

                        return (
                            <div key={dayKey} className={`p-4 rounded-xl border transition-[background-color,border-color,opacity] duration-150 ease-out ${dayConfig.isOpen ? 'bg-white/5 border-white/10' : 'bg-transparent border-white/5 opacity-60'}`}>
                                <div className="grid grid-cols-[1fr_auto] md:grid-cols-[100px_60px_1fr] gap-x-4 gap-y-4 items-center md:items-start">
                                    <div className="font-medium text-white md:pt-2">{dayName}</div>

                                    <div className="md:pt-1">
                                        <label className="relative inline-flex items-center cursor-pointer">
                                            <input type="checkbox" className="sr-only peer" checked={dayConfig.isOpen} onChange={() => toggleDay(dayKey)} />
                                            <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform after:duration-150 after:ease-emil-out peer-checked:bg-brand-primary"></div>
                                        </label>
                                    </div>

                                    <div className="col-span-2 md:col-span-1 w-full space-y-3">
                                        {dayConfig.isOpen ? (
                                            <>
                                                {dayConfig.ranges.map((range, rIdx) => (
                                                    <div key={rIdx} className="flex items-center gap-3 w-full">
                                                        <div className="flex-1 flex items-center justify-center gap-2 bg-brand-dark/50 p-2 rounded-lg border border-white/10">
                                                            <select
                                                                className="bg-transparent text-white text-sm outline-none text-center appearance-none cursor-pointer w-full"
                                                                value={formatMinutesToHHMM(parseTimeEndpointToMinutes(range.start) ?? 540)}
                                                                onChange={e => updateRange(dayKey, rIdx, 'start', e.target.value)}
                                                            >
                                                                {Array.from({ length: 48 }).map((_, i) => {
                                                                    const h = Math.floor(i / 2).toString().padStart(2, '0');
                                                                    const m = i % 2 === 0 ? '00' : '30';
                                                                    const val = `${h}:${m}`;
                                                                    return <option key={i} value={val} className="bg-brand-dark text-white">{val}</option>;
                                                                })}
                                                            </select>
                                                            <span className="text-slate-500">-</span>
                                                            <select
                                                                className="bg-transparent text-white text-sm outline-none text-center appearance-none cursor-pointer w-full"
                                                                value={formatMinutesToHHMM(parseTimeEndpointToMinutes(range.end) ?? 1020)}
                                                                onChange={e => updateRange(dayKey, rIdx, 'end', e.target.value)}
                                                            >
                                                                {Array.from({ length: 48 }).map((_, i) => {
                                                                    const h = Math.floor(i / 2).toString().padStart(2, '0');
                                                                    const m = i % 2 === 0 ? '00' : '30';
                                                                    const val = `${h}:${m}`;
                                                                    return <option key={i} value={val} className="bg-brand-dark text-white">{val}</option>;
                                                                })}
                                                            </select>
                                                        </div>

                                                        <button
                                                            onClick={() => removeRange(dayKey, rIdx)}
                                                            className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors shrink-0"
                                                            title="מחק טווח"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                ))}

                                                <button
                                                    onClick={() => addRange(dayKey)}
                                                    className="flex items-center gap-2 text-xs text-brand-primary hover:text-white mt-2 px-3 py-1.5 rounded-lg bg-brand-primary/5 hover:bg-brand-primary/10 border border-brand-primary/10 w-full md:w-fit justify-center transition-colors"
                                                >
                                                    <Plus className="w-3 h-3" /> הוסף טווח שעות
                                                </button>
                                            </>
                                        ) : (
                                            <div className="text-slate-500 text-sm italic md:pt-2">סגור</div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </Card>

            <Card>
                <SectionHeading title="תבניות הודעות וואטסאפ" />
                <div className="space-y-4">
                    <div className="text-xs text-slate-500 mb-2 p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                        <strong>משתנים זמינים:</strong> {'{client_name}'}, {'{date}'}, {'{time}'}, {'{address}'}, {'{service}'}, {'{reason}'}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                            <label className="block text-sm font-medium text-emerald-400 mb-2">אישור תור</label>
                            <textarea
                                className="w-full bg-brand-dark/50 border border-white/10 rounded-lg p-3 text-white text-sm focus:border-brand-primary outline-none min-h-[120px]"
                                value={localSettings.whatsapp_templates?.booking_confirmation || DEFAULT_WHATSAPP_TEMPLATES.booking_confirmation}
                                onChange={e => {
                                    const newTemplates = { ...localSettings.whatsapp_templates, booking_confirmation: e.target.value };
                                    setLocalSettings({ ...localSettings, whatsapp_templates: newTemplates });
                                }}
                                onBlur={handleSilentSave}
                                placeholder="הודעה תישלח כשהתור מאושר..."
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-amber-400 mb-2">תזכורת (ידנית)</label>
                            <textarea
                                className="w-full bg-brand-dark/50 border border-white/10 rounded-lg p-3 text-white text-sm focus:border-brand-primary outline-none min-h-[120px]"
                                value={localSettings.whatsapp_templates?.appointment_reminder || DEFAULT_WHATSAPP_TEMPLATES.appointment_reminder}
                                onChange={e => {
                                    const newTemplates = { ...localSettings.whatsapp_templates, appointment_reminder: e.target.value };
                                    setLocalSettings({ ...localSettings, whatsapp_templates: newTemplates });
                                }}
                                onBlur={handleSilentSave}
                                placeholder="הודעה לתזכורת..."
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-red-400 mb-2">ביטול תור</label>
                            <textarea
                                className="w-full bg-brand-dark/50 border border-white/10 rounded-lg p-3 text-white text-sm focus:border-brand-primary outline-none min-h-[120px]"
                                value={localSettings.whatsapp_templates?.booking_cancellation || DEFAULT_WHATSAPP_TEMPLATES.booking_cancellation}
                                onChange={e => {
                                    const newTemplates = { ...localSettings.whatsapp_templates, booking_cancellation: e.target.value };
                                    setLocalSettings({ ...localSettings, whatsapp_templates: newTemplates });
                                }}
                                onBlur={handleSilentSave}
                                placeholder="הודעה בעת ביטול..."
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-2">תור בבדיקה (Pending)</label>
                            <textarea
                                className="w-full bg-brand-dark/50 border border-white/10 rounded-lg p-3 text-white text-sm focus:border-brand-primary outline-none min-h-[120px]"
                                value={localSettings.whatsapp_templates?.booking_pending || DEFAULT_WHATSAPP_TEMPLATES.booking_pending}
                                onChange={e => {
                                    const newTemplates = { ...localSettings.whatsapp_templates, booking_pending: e.target.value };
                                    setLocalSettings({ ...localSettings, whatsapp_templates: newTemplates });
                                }}
                                onBlur={handleSilentSave}
                                placeholder="הודעה ראשונית בעת קביעת תור..."
                            />
                        </div>
                    </div>
                </div>
            </Card>

            <Card className="border-brand-primary/20 bg-brand-primary/5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-brand-primary/20 rounded-xl text-brand-primary">
                            <Sparkles className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="text-lg font-medium text-white">מעצב האוזן (AI Stylist)</h3>
                            <p className="text-sm text-slate-400">הצג או הסתר את שלב הדמיית ה-AI בתהליך קביעת התור</p>
                        </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={localSettings.enable_ai !== false}
                            onChange={() => {
                                const newVal = localSettings.enable_ai === false;
                                setLocalSettings({ ...localSettings, enable_ai: newVal });
                                onUpdate({ ...localSettings, enable_ai: newVal }, true);
                            }}
                        />
                        <div className="w-14 h-7 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-transform after:duration-150 after:ease-emil-out peer-checked:bg-brand-primary shadow-lg shadow-brand-primary/20"></div>
                    </label>
                </div>
            </Card>

            <Card className="border-brand-primary/20 bg-brand-primary/5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-brand-primary/20 rounded-xl text-brand-primary">
                            <ImageIcon className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="text-lg font-medium text-white">גלריית סטורי</h3>
                            <p className="text-sm text-slate-400">הצג או הסתר את גלריית ההשראה בבחירת הטיפול</p>
                        </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={localSettings.enable_gallery !== false}
                            onChange={() => {
                                const newVal = localSettings.enable_gallery === false;
                                setLocalSettings({ ...localSettings, enable_gallery: newVal });
                                onUpdate({ ...localSettings, enable_gallery: newVal }, true);
                            }}
                        />
                        <div className="w-14 h-7 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-transform after:duration-150 after:ease-emil-out peer-checked:bg-brand-primary shadow-lg shadow-brand-primary/20"></div>
                    </label>
                </div>
            </Card>

            <Card className="border-brand-primary/20 bg-brand-primary/5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-brand-primary/20 rounded-xl text-brand-primary">
                            <Sparkles className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="text-lg font-medium text-white">סטייל מאצ'ר (Style Matcher)</h3>
                            <p className="text-sm text-slate-400">אפשר אזור משחקי להרכבת סטייל מותאם אישית למשתמשים</p>
                        </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={localSettings.enable_style_matcher !== false}
                            onChange={() => {
                                const newVal = localSettings.enable_style_matcher === false;
                                setLocalSettings({ ...localSettings, enable_style_matcher: newVal });
                                onUpdate({ ...localSettings, enable_style_matcher: newVal }, true);
                            }}
                        />
                        <div className="w-14 h-7 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-transform after:duration-150 after:ease-emil-out peer-checked:bg-brand-primary shadow-lg shadow-brand-primary/20"></div>
                    </label>
                </div>
            </Card>

            <Card className="border-brand-primary/20 bg-brand-primary/5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-brand-primary/20 rounded-xl text-brand-primary">
                            <Sparkles className="w-6 h-6" />
                        </div>
                        <div>
                            <h3 className="text-lg font-medium text-white">תצוגת רמת כאב</h3>
                            <p className="text-sm text-slate-400">הצג או הסתר את רמת הכאב (ברקים) בעת בחירת שירות ע"י הלקוח</p>
                        </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                        <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={localSettings.show_pain_level !== false}
                            onChange={() => {
                                const newVal = localSettings.show_pain_level === false;
                                setLocalSettings({ ...localSettings, show_pain_level: newVal });
                                onUpdate({ ...localSettings, show_pain_level: newVal }, true);
                            }}
                        />
                        <div className="w-14 h-7 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-transform after:duration-150 after:ease-emil-out peer-checked:bg-brand-primary shadow-lg shadow-brand-primary/20"></div>
                    </label>
                </div>
            </Card>
        </div >
    );
};


const ConsentPdfTemplate = ({ data, settings }: { data: Appointment, settings: StudioSettings }) => {
    const extractId = (notes?: string) => {
        const match = notes?.match(/ת\.ז: (\d+)/);
        return match ? match[1] : null;
    };

    const nationalId = extractId(data.notes);

    return (
        <div id="pdf-template" className="bg-white text-black p-12 w-[210mm] min-h-[297mm] mx-auto font-sans direction-rtl relative box-border" style={{ direction: 'rtl' }}>
            <div className="text-center border-b-2 border-black pb-8 mb-8">
                <h1 className="text-4xl font-serif font-bold mb-2">{settings.studio_details.name}</h1>
                <p className="text-sm text-gray-600">{settings.studio_details.address} | {settings.studio_details.phone}</p>
                <h2 className="text-2xl font-bold mt-6 underline">הצהרת בריאות ואישור ביצוע פירסינג</h2>
            </div>

            <div className="mb-8 bg-gray-50 p-6 rounded-xl border border-gray-200">
                <h3 className="font-bold text-lg mb-4 border-b border-gray-300 pb-2">פרטי הלקוח/ה</h3>
                <div className="grid grid-cols-2 gap-6 text-sm">
                    <p className="border-b border-gray-200 pb-1"><strong>שם מלא:</strong> {data.client_name}</p>
                    <p className="border-b border-gray-200 pb-1"><strong>תעודת זהות:</strong> {nationalId || '_________________'}</p>
                    <p className="border-b border-gray-200 pb-1"><strong>טלפון:</strong> {data.client_phone}</p>
                    <p className="border-b border-gray-200 pb-1"><strong>תאריך:</strong> {new Date(data.start_time).toLocaleDateString('he-IL')}</p>
                    <p className="col-span-2 border-b border-gray-200 pb-1"><strong>שירות מבוקש:</strong> {data.service_name || 'פירסינג'}</p>
                </div>
            </div>

            {data.is_under_16 && (
                <div className="mb-8 bg-gray-100 p-6 rounded-xl border border-gray-300">
                    <h3 className="font-bold text-lg mb-4 border-b border-gray-300 pb-2 text-black">פרטי הורה מאשר (לקוח מתחת לגיל 16)</h3>
                    <div className="grid grid-cols-2 gap-6 text-sm">
                        <p className="border-b border-gray-300 pb-1"><strong>שם ההורה:</strong> {data.parent_name || '_________________'}</p>
                        <p className="border-b border-gray-300 pb-1"><strong>ת.ז הורה:</strong> {data.parent_id || '_________________'}</p>
                        <p className="border-b border-gray-300 pb-1 col-span-2"><strong>טלפון הורה:</strong> {data.parent_phone || '_________________'}</p>
                    </div>
                </div>
            )}

            <div className="mb-8 text-sm leading-relaxed">
                <h3 className="font-bold text-lg mb-4 underline">הצהרת הלקוח/ה:</h3>

                <div className="space-y-3 text-justify">
                    <p>- {data.is_under_16 ? 'אני מצהיר/ה כי אני ההורה/אפוטרופוס החוקי של הקטין שפרטיו מופיעים מעלה, ומאשר/ת את ביצוע הפעולה.' : 'אני מצהיר/ה כי אני מעל גיל 16, או מלווה ע"י הורה/אפוטרופוס חוקי שחתם על אישור זה.'}</p>
                    <p>- אני מצהיר/ה כי איני תחת השפעת אלכוהול או סמים.</p>
                    <p>- אני מצהיר/ה כי איני סובל/ת ממחלות המועברות בדם (כגון צהבת, HIV וכו').</p>
                    <p>- אני מצהיר/ה כי איני סובל/ת מבעיות קרישת דם, סוכרת לא מאוזנת, מחלות לב, אפילפסיה או אלרגיות למתכות.</p>
                    <p>- נשים: אני מצהיר/ה כי איני בהריון ואיני מניקה (רלוונטי לפירסינג בפטמה/טבור).</p>
                    <p>- ידוע לי כי ביצוע הפירסינג כרוך בפציעה מבוקרת של העור וכי קיימים סיכונים לזיהום, צלקות, דחייה או אלרגיה.</p>
                    <p>- קיבלתי הסבר מפורט על אופן הטיפול בפירסינג והבנתי את חשיבות השמירה על היגיינה.</p>
                    <p>- אני משחרר/ת את הסטודיו ואת הפירסר/ית מכל אחריות לנזק שיגרם כתוצאה מטיפול לקוי שלי או אי-מילוי הוראות הטיפול.</p>
                </div>
            </div>

            <div className="mt-auto pt-12 pb-4">
                <p className="mb-8 text-sm">בחתימתי אני מאשר/ת כי קראתי את ההצהרה לעיל, הבנתי את תוכנה ואני מסכים/ה לכל האמור בה.</p>

                <div className="flex justify-between items-end border-t border-black pt-8">
                    <div className="text-center w-1/3">
                        {data.signature ? (
                            <img src={data.signature} alt="Client Signature" className="h-16 mx-auto mb-2 object-contain" />
                        ) : (
                            <div className="h-16 mb-2"></div>
                        )}
                        <p className="border-t border-black pt-2 font-bold">{data.is_under_16 ? 'חתימת ההורה המאשר/ת' : 'חתימת הלקוח/ה'}</p>
                    </div>
                    <div className="text-center w-1/3">
                        <div className="h-16 mb-2 flex items-end justify-center font-script text-2xl">Yuval</div>
                        <p className="border-t border-black pt-2 font-bold">חתימת הפירסר/ית</p>
                    </div>
                </div>

            </div>
        </div>
    );
};

const GalleryTaggingModal = ({ isOpen, onClose, services, currentTags, onSave, image_url }: any) => {
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    useEffect(() => {
        if (isOpen) setSelectedIds(currentTags || []);
    }, [isOpen, currentTags]);

    const toggleService = (id: string) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="תיוג שירותים לתמונה">
            <div className="space-y-6">
                <div className="aspect-video rounded-xl overflow-hidden border border-white/10 bg-brand-dark/50">
                    <img src={image_url} alt="" className="w-full h-full object-cover" />
                </div>

                <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-400 block mb-2">בחר שירותים הכלולים בלוק:</label>
                    <div className="max-h-60 overflow-y-auto custom-scrollbar space-y-2 pr-2">
                        {services.map((service: Service) => {
                            const isSelected = selectedIds.includes(service.id);
                            return (
                                <div
                                    key={service.id}
                                    onClick={() => toggleService(service.id)}
                                    className={`flex justify-between items-center p-3 rounded-lg border cursor-pointer transition-[background-color,border-color] duration-150 ease-out active:scale-[0.98] ${isSelected ? 'bg-brand-primary/10 border-brand-primary/50' : 'bg-white/5 border-white/5 hover:bg-white/10'}`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${isSelected ? 'bg-brand-primary border-brand-primary' : 'border-slate-600'}`}>
                                            {isSelected && <Check className="w-3 h-3 text-brand-dark" />}
                                        </div>
                                        <span className={`text-sm ${isSelected ? 'text-white font-medium' : 'text-slate-400'}`}>{service.name}</span>
                                    </div>
                                    <span className="text-xs text-brand-primary">₪{service.price}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                <Button onClick={() => onSave(selectedIds)} className="w-full">שמור תיוגים</Button>
            </div>
        </Modal>
    );
};

const GalleryTab = ({ gallery, onDelete, onUpload, onUpdateTags, services }: any) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [taggingItem, setTaggingItem] = useState<any | null>(null);

    const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploading(true);
        try {
            const url = await api.uploadImage(file, 'gallery-images');
            if (url) await onUpload(url);
        } catch (e) { console.error(e); }
        finally { setIsUploading(false); }
    };

    return (
        <Card>
            <div className="flex justify-between items-center mb-6">
                <SectionHeading title="ניהול גלריה" />
                <Button variant="outline" onClick={() => fileInputRef.current?.click()} isLoading={isUploading}>
                    <Upload className="w-4 h-4 mr-2" /> העלאת תמונה
                </Button>
                <input type="file" hidden ref={fileInputRef} onChange={handleFile} accept="image/*" />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {gallery.map((item: any) => (
                    <div key={item.id} className="relative aspect-square group rounded-lg overflow-hidden border border-white/10 bg-brand-dark/30">
                        <img src={item.image_url} alt="תמונת גלריה" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity flex items-center justify-center gap-2">
                            <button
                                type="button"
                                onClick={() => setTaggingItem(item)}
                                className="p-2 bg-brand-primary/20 text-brand-primary rounded-full hover:bg-brand-primary hover:text-brand-dark transition-colors duration-150 ease-out active:scale-[0.95]"
                                title="תייג מוצרים"
                                aria-label="תייג שירותים לתמונה"
                            >
                                <Tag className="w-5 h-5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => onDelete(item.id)}
                                className="p-2 bg-red-500/20 text-red-400 rounded-full hover:bg-red-500 hover:text-white transition-colors duration-150 ease-out active:scale-[0.95]"
                                title="מחק תמונה"
                                aria-label="מחק תמונה מהגלריה"
                            >
                                <Trash2 className="w-5 h-5" />
                            </button>
                        </div>
                        {item.taggedServices?.length > 0 ? (
                            <div className="absolute top-2 right-2 px-2 py-0.5 bg-brand-primary/90 text-brand-dark text-[10px] rounded-full font-bold shadow-lg">
                                {item.taggedServices.length} תיוגים
                            </div>
                        ) : (
                            <div className="absolute top-2 right-2 px-2 py-0.5 bg-amber-500/90 text-black text-[10px] rounded-full font-bold shadow-lg">
                                ללא תיוג
                            </div>
                        )}
                    </div>
                ))}
            </div>

            <GalleryTaggingModal
                isOpen={!!taggingItem}
                onClose={() => setTaggingItem(null)}
                image_url={taggingItem?.image_url}
                services={services}
                currentTags={taggingItem?.taggedServices?.map((s: any) => s.id)}
                onSave={async (newTags: string[]) => {
                    await onUpdateTags(taggingItem.id, newTags);
                    setTaggingItem(null);
                }}
            />
        </Card>
    );
};




// --- Notifications Tab ---
const NotificationsTab = ({ settings, onUpdate }: { settings: StudioSettings; onUpdate: (s: StudioSettings, silent?: boolean) => void }) => {
    const [localSettings, setLocalSettings] = useState<StudioSettings>(settings);
    const [saved, setSaved] = useState(false);

    const update = (key: keyof StudioSettings, value: any) => {
        setLocalSettings(prev => ({ ...prev, [key]: value }));
    };

    const handleSave = async () => {
        await onUpdate(localSettings, false);
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
    };

    const Toggle = ({ enabled, onToggle }: { enabled?: boolean; onToggle: () => void }) => (
        <button
            onClick={onToggle}
            className={`relative w-12 h-6 rounded-full transition-colors duration-200 focus:outline-none ${enabled ? 'bg-brand-primary' : 'bg-slate-700'}`}
        >
            <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200 ${enabled ? 'translate-x-[26px]' : 'translate-x-0.5'}`} />
        </button>
    );

    const Field = ({ label, value, onChange, placeholder, type = 'text', mono = true }: any) => (
        <div>
            <label className="text-xs text-slate-400 mb-1 block">{label}</label>
            <input
                type={type}
                value={value || ''}
                onChange={e => onChange(e.target.value)}
                placeholder={placeholder}
                className={`w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-slate-600 outline-none focus:border-brand-primary/50 ${mono ? 'font-mono' : ''}`}
            />
        </div>
    );

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between mb-2">
                <div>
                    <h2 className="text-xl font-serif text-white">הגדרות התראות</h2>
                    <p className="text-sm text-slate-400 mt-0.5">שליחת עדכונים מצד השרת כשלקוחה קובעת תור או מזמינה תכשיט</p>
                </div>
                <Button onClick={handleSave} variant="primary" className="flex items-center gap-2">
                    {saved ? <><Check className="w-4 h-4" /> נשמר!</> : <><Save className="w-4 h-4" /> שמור הגדרות</>}
                </Button>
            </div>
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200 leading-relaxed">
                <strong>המלצת אבטחה:</strong> שליחת ההתראות מתבצעת בצד השרת ואינה נחשפת בדפדפן. מומלץ להגדיר את מפתחות ההתראות בהגדרות הסביבה המאובטחות של השרת ב-Vercel כך שלא יישמרו כלל בטבלת ההגדרות.
            </div>

            {/* Telegram */}
            <Card className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-xl">💬</div>
                        <div>
                            <div className="font-medium text-white">התראות Telegram</div>
                            <div className="text-xs text-slate-500">שלח הודעה לבוט טלגרם בכל תור חדש</div>
                        </div>
                    </div>
                    <Toggle enabled={localSettings.enable_telegram_notifications} onToggle={() => update('enable_telegram_notifications', !localSettings.enable_telegram_notifications)} />
                </div>
                {localSettings.enable_telegram_notifications && (
                    <div className="pt-3 border-t border-white/5 space-y-3">
                        <Field label="Bot Token" value={localSettings.telegram_bot_token} onChange={(v: string) => update('telegram_bot_token', v)} placeholder="123456789:AAFxxxxxx..." />
                        <Field label="Chat ID" value={localSettings.telegram_chat_id} onChange={(v: string) => update('telegram_chat_id', v)} placeholder="-100xxxxxxxxxx" />
                        <div className="text-xs text-slate-500 bg-white/5 rounded-lg p-3">
                            💡 <strong className="text-slate-400">איך להגדיר:</strong> 1) צור בוט ב-@BotFather והעתק את ה-Token. 2) הוסף אותו לקבוצה או שיחה ישירה. 3) קבל את ה-Chat ID דרך @userinfobot.
                        </div>
                    </div>
                )}
            </Card>

            {/* Email */}
            <Card className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-xl">📧</div>
                        <div>
                            <div className="font-medium text-white">התראות Email (EmailJS)</div>
                            <div className="text-xs text-slate-500">שליחת אימייל אוטומטית בכל תור חדש</div>
                        </div>
                    </div>
                    <Toggle enabled={localSettings.enable_email_notifications} onToggle={() => update('enable_email_notifications', !localSettings.enable_email_notifications)} />
                </div>
                {localSettings.enable_email_notifications && (
                    <div className="pt-3 border-t border-white/5 space-y-3">
                        <Field label="EmailJS Service ID" value={localSettings.emailjs_service_id} onChange={(v: string) => update('emailjs_service_id', v)} placeholder="service_xxxxxxxx" />
                        <Field label="EmailJS Template ID" value={localSettings.emailjs_template_id} onChange={(v: string) => update('emailjs_template_id', v)} placeholder="template_xxxxxxxx" />
                        <Field label="EmailJS Public Key" value={localSettings.emailjs_public_key} onChange={(v: string) => update('emailjs_public_key', v)} placeholder="PUBLIC_KEY" />
                        <Field label="כתובת אימייל לקבלת ההתראות" value={localSettings.notification_email} onChange={(v: string) => update('notification_email', v)} placeholder="yuval@example.com" mono={false} />
                        <div className="text-xs text-slate-500 bg-white/5 rounded-lg p-3">
                            💡 <strong className="text-slate-400">איך להגדיר:</strong> הירשמי ל-<a href="https://emailjs.com" target="_blank" rel="noreferrer" className="text-brand-primary hover:underline">emailjs.com</a> (חינם עד 200 הודעות/חודש), צרי Template עם שדות to_email, client_name, client_phone, service_name, appointment_date.
                        </div>
                    </div>
                )}
            </Card>

            {/* Google Calendar Auto-Sync */}
            <Card className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center text-xl">📅</div>
                        <div>
                            <div className="font-medium text-white">סנכרון אוטומטי ליומן Google</div>
                            <div className="text-xs text-slate-500">כל תור חדש יתווסף אוטומטית ליומן</div>
                        </div>
                    </div>
                    <Toggle enabled={localSettings.enable_calendar_sync} onToggle={() => update('enable_calendar_sync', !localSettings.enable_calendar_sync)} />
                </div>
                {localSettings.enable_calendar_sync && (
                    <div className="pt-3 border-t border-white/5">
                        <div className="text-xs text-slate-500 bg-white/5 rounded-lg p-3">
                            💡 <strong className="text-slate-400">איך עובד:</strong> בכל קביעת תור חדשה תתבצע קריאה לגוגל Calendar API (Google Sign-In נדרש). האפשרות הזו תסנכרן לאותו חשבון גוגל שמחובר ל-Admin.
                        </div>
                    </div>
                )}
            </Card>
        </div>
    );
};


const WaitlistTab = ({ entries }: { entries: WaitlistRequest[] }) => {
    return (
        <Card>
            <div className="flex justify-between items-center mb-6">
                <div>
                    <SectionHeading title="רשימת המתנה לתורים" />
                    <p className="text-xs text-slate-400 mt-1">פניות מלקוחות שלא מצאו שעה פנויה או שהיומן היה סגור</p>
                </div>
                <span className="text-xs bg-brand-primary/15 text-brand-primary px-3 py-1.5 rounded-full font-semibold">
                    {entries.length} פניות
                </span>
            </div>
            {entries.length === 0 ? (
                <p className="text-slate-400 text-sm py-8 text-center">אין כרגע בקשות ברשימת ההמתנה.</p>
            ) : (
                <div className="space-y-3">
                    {entries.map((entry) => {
                        const cleanPhone = (entry.client_phone || '').replace(/\D/g, '');
                        const waPhone = cleanPhone.startsWith('0') ? `972${cleanPhone.slice(1)}` : cleanPhone;
                        const replyText = encodeURIComponent(`היי ${entry.client_name}! כאן יובל מהסטודיו לגבי פנייתך ברשימת ההמתנה`);
                        return (
                            <div key={entry.id} className="p-4 rounded-xl bg-white/5 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="space-y-1">
                                    <div className="font-medium text-white">{entry.client_name} <span className="text-xs text-slate-400 font-mono" dir="ltr">{entry.client_phone}</span></div>
                                    <div className="text-xs text-slate-300">
                                        {(entry as any).service_names || 'טיפול כללי'}
                                        {entry.preferred_date ? ` • תאריך מועדף: ${entry.preferred_date}` : ''}
                                    </div>
                                    {entry.notes && <p className="text-xs text-slate-400">{entry.notes}</p>}
                                    <div className="text-[11px] text-slate-500">נשלח ב-{new Date(entry.created_at).toLocaleString('he-IL')}</div>
                                </div>
                                <a
                                    href={`https://wa.me/${waPhone}?text=${replyText}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-4 py-2 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500 hover:text-white text-xs font-medium text-center shrink-0 transition-colors"
                                >
                                    חזרה בוואטסאפ
                                </a>
                            </div>
                        );
                    })}
                </div>
            )}
        </Card>
    );
};

const Admin: React.FC = () => {
    const { user, profile, isAdmin, loading: authLoading, signInWithGoogle, signOut } = useAuth();
    const [loginError, setLoginError] = useState('');
    const [isSigningIn, setIsSigningIn] = useState(false);
    const [activeTab, setActiveTab] = useState('dashboard');
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [services, setServices] = useState<Service[]>([]);
    const [gallery, setGallery] = useState<any[]>([]);
    const [settings, setSettings] = useState<StudioSettings | null>(null);
    const [waitlist, setWaitlist] = useState<WaitlistRequest[]>([]);
    const [stats, setStats] = useState({ revenue: 0, appointments: 0, pending: 0 });
    const [isLoading, setIsLoading] = useState(false);


    // Toast Notification State
    const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' } | null>(null);

    // Filters & Modals
    const [filterId, setFilterId] = useState<string | null>(null);
    const [modalData, setModalData] = useState<{ isOpen: boolean, type: 'cancel' | null, item: any | null }>({ isOpen: false, type: null, item: null });
    const [pdfData, setPdfData] = useState<Appointment | null>(null);
    const [imageToDeleteId, setImageToDeleteId] = useState<string | null>(null);

    // New State for Visual Plan Viewer
    const [visualPlanData, setVisualPlanData] = useState<any | null>(null);
    const [selectedUserProfile, setSelectedUserProfile] = useState<any | null>(null);
    const [checkoutApt, setCheckoutApt] = useState<any | null>(null);
    const [quickSaleOpen, setQuickSaleOpen] = useState(false);
    const [editingQuickSale, setEditingQuickSale] = useState<any>(null);

    const showNotification = (message: string, type: 'success' | 'error') => {
        setToast({ message, type });
    };

    const fetchData = useCallback(async (silent = false) => {
        if (!silent) setIsLoading(true);
        try {
            const boot = await api.getAdminBootstrap();
            setAppointments(boot.appointments);
            setServices(boot.services);
            setSettings(boot.settings);
            setStats(boot.stats);
            setGallery(boot.gallery.items);
            setWaitlist(boot.waitlist || []);
            setLoginError('');
        } catch (err: any) {
            if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
                setLoginError(err.message || 'נדרשת הזדהות כמנהל מערכת');
            } else {
                showNotification(err?.message || 'שגיאה בטעינת נתוני המערכת', 'error');
            }
        } finally {
            if (!silent) setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (user && isAdmin) {
            fetchData();
            calendarService.initClient();
        }
    }, [user, isAdmin, fetchData]);

    const handleSyncToCalendar = async (apt: Appointment) => {
        try {
            // Find service duration
            const service = services.find(s => s.id === apt.service_id);
            const duration = service ? service.duration_minutes : 30;

            await calendarService.syncAppointment(apt, duration);
            showNotification(`האירוע עבור ${apt.client_name} סונכרן ליומן בהצלחה!`, 'success');
        } catch (error: any) {
            console.error(error);
            showNotification('שגיאה בסנכרון ליומן: ' + error.message, 'error');
        }
    };

    const handleBulkSync = async (appointmentsToSync: Appointment[]) => {
        if (!confirm(`האם לסנכרן ${appointmentsToSync.length} תורים ליומן גוגל?`)) return;

        let successCount = 0;
        let failCount = 0;

        for (const apt of appointmentsToSync) {
            try {
                const service = services.find(s => s.id === apt.service_id);
                const duration = service ? service.duration_minutes : 30;
                await calendarService.syncAppointment(apt, duration);
                successCount++;
            } catch (e) {
                failCount++;
                console.error(e);
            }
        }
        showNotification(`סנכרון הסתיים. הצלחות: ${successCount}, כישלונות: ${failCount}`, failCount > 0 ? 'error' : 'success');
    };

    const handleGoogleAdminLogin = async () => {
        setLoginError('');
        setIsSigningIn(true);
        try {
            await signInWithGoogle({ requireAdmin: true });
        } catch (err: any) {
            setLoginError(err?.message || 'לא ניתן להשלים כניסת מנהל באמצעות Google');
        } finally {
            setIsSigningIn(false);
        }
    };

    const handleCancelAppointment = async () => {
        if (modalData.item) {
            await api.updateAppointmentStatus(modalData.item.id, 'cancelled');
            await api.updateAppointment(modalData.item.id, { notes: (modalData.item.notes || '') + '\nסיבת ביטול: בוטל ע"י מנהל' });
            setModalData({ isOpen: false, type: null, item: null });
            fetchData();
        }
    };

    const handleDownloadPdf = async (apt: Appointment) => {
        setPdfData(apt);
        // Wait for render
        setTimeout(async () => {
            const input = document.getElementById('pdf-template');
            if (input) {
                try {
                    const canvas = await html2canvas(input, {
                        scale: 2,
                        useCORS: true,
                        logging: false,
                        backgroundColor: '#ffffff'
                    });

                    const imgData = canvas.toDataURL('image/jpeg', 0.95);
                    const pdf = new jsPDF({
                        orientation: 'p',
                        unit: 'mm',
                        format: 'a4',
                        compress: true
                    });

                    const pdfWidth = pdf.internal.pageSize.getWidth();
                    const pdfHeight = pdf.internal.pageSize.getHeight();

                    pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
                    pdf.save(`Consent_${apt.client_name.replace(/\s+/g, '_')}.pdf`);

                } catch (err) {
                    console.error("PDF Error:", err);
                    showNotification("שגיאה ביצירת ה-PDF", 'error');
                }
            }
            setPdfData(null);
        }, 500);
    };

    const handleUpdateSettings = async (newSettings: StudioSettings, silent = false) => {
        await api.updateSettings(newSettings);
        fetchData(silent);
    }

    const handleUpdateGalleryTags = async (galleryItemId: string, serviceIds: string[]) => {
        if (!settings) return;
        const newTags = { ...(settings.gallery_tags || {}), [galleryItemId]: serviceIds };
        const updatedSettings = { ...settings, gallery_tags: newTags };
        await handleUpdateSettings(updatedSettings, false); // Changed from true to false to refresh data
        showNotification("התיוגים נשמרו בהצלחה", 'success');
    };

    const handleDeleteAppointment = async (apt: Appointment) => {
        if (window.confirm('האם אתה בטוח שברצונך למחוק תור זה לצמיתות?')) {
            const success = await api.deleteAppointment(apt.id);
            if (success) {
                showNotification('התור נמחק בהצלחה', 'success');
                fetchData();
            } else {
                showNotification('שגיאה במחיקת התור', 'error');
            }
        }
    };

    const handleEditQuickSale = (apt: any) => {
        setEditingQuickSale(apt);
        setQuickSaleOpen(true);
    };

    const handleStatusUpdate = async (id: string, status: 'pending' | 'confirmed' | 'cancelled' | 'completed') => { await api.updateAppointmentStatus(id, status); fetchData(); }
    const handleAddService = async (service: any) => { await api.addService(service); fetchData(); }
    const handleUpdateService = async (id: string, updates: any) => { await api.updateService(id, updates); fetchData(); }
    const handleDeleteService = async (id: string) => { if (window.confirm('האם אתה בטוח?')) { await api.deleteService(id); fetchData(); } }
    const handleGalleryUpload = async (url: string) => { await api.addToGallery(url); fetchData(); }
    const handleDeleteGalleryImage = (id: string) => { setImageToDeleteId(id); }
    const handleConfirmDeleteGalleryImage = async () => { if (imageToDeleteId) { await api.deleteFromGallery(imageToDeleteId); setImageToDeleteId(null); fetchData(); } }

    const handleViewVisualPlan = (apt: Appointment) => {
        const rawData = apt.visual_plan || apt.ai_recommendation_text;
        if (rawData) {
            try {
                const data = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
                setVisualPlanData(data);
            } catch (e) { console.error(e); }
        }
    };

    const handleCompleteCheckout = async (checkoutData: any) => {
        if (!checkoutApt || !settings) return;
        try {
            // Update appointment
            await api.updateAppointment(checkoutApt.id, {
                status: 'completed',
                cart_items: checkoutData.cart_items,
                total_cost: checkoutData.total_cost,
                total_profit: checkoutData.total_profit,
                final_price: checkoutData.final_price
            });

            // Update inventory quantities
            if (checkoutData.cart_items && checkoutData.cart_items.length > 0) {
                // @ts-ignore
                const updatedItems = [...(settings.inventory_items || [])];
                let changed = false;

                for (const item of checkoutData.cart_items) {
                    const idx = updatedItems.findIndex(i => i.id === item.service_id);
                    if (idx !== -1 && updatedItems[idx].stock_quantity !== undefined) {
                        updatedItems[idx] = {
                            ...updatedItems[idx],
                            stock_quantity: Math.max(0, updatedItems[idx].stock_quantity - item.quantity)
                        };
                        changed = true;
                    }
                }

                if (changed) {
                    await handleUpdateSettings({ ...settings, inventory_items: updatedItems } as any, true);
                }
            }

            showNotification('התור הושלם ונשמר בהצלחה', 'success');
            setCheckoutApt(null);
            fetchData(true);
        } catch (error) {
            console.error(error);
            showNotification('שגיאה בשמירת התור', 'error');
        }
    };

    if (authLoading) {
        return <div className="min-h-screen flex items-center justify-center text-brand-primary"><Loader2 className="w-8 h-8 animate-spin" /></div>;
    }

    if (!user || !isAdmin) {
        return (
            <div className="min-h-screen bg-brand-dark flex items-center justify-center p-4">
                <Card className="w-full max-w-md p-8 border-brand-primary/20 space-y-6 text-center">
                    <div>
                        <div className="w-16 h-16 bg-brand-primary/10 rounded-full flex items-center justify-center mx-auto mb-4 text-brand-primary">
                            <Lock className="w-8 h-8" />
                        </div>
                        <h1 className="text-2xl font-serif text-white mb-2">כניסת מנהלת מאובטחת</h1>
                        <p className="text-slate-400 text-sm">
                            הגישה ללוח הבקרה מאומתת בצד השרת דרך חשבון ה-Google המורשה של הסטודיו בלבד.
                        </p>
                    </div>

                    {user && !isAdmin && (
                        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300 space-y-3">
                            <p>החשבון המחובר (<bdi dir="ltr">{profile?.email || user.email}</bdi>) אינו מוגדר כמנהל במערכת.</p>
                            <button
                                type="button"
                                onClick={signOut}
                                className="text-xs underline text-slate-300 hover:text-white"
                            >
                                התנתקי מחשבון זה
                            </button>
                        </div>
                    )}

                    {loginError && (
                        <p className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-xl p-3">{loginError}</p>
                    )}

                    <Button
                        type="button"
                        onClick={handleGoogleAdminLogin}
                        isLoading={isSigningIn}
                        className="w-full"
                    >
                        כניסה עם חשבון Google המורשה
                    </Button>
                </Card>
            </div>
        );
    }

    if (isLoading || !settings) {
        return <div className="min-h-screen flex items-center justify-center text-brand-primary"><Loader2 className="w-8 h-8 animate-spin" /></div>;
    }

    return (
        <div className="min-h-screen bg-brand-dark pb-20 pt-24 relative">
            <AnimatePresence>
                {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
            </AnimatePresence>

            <div className="container mx-auto px-4 lg:px-8">
                <div className="flex flex-col gap-6 mb-10">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <h1 className="text-3xl font-serif text-white mb-1">לוח בקרה</h1>
                            <p className="text-slate-400 text-sm">מחובר כמנהל: <bdi dir="ltr">{profile?.email || user?.email}</bdi></p>
                        </div>
                        <Button type="button" variant="outline" onClick={signOut} className="flex items-center gap-2 text-xs">
                            <LogOut className="w-4 h-4" /> התנתקות
                        </Button>
                    </div>

                    {/* Fixed Tabs Row */}
                    <div className="w-full overflow-x-auto pb-2">
                        <div className="flex flex-row items-center gap-2 p-1 bg-brand-surface/50 rounded-xl min-w-max">
                            {[
                                { id: 'dashboard', icon: Activity, label: 'ראשי' },
                                { id: 'calendar', icon: Calendar, label: 'יומן' },
                                { id: 'appointments', icon: Filter, label: 'ניהול תורים' },
                                { id: 'waitlist', icon: Users, label: `רשימת המתנה (${waitlist.length})` },
                                { id: 'orders', icon: ShoppingBag, label: 'הזמנות תכשיטים 💎' },
                                { id: 'services', icon: Edit2, label: 'שירותים' },
                                { id: 'gallery', icon: ImageIcon, label: 'גלריה' },
                                { id: 'inventory', icon: Box, label: 'מלאי' },
                                { id: 'coupons', icon: Ticket, label: 'קופונים' },
                                { id: 'reports', icon: PieChart, label: 'הוצאות ודוחות' },
                                { id: 'notifications', icon: Bell, label: 'התראות' },
                                { id: 'settings', icon: Settings, label: 'הגדרות' }
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    onClick={() => { setActiveTab(tab.id); if (tab.id !== 'appointments') setFilterId(null); }}
                                    className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-[background-color,color,box-shadow] duration-150 ease-out active:scale-[0.98] whitespace-nowrap ${activeTab === tab.id ? 'bg-brand-primary text-brand-dark shadow-lg' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
                                >
                                    <tab.icon className="w-4 h-4" />
                                    <span>{tab.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <AnimatePresence mode="wait">
                    <m.div key={activeTab} initial={{ opacity: 0, transform: "translateY(8px)" }} animate={{ opacity: 1, transform: "translateY(0px)" }} exit={{ opacity: 0, transform: "translateY(-8px)" }} transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}>
                        {activeTab === 'dashboard' && <DashboardTab stats={stats} appointments={appointments} onViewAppointment={(id: string) => { setFilterId(id); setActiveTab('appointments'); }} settings={settings} onUpdateSettings={handleUpdateSettings} services={services} onSyncToCalendar={handleSyncToCalendar} onViewVisualPlan={handleViewVisualPlan} onCompleteCheckout={setCheckoutApt} onEditRequest={handleEditQuickSale} onDeleteRequest={handleDeleteAppointment} />}
                        {activeTab === 'calendar' && <CalendarTab appointments={appointments} onStatusUpdate={handleStatusUpdate} onCancelRequest={(apt: Appointment) => setModalData({ isOpen: true, type: 'cancel', item: apt })} studioAddress={settings.studio_details?.address} onDownloadPdf={handleDownloadPdf} services={services} onSyncToCalendar={handleSyncToCalendar} onViewVisualPlan={handleViewVisualPlan} onCompleteCheckout={setCheckoutApt} onEditRequest={handleEditQuickSale} onDeleteRequest={handleDeleteAppointment} />}
                        {activeTab === 'appointments' && (
                            <AppointmentsList
                                appointments={appointments}
                                onStatusUpdate={handleStatusUpdate}
                                onCancelRequest={(apt: Appointment) => setModalData({ isOpen: true, type: 'cancel', item: apt })}
                                onEditRequest={handleEditQuickSale}
                                onDeleteRequest={handleDeleteAppointment}
                                filterId={filterId}
                                onClearFilter={() => setFilterId(null)}
                                studioAddress={settings.studio_details?.address}
                                onDownloadPdf={handleDownloadPdf}
                                allServices={services}
                                onSyncToCalendar={handleSyncToCalendar}
                                onBulkSync={handleBulkSync}
                                onViewVisualPlan={handleViewVisualPlan}
                                onViewProfile={(apt: Appointment) => setSelectedUserProfile(apt)}
                                settings={settings}
                                onCompleteCheckout={setCheckoutApt}
                            />
                        )}
                        {activeTab === 'waitlist' && <WaitlistTab entries={waitlist} />}
                        {activeTab === 'orders' && <JewelryOrdersTab />}
                        {activeTab === 'services' && <ServicesTab services={services} onAddService={handleAddService} onUpdateService={handleUpdateService} onDeleteService={handleDeleteService} />}
                        {activeTab === 'gallery' && <GalleryTab gallery={gallery} onUpload={handleGalleryUpload} onDelete={handleDeleteGalleryImage} services={services} settings={settings} onUpdateSettings={handleUpdateSettings} onUpdateTags={handleUpdateGalleryTags} />}
                        {activeTab === 'inventory' && <InventoryTab settings={settings} onUpdate={handleUpdateSettings} />}
                        {activeTab === 'coupons' && <CouponsTab settings={settings} onUpdate={handleUpdateSettings} />}
                        {activeTab === 'reports' && <ReportsTab appointments={appointments} stats={stats} />}
                        {activeTab === 'notifications' && <NotificationsTab settings={settings} onUpdate={handleUpdateSettings} />}
                        {activeTab === 'settings' && <SettingsTab settings={settings} onUpdate={handleUpdateSettings} />}
                    </m.div>
                </AnimatePresence>

                {/* Quick Sale floating button - positioned above bottom-left cookie trigger */}
                <button
                    type="button"
                    onClick={() => setQuickSaleOpen(true)}
                    className="floating-widget-suppress-on-modal fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-4 sm:bottom-20 sm:left-6 z-50 flex items-center gap-2 bg-brand-primary text-brand-dark font-bold px-4 py-2.5 sm:px-5 sm:py-3 rounded-2xl shadow-2xl shadow-brand-primary/30 hover:shadow-brand-primary/50 hover:scale-105 active:scale-[0.97] transition-[background-color,box-shadow,transform] duration-150 ease-emil-out text-sm"
                >
                    <Zap className="w-4 h-4" />
                    קופה מהירה
                </button>
            </div>

            <ConfirmationModal isOpen={modalData.isOpen} onClose={() => setModalData({ ...modalData, isOpen: false })} onConfirm={handleCancelAppointment} title="ביטול תור" description="האם אתה בטוח?" confirmText="בטל" variant="danger" />
            <ConfirmationModal isOpen={!!imageToDeleteId} onClose={() => setImageToDeleteId(null)} onConfirm={handleConfirmDeleteGalleryImage} title="מחיקת תמונה" description="האם למחוק תמונה זו?" confirmText="מחק" variant="danger" />

            {/* AI Visual Plan Modal */}
            <Modal isOpen={!!visualPlanData} onClose={() => setVisualPlanData(null)} title="תוכנית עיצוב AI">
                {visualPlanData && (
                    <div className="space-y-4">
                        <div className="relative w-full rounded-2xl overflow-hidden bg-black/40 border border-white/10 shadow-2xl">
                            <img
                                src={visualPlanData.userImage || visualPlanData.original_image}
                                alt="AI Plan"
                                className="w-full h-auto block"
                                onError={(e) => {
                                    (e.target as HTMLImageElement).src = 'https://via.placeholder.com/400?text=Image+Not+Found';
                                }}
                            />
                            {/* Render Recommendations with Actual Jewelry Images */}
                            {visualPlanData.recommendations?.map((rec: any, idx: number) => {
                                // Filter: Only show if this item was selected by the user
                                const isSelected = visualPlanData.selected_items?.includes(rec.jewelry_id);
                                if (!isSelected) return null;

                                const jewelry = JEWELRY_CATALOG.find(j => j.id === rec.jewelry_id);
                                return (
                                    <div
                                        key={`rec-${idx}`}
                                        style={{ left: `${rec.x}%`, top: `${rec.y}%` }}
                                        className="absolute w-8 h-8 transform -translate-x-1/2 -translate-y-1/2"
                                        title={rec.location}
                                    >
                                        <div className="w-full h-full rounded-full border-2 border-brand-primary bg-white overflow-hidden shadow-[0_0_15px_rgba(212,181,133,0.5)]">
                                            {jewelry ? (
                                                <img src={jewelry.image_url} alt={jewelry.name} className="w-full h-full object-cover" />
                                            ) : (
                                                <div className="w-full h-full bg-brand-primary/50 animate-pulse" />
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        <div className="bg-white/5 p-4 rounded-xl text-right">
                            <h4 className="text-white font-medium mb-2">מיקומי פירסינג מומלצים</h4>
                            <ul className="space-y-2">
                                {visualPlanData.recommendations?.map((rec: any, i: number) => (
                                    <li key={i} className="text-xs text-slate-300 flex items-start gap-2">
                                        <span className="w-1.5 h-1.5 rounded-full bg-brand-primary mt-1.5 shrink-0"></span>
                                        <span>
                                            <strong className="text-white">{rec.location}:</strong> {rec.description}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        {/* Selected Items List in Modal */}
                        {visualPlanData.selected_items && visualPlanData.selected_items.length > 0 && (
                            <div className="bg-white/5 p-4 rounded-xl text-right mt-2">
                                <h4 className="text-white font-medium mb-2">פריטים שנבחרו</h4>
                                <div className="flex flex-wrap gap-2">
                                    {visualPlanData.selected_items.map((itemId: string) => {
                                        const item = JEWELRY_CATALOG.find(j => j.id === itemId);
                                        return item ? (
                                            <span key={itemId} className="text-xs bg-brand-primary/10 text-brand-primary px-2 py-1 rounded border border-brand-primary/20 flex items-center gap-1">
                                                <Sparkles className="w-3 h-3" />
                                                {item.name}
                                            </span>
                                        ) : null;
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            <UserProfileModal
                isOpen={!!selectedUserProfile}
                onClose={() => setSelectedUserProfile(null)}
                user={selectedUserProfile}
                appointments={appointments}
            />

            {checkoutApt && settings && (
                <CheckoutModal
                    isOpen={!!checkoutApt}
                    onClose={() => setCheckoutApt(null)}
                    appointment={checkoutApt}
                    // @ts-ignore
                    inventoryItems={settings.inventory_items || []}
                    services={services}
                    baseServicesPrice={checkoutApt.service_price || 0}
                    onSave={handleCompleteCheckout}
                />
            )}

            {/* Quick Sale Modal */}
            <QuickSaleModal
                isOpen={quickSaleOpen}
                editingApt={editingQuickSale}
                onClose={() => { setQuickSaleOpen(false); setEditingQuickSale(null); }}
                services={services}
                settings={settings}
                onSaved={() => { fetchData(); showNotification('מכירה נשמרה בהצלחה! 🎉', 'success'); }}
            />

            <div className="fixed top-0 left-[-9999px] pointer-events-none z-[-50]">
                {pdfData && <ConsentPdfTemplate data={pdfData} settings={settings} />}
            </div>
        </div>
    );
};

export default Admin;