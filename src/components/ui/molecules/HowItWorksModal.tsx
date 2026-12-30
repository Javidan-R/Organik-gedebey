"use client";
import { useApp } from "@/lib/store";

import { complexLabels, deliveryAddressSchema, formatDeliveryAddress, type CheckoutPrice, type DeliveryAddress } from '@/lib/commerce/delivery';
import { calendarDay, PICKUP_BOOKING_DAYS } from '@/lib/commerce/pickup';
import { usePickupSlots } from '@/hooks/usePickupSlots';
import { useState, useEffect, useMemo, useRef, type ChangeEvent } from "react";
import "./checkout-dialog.css";
import {
  User,
  Phone,
  Send,
  PenLine,
  Home,
  Truck,
  Store,
  AlertCircle,
  ChevronRight,
  X,
  Zap,
  Calendar,
  BadgeInfo,
  Clock,
  Banknote,
  Landmark,
  Briefcase,
  MapPin,
  Gift,
} from "lucide-react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useAuth, type Address } from "@/lib/auth-store";
import { estimateDelivery, DELIVERY_TIME_SLOTS } from '@/lib/commerce/delivery';
import { savedCheckoutLocation } from '@/lib/account/addresses';
import { useQuery } from '@tanstack/react-query';
import { requestJson } from '@/lib/api/client';
import { formatBonus } from '@/lib/commerce/bonus';



export interface CartModalItem {
  id: string;
  name: string;
  qty: number;
  price: number;
  variant?: string;
}

export interface PlaceOrderPayload {
  firstName?: string;
  lastName?: string;
  phone?: string;
  deliveryMethod: "pickup" | "delivery";
  deliveryAddress?: DeliveryAddress;
  deliveryAddressId?: string | null;
  saveAddress?: boolean;
  note?: string;
  pickupDate?: string;
  pickupTime?: string;
  pickupTimeSlot?: string;
  pickupSlotId?: string;
  deliveryDate?: string;
  deliveryTimeSlot?: string;
  paymentMethod?: "CASH_ON_DELIVERY" | "BANK_TRANSFER" | "CARD";
  useBonus?: boolean;
}

interface HowItWorksModalProps {
  open: boolean;
  onClose: () => void;
  cartItems?: CartModalItem[];
  cartTotal?: number;
  basketPrice?: Pick<CheckoutPrice, 'subtotal' | 'discount'> & {
    introOffer?: { remaining: number; limit: number; percent: number; freeDeliveryMin: number };
  };
  onPlaceOrder?: (info: PlaceOrderPayload, expectedPrice?: CheckoutPrice) => Promise<CheckoutPrice | undefined>;
}

const PAYMENT_METHODS = [
  { id: "CASH_ON_DELIVERY" as const, label: "Nağd", hint: "Təhvil anında tam məbləği ödəyəcəksiniz", icon: Banknote },
  { id: "BANK_TRANSFER" as const, label: "Bank köçürməsi", hint: "Sifariş təsdiqləndikdən sonra IBAN göndəriləcək", icon: Landmark },
];
const paymentLabel = (method?: string) =>
  method === "BANK_TRANSFER" ? "Bank köçürməsi (IBAN sonra göndəriləcək)" : "Nağd — təhvil zamanı";

/* Çatdırılma vaxt pəncərələri — sifarişə deliveryDate/deliveryTimeSlot kimi yazılır.
   default dəyər "same-day"dır: müştəri heç nə seçməsə də ən sürətli variant götürülür. */
const DELIVERY_WINDOWS = [
  { key: "same-day" as const, label: "Gün ərzində", desc: "Bu gün · pulsuz", days: 0 },
  { key: "timed" as const, label: "Saat seç", desc: "Ödənişli vaxt pəncərəsi", days: 1 },
];

const STEPS = [
  {
    emoji: "🛒",
    title: "Məhsulu seç",
    text: "Təbii kənd məhsulları içindən istədiyini seç.",
    tip: "💡 Mövsümi təzə məhsulları qaçırma!",
  },
  {
    emoji: "📦",
    title: "Səbətə at",
    text: "Məhsulları və hədiyyə səbətlərini seçib miqdarı təyin et.",
    tip: "💡 Sifarişlər hər gün təzə yığılır.",
  },
  {
    emoji: "💬",
    title: "Sifarişi göndər",
    text: "Məlumatları yoxla, sifarişi göndər və vəziyyətini hesabından izlə.",
    tip: "⚡ Əlaqə saxlayıb çatdırılma vaxtını dəqiqləşdiririk.",
  },
  {
    emoji: "✅",
    title: "Təhvil al!",
    text: "Təbii və orqanik məhsullardan zövq al.",
    tip: "🎁 Qapıda nağd və ya köçürmə ilə ödəniş.",
  },
];

export function HowItWorksModal({
  open,
  onClose,
  cartItems = [],
  cartTotal = 0,
  basketPrice,
  onPlaceOrder,
}: HowItWorksModalProps) {
  const { user, isAuthenticated } = useAuth();
  const [step, setStep] = useState(0);
  const [, setDontShowAgain] = useLocalStorage("how-it-works-seen", false);
  const [checked, setChecked] = useState(false);

  // Form State
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<"pickup" | "delivery">(
    "delivery"
  );
  const [paymentMethod, setPaymentMethod] = useState<"CASH_ON_DELIVERY" | "BANK_TRANSFER">("CASH_ON_DELIVERY");
  const [destination, setDestination] = useState<'other' | 'mida' | 'kristal' | 'house'>('other');
  const [address, setAddress] = useState({ location: '', building: '', block: '', apartment: '', houseNumber: '' });
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const addressQuery = useQuery({
    queryKey: ['account-addresses', user?.id],
    enabled: open && Boolean(onPlaceOrder && isAuthenticated && user?.id),
    queryFn: ({ signal }) => requestJson<{ addresses: Address[]; lastDeliveryAddress?: string | null }>('/api/account/addresses', { signal, cache: 'no-store' }),
    staleTime: 0,
    retry: false,
  });
  const savedAddresses = useMemo(() => addressQuery.data?.addresses ?? user?.addresses ?? [], [addressQuery.data, user?.addresses]);
  const [addressLoaded, setAddressLoaded] = useState(false);
  const knownComplex = destination === 'mida' || destination === 'kristal';
  /* «Digər ünvan» üçün bina/blok/mənzil istəyə bağlı sahələrdir —
     tanınmış komplekslərdə isə hamısı mütləqdir (kuryer üçün). */
  const deliveryAddress: DeliveryAddress = destination === 'house'
    ? { kind: 'house', location: address.location || undefined, houseNumber: address.houseNumber }
    : destination === 'other'
      ? {
          kind: 'apartment', complex: 'other',
          location: address.location || undefined,
          building: address.building || undefined,
          block: address.block || undefined,
          apartment: address.apartment || undefined,
        }
      : {
          kind: 'apartment', complex: destination,
          location: address.location || undefined,
          building: address.building, block: address.block, apartment: address.apartment,
        };
  /* İstifadəçinin saxlanmış ünvanını formanı doldurmaq üçün çevirir.
     ünvan mətni serverdə yenə DeliveryAddress-dən formatlanır —
     bağlı ünvan id-si yalnız sifarişin hesab tarixçəsinə yazılır. */
  const applySavedAddress = (saved: Address) => {
    const label = saved.label?.toLocaleLowerCase('az');
    const legacyComplex = label === 'mi̇da' || label === 'mida' || label === 'mıda' ? 'mida' : label === 'kristal' ? 'kristal' : null;
    const block = saved.notes?.match(/(?:^|[·\s])blok\s+([^·]+)/iu)?.[1]?.trim() ?? '';
    const house = saved.building?.match(/^ev\s+(.+)/iu);
    setDestination(legacyComplex ?? (house ? 'house' : 'other'));
    setAddress({
      location: legacyComplex ? '' : savedCheckoutLocation(saved),
      building: house ? '' : saved.building ?? '',
      block,
      apartment: saved.apartment ?? '',
      houseNumber: house?.[1] ?? '',
    });
    setSelectedAddressId(legacyComplex && (!block || !saved.building || !saved.apartment) ? null : saved.id);
    const nameParts = (saved.fullName ?? '').trim().split(/\s+/).filter(Boolean);
    if (nameParts.length) {
      setFirstName(nameParts[0]);
      setLastName(nameParts.slice(1).join(' '));
    }
    if (saved.phone) setPhone(saved.phone);
    setErrors(current => {
      const next = { ...current };
      delete next.address; delete next.firstName; delete next.lastName; delete next.phone;
      return next;
    });
  };
  const editAddressField = (field: keyof typeof address) => (event: ChangeEvent<HTMLInputElement>) => {
    setSelectedAddressId(null);
    setAddress(current => ({ ...current, [field]: event.target.value }));
  };
  const numberFields = destination === 'house'
    ? [['houseNumber', 'Ev №', true]] as const
    : destination === 'other'
      ? [['building', 'Bina №', false], ['block', 'Blok / giriş', false], ['apartment', 'Mənzil №', false]] as const
      : [['building', 'Bina №', true], ['block', 'Blok / giriş', true], ['apartment', 'Mənzil №', true]] as const;
  const [quote, setQuote] = useState<{ fingerprint: string; price: CheckoutPrice }>();
  const [submitError, setSubmitError] = useState('');
  const [pickupRange] = useState(() => {
    const start = new Date();
    const end = new Date(start);
    end.setDate(start.getDate() + PICKUP_BOOKING_DAYS - 1);
    return { start: calendarDay(start), end: calendarDay(end) };
  });
  const [pickupDate, setPickupDate] = useState(pickupRange.start);
  // 🔥 YENİ: Pickup vaxt slotu
  const [pickupTimeSlot, setPickupTimeSlot] = useState("");
  const [deliveryWindow, setDeliveryWindow] = useState<"same-day" | "timed">("same-day");
  const [timedSlot, setTimedSlot] = useState<string>(DELIVERY_TIME_SLOTS[0]);
  const [timedDay, setTimedDay] = useState(1);
  const { slots, isLoading: slotsLoading, error: slotsError, hours, refetch: refetchSlots } = usePickupSlots({ date: pickupDate, checkout: true, enabled: open && deliveryMethod === 'pickup' });
  const availableSlots = slots.filter(slot => slot.isAvailable && !slot.isHoliday && !slot.isLunchBreak);
  const [note, setNote] = useState("");
  const [useBonus, setUseBonus] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const isCheckout = cartItems.length > 0;

  /* Tələskünlük: hər gün 18:00 (Bakı) çevriminə qədər verilən sifarişlər
     növbəti gün təhvil planına düşür — canlı geri sayım göstərilir.
     Vaxt qalıbsa countdown "sabahkı plan" üçün davam edir. */
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    if (!open || !isCheckout) return;
    const initial = window.setTimeout(() => setNowTick(Date.now()), 0);
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => { window.clearTimeout(initial); window.clearInterval(timer); };
  }, [open, isCheckout]);


  /* Açıq modal arxa fonun scroll-unu kilidləyir (mobil-də "itmiş" hiss hissi üçün) */
  useEffect(() => {
    if (!open) return;
    const element = dialogRef.current;
    if (!element) return;
    element.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      if (element.open) element.close();
      document.body.style.overflow = previous;
    };
  }, [open]);

  const account = isAuthenticated ? user : null;
  const [flow, setFlow] = useState<{ open: boolean; checkout: boolean; userId?: string }>();
  if (flow?.open !== open || flow?.checkout !== isCheckout || flow?.userId !== account?.id) {
    setFlow({ open, checkout: isCheckout, userId: account?.id });
    if (open) {
      setStep(isCheckout ? 3 : 0);
      setErrors({});
      setQuote(undefined);
      setSubmitError('');
      setDeliveryMethod('delivery');
      setPaymentMethod('CASH_ON_DELIVERY');
      setDeliveryWindow('same-day');
      setTimedSlot(DELIVERY_TIME_SLOTS[0]);
      setTimedDay(1);
      setPickupTimeSlot('');
      setFirstName(account?.firstName || '');
      setLastName(account?.lastName || '');
      setPhone(account?.phone || '');
      setAddress({ location: '', building: '', block: '', apartment: '', houseNumber: '' });
      setSelectedAddressId(null);
      setAddressLoaded(false);
      setUseBonus(true);
      /* Saxlanmış əsas ünvan varsa, formanı birbaşa onunla doldur —
         müştəri ünvanı yenidən yazmadan sifarişi tamamlayır. */
      const preferred = savedAddresses.find(item => item.isDefault) ?? savedAddresses[0];
      if (isCheckout && preferred) applySavedAddress(preferred);
    }
  }

  if (open && isCheckout && !addressLoaded && addressQuery.isSuccess) {
    setAddressLoaded(true);
    if (!selectedAddressId && !Object.values(address).some(Boolean)) {
      const preferred = savedAddresses.find(item => item.isDefault) ?? savedAddresses[0];
      if (preferred) applySavedAddress(preferred);
      else if (addressQuery.data.lastDeliveryAddress) {
        setDestination('other');
        setAddress(current => ({ ...current, location: addressQuery.data.lastDeliveryAddress! }));
      }
    }
  }

  /* Bonus balansı — yalnız modal açıq və istifadəçi daxil olanda çəkilir.
     Qiymət yenidən hesablanması fingerprint vasitəsilə quote-u
     avtomatik etibarsız edir. */
  const bonusQuery = useQuery({
    queryKey: ['account-bonus', account?.id],
    enabled: open && isCheckout && isAuthenticated && Boolean(account?.id),
    queryFn: ({ signal }) => requestJson<{ bonus?: { balance?: number } }>('/api/account/loyalty', { signal, cache: 'no-store' }),
    staleTime: 30_000,
    retry: false,
  });
  const bonusBalance = bonusQuery.data?.bonus?.balance ?? 0;

  const selectedSlot = availableSlots.find(slot => slot.id === pickupTimeSlot);
  const bakuNow = new Date(nowTick + 4 * 3_600_000);
  const todayMinutes = bakuNow.getUTCHours() * 60 + bakuNow.getUTCMinutes();
  const todaySlots = DELIVERY_TIME_SLOTS.filter(slot => Number(slot.slice(0, 2)) * 60 > todayMinutes);
  const effectiveTimedDay = timedDay === 0 && todaySlots.length ? 0 : 1;
  const eligibleTimedSlots = effectiveTimedDay === 0 ? todaySlots : DELIVERY_TIME_SLOTS;
  const chosenTimedSlot = eligibleTimedSlots.find(slot => slot === timedSlot) ?? eligibleTimedSlots[0];
  const deliveryDayOffset = deliveryWindow === 'timed' ? effectiveTimedDay : DELIVERY_WINDOWS.find(w => w.key === deliveryWindow)!.days;
  const payload: PlaceOrderPayload = {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    phone: phone.trim(),
    deliveryMethod,
    deliveryAddress: deliveryMethod === 'delivery' ? deliveryAddress : undefined,
    deliveryAddressId: deliveryMethod === 'delivery' ? selectedAddressId : null,
    saveAddress: deliveryMethod === 'delivery' && isAuthenticated,
    pickupDate: deliveryMethod === 'pickup' ? pickupDate : undefined,
    pickupTimeSlot: selectedSlot && deliveryMethod === 'pickup'
      ? `${selectedSlot.startTime.slice(0, 5)}-${selectedSlot.endTime.slice(0, 5)}` : undefined,
    pickupSlotId: deliveryMethod === 'pickup' ? selectedSlot?.id : undefined,
    pickupTime: undefined,
    paymentMethod,
    note: note.trim() || undefined,
    useBonus: useBonus && bonusBalance > 0 ? true : undefined,
    deliveryDate: deliveryMethod === 'delivery'
      ? calendarDay(new Date(nowTick + deliveryDayOffset * 86_400_000)) + "T00:00:00+04:00"
      : undefined,
    deliveryTimeSlot: deliveryMethod === 'delivery'
      ? (deliveryWindow === "timed" ? chosenTimedSlot : DELIVERY_WINDOWS.find(w => w.key === deliveryWindow)!.label)
      : undefined,
  };
  /* Fingerprint yalnız stabil sahələri saxlayır — stok/şəkil kimi 30 saniyədən
     bir yenilənən sahələr quote-u etibarsız etməməlidir. Qiymət dəyişikliyi isə
     serverdə expectedPrice yoxlaması ilə tutulur. */
  const fingerprint = JSON.stringify([
    payload,
    cartItems.map(item => [item.id, item.name, item.variant, item.qty, item.price]),
  ]);
  const price = quote?.fingerprint === fingerprint ? quote.price : undefined;
  const offer = price ?? basketPrice;
  const reviewing = Boolean(price);

  /* Çatdırılma haqqı təxmini — server qty-nun alınmadığı anda storefront
     qaydası ilə eyni məntiq (subtotal > 50 ₼ → pulsuz, əks halda standart).
     Dəqiq məbləğ ünvan növündən asılı olaraq 2/2 addımda server tərəfindən
     yenidən hesablanır. */
  const subtotalAzn = offer ? offer.subtotal / 100 : cartTotal;
  const deliveryThreshold = useApp(state => state.storefrontConfig.freeShippingThreshold);
  const deliveryPolicy = useApp(state => state.storefrontConfig.deliveryPolicy);
  const estDelivery = estimateDelivery(subtotalAzn, deliveryThreshold, deliveryPolicy, deliveryWindow === "timed" ? chosenTimedSlot : "Gün ərzində");
  const estimatedGrandTotal =
    subtotalAzn - (offer?.discount ?? 0) / 100 +
    (deliveryMethod === 'pickup' ? 0 : price ? price.delivery / 100 : estDelivery.fee);
  useEffect(() => { bodyRef.current?.scrollTo({ top: 0 }); }, [reviewing]);
  const money = (cents: number) => `${(cents / 100).toFixed(2)} ₼`;

  const validateStep = (): boolean => {
    const errs: Record<string, string> = {};

    if (!firstName.trim()) errs.firstName = "Ad tələb olunur";
    if (!lastName.trim()) errs.lastName = "Soyad tələb olunur";

    const cleanPhone = phone.replace(/[\s()-]/g, "");
    if (!cleanPhone) {
      errs.phone = "Telefon nömrəsi tələb olunur";
    } else if (!/^\+?[0-9]{9,15}$/.test(cleanPhone)) {
      errs.phone = "Düzgün nömrə daxil edin (məs: +994501234567)";
    }

    if (deliveryMethod === 'delivery') {
      const parsed = deliveryAddressSchema.safeParse(deliveryAddress);
      if (!parsed.success) errs.address = 'Çatdırılma ünvanının bütün sahələrini doldurun';
    }

    if (deliveryMethod === "pickup") {
      if (!pickupDate) {
        errs.pickupDate = "Təhvil alma tarixini seçin";
      }
      // 🔥 KRİTİK: Vaxt slotu MÜTLƏQ seçilməlidir
      if (!pickupTimeSlot) {
        errs.pickupTimeSlot = "Təhvil alma vaxtını seçin";
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = async () => {
    if (!isCheckout && step < STEPS.length - 1) {
      setStep((s) => s + 1);
      return;
    }

    if (submittingRef.current) return;
    setSubmitError('');
    if (!validateStep()) return;

    if (isCheckout && onPlaceOrder) {
      submittingRef.current = true;
      setSubmitting(true);
      try {
        if (deliveryMethod === 'pickup' && !selectedSlot) throw new Error('Götürmə vaxtını yenidən seçin');
        const nextPrice = await onPlaceOrder(payload, price);
        if (nextPrice) {
          setQuote({ fingerprint, price: nextPrice });
          return;
        }
        if (checked) setDontShowAgain(true);
        onClose();
      } catch (error) {
        setSubmitError(error instanceof Error ? error.message : 'Sifariş yoxlanılmadı. Yenidən cəhd edin.');
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    } else {
      if (checked) setDontShowAgain(true);
      onClose();
    }
  };

  if (!open) return null;

  return (
    <dialog ref={dialogRef} className="checkout-dialog" aria-labelledby="checkout-heading"
      onCancel={event => { event.preventDefault(); if (!submittingRef.current) onClose(); }}
      onClick={event => { if (event.target === event.currentTarget && !submittingRef.current) onClose(); }}>
        <div className="checkout-dialog-inner">
          {/* Header */}
          <div className="checkout-dialog-header">
            <button
              onClick={onClose}
              disabled={submitting}
              className="checkout-dialog-close"
              aria-label="Bağla"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-white/20 rounded-xl">
                <Zap className="w-5 h-5 text-amber-300" />
              </div>
              <div>
                <h2 id="checkout-heading" className="text-lg font-black tracking-wide">
                  {isCheckout ? (reviewing ? "2 / 2 · Sifarişə baxış" : "1 / 2 · Əlaqə və təhvil") : "Necə İşləyir?"}
                </h2>
                <p className="text-xs text-emerald-100">
                  {isCheckout
                    ? (reviewing ? "Təhvil məlumatını və yekun məbləği yoxlayın" : "Təhvil üsulunu seçin və əlaqə məlumatınızı yazın")
                    : "4 sadə addımda kənddən süfrənizə"}
                </p>
              </div>
            </div>

            {!isCheckout && (
              <div className="flex gap-1.5 mt-4">
                {STEPS.map((_, i) => (
                  <div
                    key={i}
                    className={`flex-1 h-1.5 rounded-full transition-all ${
                      i <= step ? "bg-white" : "bg-white/30"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Modal Body */}
          <div ref={bodyRef} className="checkout-dialog-body space-y-4">
            {isCheckout && <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900"><Truck size={18} aria-hidden="true" /> Gün ərzində pulsuz çatdırılma · konkret saat seçimi ödənişlidir.</div>}
            {!isCheckout && step < 3 ? (
              <div className="text-center py-6 space-y-4">
                <span className="text-5xl block">{STEPS[step]?.emoji}</span>
                <h3 className="text-xl font-black text-gray-900">
                  {STEPS[step]?.title}
                </h3>
                <p className="text-sm text-gray-600 max-w-xs mx-auto">
                  {STEPS[step]?.text}
                </p>
                <div className="inline-flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-full px-4 py-2 text-xs font-semibold text-amber-800">
                  <BadgeInfo className="w-4 h-4 text-amber-500" />{" "}
                  {STEPS[step]?.tip}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {isCheckout && (
                  <div aria-live="polite" className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-3.5 space-y-2 text-sm">
                    <div className="flex justify-between"><span>Məhsul cəmi</span><strong>{offer ? money(offer.subtotal) : `${cartTotal.toFixed(2)} ₼`}</strong></div>
                    {offer && offer.discount > 0 && (
                      <div className="rounded-xl bg-emerald-950 p-3 text-emerald-50">
                        <div className="flex justify-between gap-2 text-xs">
                          <span>
                            İlk {basketPrice?.introOffer?.limit ?? 3} sifarişə {basketPrice?.introOffer?.percent ?? 10}% endirim
                            {basketPrice?.introOffer && basketPrice.introOffer.remaining > 0
                              ? ` · ${basketPrice.introOffer.remaining} qalıb` : ''}
                          </span>
                          <strong>−{money(offer.discount)}</strong>
                        </div>
                        <div className="mt-2 flex justify-between gap-2 text-xs"><span>Endirimli məhsul cəmi</span><strong><del className="mr-2 font-normal text-emerald-200">{money(offer.subtotal)}</del>{money(offer.subtotal - offer.discount)}</strong></div>
                        <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-semibold text-emerald-200/90">
                          <Truck className="w-3 h-3" aria-hidden="true" />
                          Standart çatdırılma pulsuzdur
                        </div>
                      </div>
                    )}
                    {!price && basketPrice?.introOffer && basketPrice.introOffer.remaining > 0 && offer?.discount === 0 && (
                      <div className="flex items-center gap-1.5 rounded-xl bg-emerald-100/70 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                        <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        İlk {basketPrice.introOffer.limit} sifarişinizə {basketPrice.introOffer.percent}% endirim
                         mövcuddur
                      </div>
                    )}
                    {isCheckout && !price && deliveryMethod === 'delivery' && (
                      <>
                        <div className="flex justify-between text-xs">
                          <span className="flex items-center gap-1"><Truck className="w-3 h-3 text-emerald-600" /> Təxmini çatdırılma</span>
                          <strong>{estDelivery.free ? 'Pulsuz' : `~${estDelivery.fee.toFixed(2)} ₼`}</strong>
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-500">
                          <span>Təxmini yekun məbləğ</span>
                          <strong className="text-slate-700">{estimatedGrandTotal.toFixed(2)} ₼</strong>
                        </div>
                      </>
                    )}
                    {price && <>
                      <div className="flex justify-between"><span>Çatdırılma</span><strong>{deliveryMethod === 'pickup' ? 'Pulsuz (mağazadan)' : price.delivery ? money(price.delivery) : 'Pulsuz'}</strong></div>
                      {(price.bonus ?? 0) > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span className="flex items-center gap-1"><Gift className="w-3 h-3" /> Bonus</span>
                          <strong>−{money(price.bonus)}</strong>
                        </div>
                      )}
                      <div className="flex justify-between border-t pt-2"><span>Yekun məbləğ</span><strong>{money(price.total)}</strong></div>
                      <div className="flex justify-between text-[11px] text-slate-500"><span>Ödəniş</span><dd className="font-semibold text-slate-600">{deliveryMethod === 'pickup' ? 'Mağazada nağd' : paymentLabel(payload.paymentMethod)}</dd></div>
                    </>}
                  </div>
                )}

                {reviewing ? (
                  <div className="space-y-3">
                    <ul className="divide-y divide-ui-line rounded-2xl border border-ui-line" aria-label="Sifarişin tərkibi">
                      {cartItems.map(item => (
                        <li key={item.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-ui-ink">{item.name}</span>
                            <span className="text-[11px] text-ui-muted">
                              {[item.variant, `${item.qty} ədəd`].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                          <strong className="shrink-0 tabular-nums">{(item.price * item.qty).toFixed(2)} ₼</strong>
                        </li>
                      ))}
                    </ul>
                    <dl className="space-y-3 rounded-2xl border border-ui-line p-4 text-sm">
                    <div><dt className="font-bold">Əlaqə</dt><dd>{payload.firstName} {payload.lastName} · {payload.phone}</dd></div>
                    <div><dt className="font-bold">{deliveryMethod === 'delivery' ? 'Çatdırılma ünvanı' : 'Mağazadan təhvil'}</dt>
                      <dd>{payload.deliveryAddress ? `${formatDeliveryAddress(payload.deliveryAddress)}${payload.deliveryTimeSlot ? ` · ${payload.deliveryTimeSlot}` : ''}` : `${pickupDate} · ${payload.pickupTimeSlot?.replace('-', '–')} (Bakı vaxtı)`}</dd></div>
                    <div><dt className="font-bold">Ödəniş</dt><dd>{deliveryMethod === 'pickup' ? 'Mağazada nağd — özünüz götürəndə ödəyəcəksiniz' : paymentLabel(payload.paymentMethod)}</dd></div>
                    {payload.note && <div><dt className="font-bold">Qeyd</dt><dd>{payload.note}</dd></div>}
                    </dl>
                  </div>
                ) : <>
                {/* Çatdırılma Növü */}
                <div className="grid grid-cols-2 min-w-0 gap-2 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setDeliveryMethod("delivery")}
                    className={`p-3 rounded-2xl border-2 text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                      deliveryMethod === "delivery"
                        ? "border-emerald-500 bg-emerald-50/70 text-emerald-800 shadow-sm"
                        : "border-gray-200 bg-white text-gray-500 hover:border-gray-300"
                    }`}
                  >
                    <Truck className="w-5 h-5 text-emerald-600" />
                    <span>Ünvana Çatdırılma</span>
                    <span className={`text-[11px] font-semibold ${estDelivery.free ? 'text-emerald-600' : 'text-emerald-700'}`}>
                      {deliveryMethod === "delivery" && price
                        ? (price.delivery ? money(price.delivery) : "Pulsuz")
                        : estDelivery.free
                        ? "Pulsuz"
                        : `~${estDelivery.fee.toFixed(2)} ₼`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryMethod("pickup")}
                    className={`p-3 rounded-2xl border-2 text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                      deliveryMethod === "pickup"
                        ? "border-emerald-500 bg-emerald-50/70 text-emerald-800 shadow-sm"
                        : "border-gray-200 bg-white text-gray-500 hover:border-gray-300"
                    }`}
                  >
                    <Store className="w-5 h-5 text-emerald-600" />
                    <span>Özü Götürmə</span>
                    <span className="text-[11px] font-semibold text-emerald-600">
                      Pulsuz
                    </span>
                  </button>
                </div>

                {/* Çatdırılma vaxt pəncərəsi — yalnız ünvana çatdırılmada */}
                {deliveryMethod === 'delivery' && (
                  <div>
                    <p className="text-xs font-bold text-gray-700 flex items-center gap-1 mb-2">
                      <Clock className="w-3.5 h-3.5 text-gray-500" /> Çatdırılma vaxtı
                    </p>
                    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Çatdırılma vaxtı">
                      {DELIVERY_WINDOWS.map(w => (
                        <button
                          key={w.key}
                          type="button"
                          role="radio"
                          aria-checked={deliveryWindow === w.key}
                          onClick={() => setDeliveryWindow(w.key)}
                          className={`min-h-20 rounded-xl border-2 px-3 py-3 text-left transition-colors ${
                            deliveryWindow === w.key
                              ? 'border-emerald-500 bg-emerald-50/80 text-emerald-800 shadow-sm'
                              : 'border-slate-200 bg-white text-slate-500 hover:border-emerald-300'
                          }`}
                        >
                          <span className="block text-xs font-black">{w.label}</span>
                          <span className="mt-1 block text-xs font-medium leading-tight">{w.desc}</span>
                          {deliveryWindow === w.key && <span className="mt-1 block text-xs font-bold">✓ Seçilib</span>}
                        </button>
                      ))}
                    </div>
                    <div role="status" className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
                      <strong className="block">{calendarDay(new Date(nowTick + deliveryDayOffset * 86_400_000))} · {deliveryWindow === 'timed' ? chosenTimedSlot?.replace('-', ' – ') : 'Gün ərzində'}</strong>
                      <span className="mt-1 block">{deliveryWindow === 'timed' ? `Çatdırılma haqqı ${price ? money(price.delivery) : `${estDelivery.fee.toFixed(2)} ₼ (təxmini)`}` : 'Çatdırılma haqqı 0 ₼'}</span>
                    </div>
                    {deliveryWindow === 'timed' && <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <label className="grid gap-1 text-sm font-semibold">Gün<select className="min-h-11 rounded-xl border px-3" value={effectiveTimedDay} onChange={event => setTimedDay(Number(event.target.value))}><option value={0} disabled={!todaySlots.length}>Bu gün</option><option value={1}>Sabah</option></select></label>
                      <label className="grid gap-1 text-sm font-semibold">Saat pəncərəsi<select className="min-h-11 rounded-xl border border-emerald-200 px-3" value={chosenTimedSlot} onChange={event => setTimedSlot(event.target.value)}>
                        {eligibleTimedSlots.map(slot => <option key={slot}>{slot}</option>)}
                      </select></label>
                    </div>}
                  </div>
                )}

                {isCheckout && deliveryMethod === 'delivery' && !price && (
                  <p className="flex items-start gap-1.5 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-medium text-slate-600">
                    <Truck className="w-3.5 h-3.5 mt-px shrink-0 text-emerald-600" />
                    {estDelivery.free
                      ? `Sifarişiniz ${subtotalAzn.toFixed(2)} ₼-dir — çatdırılma tamamilə pulsuzdur.`
                      : `Təxmini çatdırılma ${estDelivery.fee.toFixed(2)} ₼-dir. Dəqiq məbləğ ünvan növünə görə hesablanır — ${estDelivery.remaining.toFixed(2)} ₼-ə çatanda pulsuz olur.`}
                  </p>
                )}

                {/* Bonus istifadə kartı — balans > 0 olduqda görünür */}
                {isCheckout && bonusBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => setUseBonus(current => !current)}
                    aria-pressed={useBonus}
                    className={`w-full flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition-all ${
                      useBonus
                        ? 'border-emerald-500 bg-gradient-to-r from-emerald-50 to-teal-50 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-emerald-300'
                    }`}
                  >
                    <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${useBonus ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'}`}>
                      <Gift className="w-5 h-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-black text-slate-900">Bonuslarımı istifadə et</span>
                      <span className="block text-[11px] font-semibold text-slate-500">
                        Balans {formatBonus(Math.round(bonusBalance * 100))} · hər 10 ₼-ə 0,50 ₼ bonus qazanırsınız
                      </span>
                    </span>
                    <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${useBonus ? 'bg-emerald-600' : 'bg-slate-300'}`}>
                      <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${useBonus ? 'left-[22px]' : 'left-0.5'}`} />
                    </span>
                  </button>
                )}

                {/* Müştəri Məlumatları */}
                <div className="space-y-3">
                  <div className="grid grid-cols-2 min-w-0 gap-2 sm:gap-3">
                    <div>
                      <label className="text-xs font-bold text-gray-700 flex items-center gap-1 mb-1">
                        <User className="w-3.5 h-3.5 text-gray-500" /> Ad *
                      </label>
                      <input
                        type="text"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="Adınız"
                        className={`w-full px-3.5 py-2.5 border rounded-xl text-sm focus:outline-none transition-colors ${
                          errors.firstName
                            ? "border-red-400 bg-red-50/50"
                            : "border-gray-200 bg-gray-50 focus:bg-white focus:border-emerald-500"
                        }`}
                      />
                      {errors.firstName && (
                        <p className="text-[10px] text-red-500 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> {errors.firstName}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="text-xs font-bold text-gray-700 flex items-center gap-1 mb-1">
                        <User className="w-3.5 h-3.5 text-gray-500" /> Soyad *
                      </label>
                      <input
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Soyadınız"
                        className={`w-full px-3.5 py-2.5 border rounded-xl text-sm focus:outline-none transition-colors ${
                          errors.lastName
                            ? "border-red-400 bg-red-50/50"
                            : "border-gray-200 bg-gray-50 focus:bg-white focus:border-emerald-500"
                        }`}
                      />
                      {errors.lastName && (
                        <p className="text-[10px] text-red-500 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> {errors.lastName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-gray-700 flex items-center gap-1 mb-1">
                      <Phone className="w-3.5 h-3.5 text-gray-500" /> Əlaqə
                      Nömrəsi *
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+994 (__) ___ __ __"
                      className={`w-full px-3.5 py-2.5 border rounded-xl text-sm focus:outline-none transition-colors ${
                        errors.phone
                          ? "border-red-400 bg-red-50/50"
                          : "border-gray-200 bg-gray-50 focus:bg-white focus:border-emerald-500"
                      }`}
                    />
                    {errors.phone && (
                      <p className="text-[10px] text-red-500 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" /> {errors.phone}
                      </p>
                    )}
                  </div>

                  {deliveryMethod === "delivery" ? (
                    <fieldset className="space-y-2">
                      <legend className="text-xs font-bold text-gray-700 mb-2"><Home className="inline w-4 h-4" /> Çatdırılma ünvanı</legend>
                      {savedAddresses.length > 0 && (
                        <div className="mb-2 space-y-1.5" role="group" aria-label="Saxlanmış ünvanlar">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">Saxlanmış ünvanlarım</p>
                          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 snap-x">
                            {savedAddresses.map(saved => {
                              const Icon = saved.type === 'WORK' ? Briefcase : saved.type === 'OTHER' ? MapPin : Home;
                              const active = selectedAddressId === saved.id;
                              return (
                                <button key={saved.id} type="button" aria-pressed={active}
                                  onClick={() => applySavedAddress(saved)}
                                  className={`snap-start min-w-[220px] max-w-[260px] flex-1 text-left rounded-2xl border-2 p-3 transition-all ${
                                    active
                                      ? 'border-emerald-600 bg-emerald-50/80 shadow-sm'
                                      : 'border-slate-200 bg-white hover:border-emerald-300'
                                  }`}>
                                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                                    <Icon className={`w-3.5 h-3.5 ${active ? 'text-emerald-700' : 'text-slate-400'}`} />
                                    <span className="truncate">{saved.label || (saved.type === 'HOME' ? 'Ev' : saved.type === 'WORK' ? 'İş' : 'Digər')}</span>
                                    {saved.isDefault && <span className="rounded-full bg-emerald-700 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">Əsas</span>}
                                  </span>
                                  <span className="mt-1 block truncate text-[11px] font-medium text-slate-500">
                                    {savedCheckoutLocation(saved)}
                                  </span>
                                  {(saved.building || saved.apartment) && (
                                    <span className="block truncate text-[10px] text-slate-400">
                                      {[saved.building && `bina ${saved.building}`, saved.apartment && `mənzil ${saved.apartment}`].filter(Boolean).join(' · ')}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {selectedAddressId ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                          <p className="text-sm font-semibold break-words">{formatDeliveryAddress(deliveryAddress)}</p>
                          <button type="button" className="mt-2 min-h-11 text-sm font-bold text-emerald-800 underline" onClick={() => setSelectedAddressId(null)}>Ünvanı dəyiş</button>
                        </div>
                      ) : <>
                      <div className="grid grid-cols-2 min-w-0 gap-2 sm:grid-cols-4">
                        {[['other', 'Digər bina'], ['mida', 'MİDA'], ['kristal', 'Kristal'], ['house', 'Fərdi ev']].map(([value, label]) => (
                          <button key={value} type="button" aria-pressed={destination === value}
                            onClick={() => { setDestination(value as typeof destination); setSelectedAddressId(null); }}
                            className={`rounded-xl border px-2 py-2.5 text-xs font-bold ${destination === value ? 'border-emerald-700 bg-emerald-50 text-emerald-950' : 'border-slate-200 text-slate-700'}`}>
                            {label}
                          </button>
                        ))}
                      </div>
                      {knownComplex ? (
                        <p className="flex items-center gap-1.5 text-xs text-emerald-800"><Home size={14} /> Bakı, Yasamal · {complexLabels[destination]}</p>
                      ) : (
                        <label className="block text-xs font-semibold">
                          Küçə və ərazi *
                          <input required className="mt-1 w-full rounded-ui-sm border border-ui-line bg-ui-tint p-2.5" value={address.location}
                            maxLength={500} placeholder="Məs. Bakı, Yasamal, M. Xiyabani küçəsi"
                            onChange={editAddressField('location')} />
                        </label>
                      )}
                      <div className={`grid gap-2 ${destination === 'house' ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3'}`}>
                        {numberFields.map(([key, label, required]) => (
                          <label key={key} className="block text-xs font-semibold">
                            {label}{required ? ' *' : ''}
                            <input required={required} className="mt-1 w-full rounded-ui-sm border border-ui-line bg-ui-tint p-2.5" value={address[key]}
                              maxLength={30} onChange={editAddressField(key)} />
                          </label>
                        ))}
                      </div>
                        <p className="text-xs text-emerald-800">Bu ünvan növbəti sifariş üçün hesabınızda saxlanacaq.</p>
                      </>}
                      {errors.address && <p role="alert" className="text-xs text-red-600">{errors.address}</p>}
                    </fieldset>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs font-bold text-gray-700 flex items-center gap-1 mb-1">
                          <Calendar className="w-3.5 h-3.5 text-gray-500" />{" "}
                          Təhvil Alma Tarixi *
                        </label>
                        <input
                          type="date"
                          min={pickupRange.start}
                          max={pickupRange.end}
                          value={pickupDate}
                          onChange={(e) => { setPickupDate(e.target.value); setPickupTimeSlot(''); }}
                          className={`w-full px-3.5 py-2.5 border rounded-xl text-sm focus:outline-none transition-colors ${
                            errors.pickupDate
                              ? "border-red-400 bg-red-50/50"
                              : "border-gray-200 bg-gray-50 focus:bg-white focus:border-emerald-500"
                          }`}
                        />
                        {errors.pickupDate && (
                          <p className="text-[10px] text-red-500 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />{" "}
                            {errors.pickupDate}
                          </p>
                        )}
                      </div>

                      {hours && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">İş saatları · {hours.startTime}–{hours.endTime} (Bakı vaxtı)</p>}
                      {/* 🔥 YENİ: Vaxt slotu seçimi */}
                      <div>
                        <label className="text-xs font-bold text-gray-700 flex items-center gap-1 mb-2">
                          <Clock className="w-3.5 h-3.5 text-gray-500" />{" "}
                          Təhvil Alma Vaxtı *
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {slotsLoading && <p className="text-xs">Vaxtlar yüklənir…</p>}
                          {slotsError ? <button type="button" onClick={() => void refetchSlots()} className="col-span-2 text-left text-xs underline">Vaxtları yenidən yüklə</button>
                            : !slotsLoading && availableSlots.length === 0 && <p className="col-span-2 text-xs">Bu tarixdə boş vaxt yoxdur. Başqa gün seçin.</p>}
                          {availableSlots.map((slot) => (
                            <button
                              key={slot.id}
                              type="button"
                              aria-pressed={pickupTimeSlot === slot.id}
                              onClick={() => {
                                setPickupTimeSlot(slot.id);
                                if (errors.pickupTimeSlot) {
                                  setErrors((prev) => {
                                    const next = { ...prev };
                                    delete next.pickupTimeSlot;
                                    return next;
                                  });
                                }
                              }}
                              className={`px-3 py-2.5 rounded-xl border-2 text-xs font-bold transition-all ${
                                pickupTimeSlot === slot.id
                                  ? "border-emerald-500 bg-emerald-50 text-emerald-800 shadow-sm"
                                  : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                              } ${
                                errors.pickupTimeSlot
                                  ? "ring-2 ring-red-200"
                                  : ""
                              }`}
                            >
                              {slot.startTime.slice(0, 5)}–{slot.endTime.slice(0, 5)}
                            </button>
                          ))}
                        </div>
                        {errors.pickupTimeSlot && (
                          <p className="text-[10px] text-red-500 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />{" "}
                            {errors.pickupTimeSlot}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Ödəniş üsulu — sifarişin necə bağlanacağını müştəri seçir */}
                  <div>
                    <label className="text-xs font-bold text-gray-700 flex items-center gap-1 mb-2">
                      <Banknote className="w-3.5 h-3.5 text-gray-500" /> Ödəniş üsulu
                    </label>
                    {deliveryMethod === 'pickup' && (
                      <p className="mb-2 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                        Mağazadan götürmədə ödəniş <strong>nağd</strong> şəkildə, mağazada alınır.
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      {PAYMENT_METHODS.map((pm) => {
                        const Icon = pm.icon;
                        const selected = paymentMethod === pm.id;
                        return (
                          <button
                            key={pm.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setPaymentMethod(pm.id)}
                            className={`p-3 rounded-2xl border-2 text-left transition-all ${
                              selected
                                ? 'border-emerald-500 bg-emerald-50/70 shadow-sm'
                                : 'border-gray-200 bg-white hover:border-gray-300'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 text-xs font-bold text-gray-800">
                              <Icon className={`w-4 h-4 ${selected ? 'text-emerald-600' : 'text-gray-400'}`} />
                              {pm.label}
                            </span>
                            <span className="block mt-1 text-[10px] font-medium text-gray-500 leading-snug">{pm.hint}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-gray-700 flex items-center gap-1 mb-1">
                      <PenLine className="w-3.5 h-3.5 text-gray-500" /> Əlavə Qeyd
                      (İstəyə bağlı)
                    </label>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Kuryer üçün qeyd və ya xüsusi istək..."
                      rows={2}
                      className="w-full px-3.5 py-2.5 bg-gray-50 border border-ui-line rounded-xl text-sm focus:bg-white focus:border-emerald-500 outline-none resize-none transition-colors"
                    />
                  </div>
                </div>
                </>}


              </div>
            )}
          </div>

          {/* Footer */}
          <div className="checkout-dialog-footer">
            {submitError && <p role="alert" className="text-sm text-red-600">{submitError}</p>}
            {isCheckout && !reviewing && (
              <div className="flex items-center justify-between rounded-xl bg-emerald-50/80 border border-emerald-100 px-3.5 py-2">
                <span className="text-xs font-semibold text-emerald-900">
                  {deliveryMethod === 'pickup' ? 'Yekun (mağazadan götürmə)' : 'Təxmini yekun'}
                </span>
                <strong className="text-sm font-black text-emerald-800 tabular-nums">
                  {estimatedGrandTotal.toFixed(2)} ₼
                </strong>
              </div>
            )}
            <div className="checkout-dialog-actions">
              {reviewing && <button type="button" disabled={submitting} onClick={() => { setQuote(undefined); setSubmitError(''); }}
                className="rounded-xl border px-3 py-2 text-sm font-semibold">Məlumatı düzəlt</button>}
              {!isCheckout && step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  className="px-4 py-3 rounded-xl border border-gray-300 font-bold text-gray-600 hover:bg-gray-100 text-sm"
                >
                  Geri
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                disabled={submitting}
                className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl font-black text-white bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] transition-all disabled:opacity-60 shadow-lg shadow-emerald-600/20 text-sm"
              >
                {submitting ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : isCheckout || step === 3 ? (
                  <>
                    <Send className="w-4 h-4" /> {isCheckout ? (price ? "Sifarişi göndər" : "Yekun məbləğə bax") : "Bağla"}
                  </>
                ) : (
                  <>
                    İrəli <ChevronRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>

            {!isCheckout && (
              <div className="flex items-center justify-between text-xs text-gray-500 pt-1">
                <button onClick={onClose} className="hover:underline">
                  Keç
                </button>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setChecked(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span>Bir daha göstərmə</span>
                </label>
              </div>
            )}
          </div>
        </div>
    </dialog>
  );
}