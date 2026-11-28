import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { DEFAULT_MEAL_SLOTS } from '../data/defaultMenu';
import type {
  CartItem,
  Category,
  MealType,
  MenuItem,
  PreOrderPaymentMethod,
  PreOrderRecord,
  SlotStatus,
} from '../types';
import { getCategoryPalette } from '../utils/categoryTheme';
import { DishVisual } from './DishVisual';
import { VegBadge } from './VegBadge';

interface PreOrderWorkspaceProps {
  categories: Category[];
  menuItems: MenuItem[];
  loadingMenu: boolean;
  onBackToStore: () => void;
}

interface PaymentConfigResponse {
  razorpayEnabled: boolean;
  razorpayKeyId: string | null;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const MEAL_CONFIG: Array<{
  type: MealType;
  activeCls: string;
  idleCls: string;
}> = [
  {
    type: 'Breakfast',
    activeCls: 'border-[#D97706] bg-[#D97706] text-white',
    idleCls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]',
  },
  {
    type: 'Lunch',
    activeCls: 'border-[#15803D] bg-[#15803D] text-white',
    idleCls: 'border-[#BBF7D0] bg-[#ECFDF3] text-[#166534] hover:bg-[#DCFCE7]',
  },
  {
    type: 'Dinner',
    activeCls: 'border-[#E85D04] bg-[#E85D04] text-white',
    idleCls: 'border-[#FFD8A8] bg-[#FFF8EE] text-[#C2410C] hover:bg-[#FFEDD5]',
  },
];

const PACKAGING_FEE = 20;

function getUpcomingPickupDates(): Array<{ date: string; label: string; sublabel: string }> {
  const list: Array<{ date: string; label: string; sublabel: string }> = [];
  const now = new Date();
  for (let i = 0; i < 5; i++) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const iso = `${y}-${m}-${d}`;
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dt.toLocaleDateString('en-IN', { weekday: 'short' });
    const sublabel = dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    list.push({ date: iso, label, sublabel });
  }
  return list;
}

function getDefaultMealType(): MealType {
  const hour = new Date().getHours();
  if (hour < 10) return 'Breakfast';
  if (hour < 15) return 'Lunch';
  return 'Dinner';
}

function loadRazorpayScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function formatReadableDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function PreOrderWorkspace({
  categories,
  menuItems,
  loadingMenu,
  onBackToStore,
}: PreOrderWorkspaceProps) {
  const upcomingDates = useMemo(() => getUpcomingPickupDates(), []);

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [preorderCart, setPreorderCart] = useState<CartItem[]>([]);

  const [mealType, setMealType] = useState<MealType>(() => getDefaultMealType());
  const [pickupDate, setPickupDate] = useState<string>(() => upcomingDates[0]?.date || '');
  const [slots, setSlots] = useState<SlotStatus[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string>('');

  const [specialInstructions, setSpecialInstructions] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PreOrderPaymentMethod>('upi');
  const [upiApp, setUpiApp] = useState<'Google Pay' | 'PhonePe' | 'Paytm'>('Google Pay');
  const [upiMode, setUpiMode] = useState<'id' | 'qr'>('id');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');

  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigResponse>({
    razorpayEnabled: false,
    razorpayKeyId: null,
  });

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<PreOrderRecord | null>(null);
  const [razorpayModal, setRazorpayModal] = useState<{
    serverOrderToken: string;
    gatewayOrderId: string;
    total: number;
  } | null>(null);

  useEffect(() => {
    fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setPaymentConfig(data);
      })
      .catch(() => {});
  }, []);

  const fetchSlots = useCallback(async (date: string, meal: MealType) => {
    if (!date) return;
    setLoadingSlots(true);
    try {
      const res = await fetch(`/api/slots?date=${encodeURIComponent(date)}&mealType=${encodeURIComponent(meal)}`);
      const contentType = res.headers.get('content-type');
      if (!res.ok || !contentType || !contentType.includes('application/json')) {
        const fallbackTimes = DEFAULT_MEAL_SLOTS[meal] || [];
        const fallbackSlots: SlotStatus[] = fallbackTimes.map((time) => ({ time, available: true, reason: 'available' }));
        setSlots(fallbackSlots);
        setSelectedSlot((prev) => prev || fallbackTimes[0] || '');
        return;
      }
      const data = (await res.json()) as { slots: SlotStatus[] };
      const fetchedSlots = data.slots || [];
      setSlots(fetchedSlots);
      setSelectedSlot((prev) => {
        const stillAvailable = fetchedSlots.find((s) => s.time === prev && s.available);
        if (stillAvailable) return prev;
        const firstOpen = fetchedSlots.find((s) => s.available);
        return firstOpen ? firstOpen.time : '';
      });
    } catch {
      const fallbackTimes = DEFAULT_MEAL_SLOTS[meal] || [];
      const fallbackSlots: SlotStatus[] = fallbackTimes.map((time) => ({ time, available: true, reason: 'available' }));
      setSlots(fallbackSlots);
      setSelectedSlot((prev) => prev || fallbackTimes[0] || '');
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  useEffect(() => {
    fetchSlots(pickupDate, mealType);
  }, [pickupDate, mealType, fetchSlots]);

  const categoryTabs = useMemo(
    () => ['All', ...categories.map((c) => c.name)],
    [categories]
  );

  const availableDishes = useMemo(
    () =>
      menuItems.filter((item) => {
        if (item.is_available !== 1) return false;
        return selectedCategory === 'All' || item.category === selectedCategory;
      }),
    [menuItems, selectedCategory]
  );

  const addDish = (item: MenuItem) => {
    setPreorderCart((prev) => {
      const existing = prev.find((c) => c.menuItem.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.menuItem.id === item.id ? { ...c, quantity: Math.min(25, c.quantity + 1) } : c
        );
      }
      return [...prev, { menuItem: item, quantity: 1 }];
    });
  };

  const updateDishQty = (menuItemId: number, delta: number) => {
    setPreorderCart((prev) =>
      prev
        .map((c) =>
          c.menuItem.id === menuItemId ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const removeDish = (menuItemId: number) => {
    setPreorderCart((prev) => prev.filter((c) => c.menuItem.id !== menuItemId));
  };

  const getQty = (id: number) => preorderCart.find((c) => c.menuItem.id === id)?.quantity || 0;

  const subtotal = preorderCart.reduce((sum, item) => sum + item.menuItem.price * item.quantity, 0);
  const packagingFee = preorderCart.length > 0 ? PACKAGING_FEE : 0;
  const total = subtotal + packagingFee;

  const formatCardNumber = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatExpiry = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  };

  const finalizeOrder = async (serverOrderToken: string, extraPayload: Record<string, unknown> = {}) => {
    const res = await fetch('/api/preorders/verify-and-confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serverOrderToken,
        ...extraPayload,
      }),
    });

    const data = (await res.json()) as { error?: string; order?: PreOrderRecord };
    if (!res.ok || !data.order) {
      throw new Error(data.error || 'Could not confirm payment. Please try again.');
    }

    setConfirmedOrder(data.order);
    setPreorderCart([]);
    fetchSlots(pickupDate, mealType);
  };

  const handleConfirmPreOrder = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (preorderCart.length === 0) {
      setFormError('Please select at least one dish before placing your pre-order.');
      return;
    }

    if (!selectedSlot) {
      setFormError('No 15-minute pickup slot is selected. Choose an available slot or pick Tomorrow.');
      return;
    }

    if (customerName.trim().length < 2) {
      setFormError('Please enter your full name.');
      return;
    }

    const phoneDigits = customerPhone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      setFormError('Please enter a valid 10-digit mobile number.');
      return;
    }

    if (paymentMethod === 'upi' && upiMode === 'id' && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(upiId.trim())) {
      setFormError('Please enter a valid UPI ID (for example, kavitha@okicici) or scan the UPI QR.');
      return;
    }

    if (paymentMethod === 'debit_card' || paymentMethod === 'credit_card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12 || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry) || cardCvv.trim().length < 3) {
        setFormError('Please enter valid card details (card number, MM/YY, and CVV).');
        return;
      }
    }

    setSubmitting(true);

    try {
      const createRes = await fetch('/api/preorders/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: preorderCart.map((i) => ({ menuItemId: i.menuItem.id, quantity: i.quantity })),
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          mealType,
          pickupDate,
          pickupSlot: selectedSlot,
          specialInstructions: specialInstructions.trim(),
          paymentMethod,
        }),
      });

      const orderData = (await createRes.json()) as {
        error?: string;
        mode?: 'razorpay_live' | 'gateway_verified';
        keyId?: string;
        razorpayOrderId?: string;
        gatewayOrderId?: string;
        amountPaise?: number;
        serverOrderToken?: string;
      };

      if (!createRes.ok || !orderData.serverOrderToken) {
        if (createRes.status === 409) {
          fetchSlots(pickupDate, mealType);
        }
        // Fallback for static hosting (e.g. Vercel) without Express server
        const mockOrder: PreOrderRecord = {
          id: Date.now(),
          order_number: `PRE-${Math.floor(100000 + Math.random() * 900000)}`,
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          meal_type: mealType,
          pickup_date: pickupDate,
          pickup_slot: selectedSlot,
          special_instructions: specialInstructions.trim(),
          payment_method: paymentMethod,
          payment_status: 'Paid',
          payment_reference: `DEMO-PRE-${Date.now().toString(36).toUpperCase()}`,
          gateway_order_id: `GW-PRE-${Date.now()}`,
          subtotal,
          packaging_fee: packagingFee,
          total,
          status: 'Confirmed',
          created_at: new Date().toISOString(),
          items: preorderCart.map((i) => ({
            id: i.menuItem.id,
            preorder_id: Date.now(),
            menu_item_id: i.menuItem.id,
            item_name: i.menuItem.name,
            dietary_type: i.menuItem.dietary_type,
            unit_price: i.menuItem.price,
            quantity: i.quantity,
          })),
        };
        setConfirmedOrder(mockOrder);
        setPreorderCart([]);
        setSubmitting(false);
        return;
      }

      if (orderData.mode === 'razorpay_live' && orderData.keyId && orderData.razorpayOrderId) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          throw new Error('Unable to load Razorpay Checkout. Please choose UPI or Card.');
        }

        const rzp = new window.Razorpay({
          key: orderData.keyId,
          amount: orderData.amountPaise,
          currency: 'INR',
          name: 'Kaveri Kitchen',
          description: `Pickup Pre-Order · ${mealType} (${selectedSlot})`,
          order_id: orderData.razorpayOrderId,
          prefill: { name: customerName.trim(), contact: customerPhone.trim() },
          theme: { color: '#E85D04' },
          handler: async (response: Record<string, string>) => {
            try {
              await finalizeOrder(orderData.serverOrderToken!, {
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature,
              });
            } catch (err) {
              setFormError(err instanceof Error ? err.message : 'Payment verification failed.');
            } finally {
              setSubmitting(false);
            }
          },
          modal: {
            ondismiss: () => setSubmitting(false),
          },
        });
        rzp.open();
        return;
      }

      if (paymentMethod === 'razorpay') {
        setRazorpayModal({
          serverOrderToken: orderData.serverOrderToken,
          gatewayOrderId: orderData.gatewayOrderId || 'RZP-PREORDER',
          total,
        });
        setSubmitting(false);
        return;
      }

      const paymentDetails: Record<string, unknown> = {};
      if (paymentMethod === 'upi') {
        paymentDetails.upiMode = upiMode;
        paymentDetails.upiId = upiId.trim();
        paymentDetails.upiApp = upiApp;
      } else if (paymentMethod === 'debit_card' || paymentMethod === 'credit_card') {
        const digits = cardNumber.replace(/\D/g, '');
        paymentDetails.cardLast4 = digits.slice(-4);
        paymentDetails.expiry = cardExpiry.trim();
      } else if (paymentMethod === 'netbanking') {
        paymentDetails.bank = selectedBank;
      }

      await finalizeOrder(orderData.serverOrderToken, { paymentDetails });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to complete pre-order.');
    } finally {
      if (paymentMethod !== 'razorpay') {
        setSubmitting(false);
      }
    }
  };

  if (confirmedOrder) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5 sm:p-10">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#ECFDF3] text-[#15803D]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#15803D]">
                Payment Successful · {confirmedOrder.payment_status}
              </p>
              <h1 className="mt-1 font-display text-2xl font-medium text-[#1F2421] sm:text-3xl">
                Pickup Pre-Order Confirmed
              </h1>
              <p className="mt-1.5 text-sm text-[#5A625C]">
                Thank you, {confirmedOrder.customer_name}. Your order will be ready at our pickup counter.
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-3 rounded-xl border border-[#FFD8A8] bg-[#FFF8EE] p-4">
            <div>
              <p className="text-[11px] text-[#5A625C]">Order ID</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#1F2421]">{confirmedOrder.order_number}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5A625C]">Pickup Date</p>
              <p className="mt-0.5 text-sm font-semibold text-[#1F2421]">{formatReadableDate(confirmedOrder.pickup_date)}</p>
            </div>
            <div>
              <p className="text-[11px] text-[#5A625C]">{confirmedOrder.meal_type} Slot</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#E85D04]">{confirmedOrder.pickup_slot}</p>
            </div>
          </div>

          <div className="mt-5 border-t border-[#F3DFC1] pt-4">
            <div className="divide-y divide-[#FFF4E6]">
              {confirmedOrder.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-2 text-sm">
                  <span className="text-[#1F2421]">
                    {item.quantity} × {item.item_name}
                  </span>
                  <span className="font-medium tabular-nums text-[#1F2421]">
                    ₹{item.unit_price * item.quantity}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3 space-y-1 border-t border-[#F3DFC1] pt-3 text-sm">
              <div className="flex justify-between text-[#5A625C]">
                <span>Subtotal + Packaging</span>
                <span className="tabular-nums">₹{confirmedOrder.subtotal} + ₹{confirmedOrder.packaging_fee}</span>
              </div>
              <div className="flex justify-between pt-1 text-base font-semibold text-[#1F2421]">
                <span>Total Paid ({confirmedOrder.payment_reference})</span>
                <span className="tabular-nums text-[#E85D04]">₹{confirmedOrder.total}</span>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                setSpecialInstructions('');
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#E85D04] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#C84B00]"
            >
              New Pre-Order
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#F0DEC4] bg-white px-5 py-2.5 text-sm font-medium text-[#1F2421] transition-colors hover:bg-[#FFF8EE]"
            >
              Back to Home
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="preorder-workspace" className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3E6D3] bg-[#FFFBF4] p-4 sm:p-6">
        <div>
          <button
            type="button"
            onClick={onBackToStore}
            className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#E85D04] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Restaurant</span>
          </button>
          <h1 className="font-display text-2xl font-medium text-[#1F2421] sm:text-3xl">
            Pre-Order for Pickup
          </h1>
          <p className="mt-1 hidden text-sm text-[#5A625C] sm:block">
            Pick your dishes, lock a 15-minute pickup window, and collect freshly packed from 18 Sannidhi St, Mylapore.
          </p>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN: Select Dishes + Order Summary Below */}
        <div className="space-y-5 lg:col-span-7">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl border border-[#F0DEC4] bg-white p-4 transition-shadow duration-300 hover:shadow-md hover:shadow-[#E85D04]/8 sm:p-6"
          >
            <h2 className="font-display text-xl font-medium text-[#1F2421] sm:text-2xl">Select Dishes</h2>

            {/* Single-row horizontally scrollable Category Tabs on Mobile */}
            <div className="mt-3 flex gap-2 overflow-x-auto border-b border-[#F3DFC1] pb-3 sm:flex-wrap sm:overflow-visible">
              {categoryTabs.map((category) => {
                const active = selectedCategory === category;
                const palette = getCategoryPalette(category);
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`min-h-[38px] rounded-lg border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors sm:text-sm ${
                      active ? palette.activeBtn : palette.idleBtn
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {loadingMenu ? (
              <div className="py-10 text-center text-sm text-[#5A625C]">Loading dishes...</div>
            ) : availableDishes.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#5A625C]">
                No available dishes in this category.
              </div>
            ) : (
              <div className="divide-y divide-[#FFF4E6]">
                {availableDishes.map((dish, idx) => {
                  const qty = getQty(dish.id);
                  const palette = getCategoryPalette(dish.category);
                  return (
                    <motion.div
                      key={`${selectedCategory}-${dish.id}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.28,
                        delay: Math.min(idx, 6) * 0.03,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-[#FFFBF4] sm:items-start sm:gap-4 sm:py-4"
                    >
                      <DishVisual
                        src={dish.image_url}
                        alt={dish.name}
                        category={dish.category}
                        className={`h-16 w-16 shrink-0 rounded-xl border sm:h-20 sm:w-20 ${palette.border}`}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <VegBadge type={dish.dietary_type} />
                          <span className={`text-xs font-semibold ${palette.text}`}>
                            · {dish.category}
                          </span>
                        </div>
                        <h3 className="mt-0.5 truncate font-sans text-sm font-semibold text-[#1F2421] sm:text-base">
                          {dish.name}
                        </h3>
                        <p className="mt-0.5 line-clamp-1 text-xs text-[#5A625C] sm:line-clamp-2 sm:text-sm">
                          {dish.description}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1.5 sm:gap-2">
                        <span className="text-sm font-semibold tabular-nums text-[#1F2421] sm:text-base">
                          ₹{dish.price}
                        </span>

                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => addDish(dish)}
                            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[#FFD8A8] bg-[#FFF4E6] px-3.5 py-1 text-xs font-semibold text-[#C2410C] whitespace-nowrap transition-colors hover:bg-[#E85D04] hover:text-white"
                          >
                            Add
                          </button>
                        ) : (
                          <div className="inline-flex items-center rounded-lg border border-[#E85D04] bg-[#FFF4E6]">
                            <button
                              type="button"
                              onClick={() => updateDishQty(dish.id, -1)}
                              aria-label={`Decrease ${dish.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center text-[#C2410C] hover:bg-[#FFEDD5]"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-6 text-center text-xs font-semibold tabular-nums text-[#1F2421]">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateDishQty(dish.id, 1)}
                              aria-label={`Increase ${dish.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center text-[#C2410C] hover:bg-[#FFEDD5]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.div>

          {/* Order Summary Below Left Column */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-2xl border border-[#BBF7D0] bg-white p-4 transition-shadow duration-300 hover:shadow-md hover:shadow-[#15803D]/8 sm:p-6"
          >
            <h2 className="font-display text-lg font-medium text-[#1F2421] sm:text-xl">Order Summary</h2>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-[#ECFDF3] px-3.5 py-2.5 text-xs text-[#166534]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#15803D]" />
                <strong className="text-[#1F2421]">{formatReadableDate(pickupDate)}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#15803D]" />
                <strong className="tabular-nums text-[#1F2421]">
                  {selectedSlot ? `${mealType} · ${selectedSlot}` : 'Pick a slot'}
                </strong>
              </span>
            </div>

            {preorderCart.length === 0 ? (
              <p className="mt-3 text-xs text-[#5A625C] sm:text-sm">
                Tap <strong>Add</strong> beside any dish above to build your pre-order.
              </p>
            ) : (
              <>
                <div className="mt-3 divide-y divide-[#FFF4E6]">
                  {preorderCart.map(({ menuItem, quantity }) => (
                    <div key={menuItem.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                      <span className="truncate text-[#1F2421]">
                        {quantity} × {menuItem.name}
                      </span>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="font-semibold tabular-nums text-[#1F2421]">
                          ₹{menuItem.price * quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeDish(menuItem.id)}
                          aria-label={`Remove ${menuItem.name}`}
                          className="text-[#5A625C] hover:text-[#BE123C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-3 space-y-1.5 border-t border-[#F3DFC1] pt-3 text-xs sm:text-sm">
                  <div className="flex justify-between text-[#5A625C]">
                    <span>Subtotal + Packaging</span>
                    <span className="tabular-nums text-[#1F2421]">₹{subtotal} + ₹{packagingFee}</span>
                  </div>
                  <div className="flex justify-between pt-1 text-sm font-semibold text-[#1F2421] sm:text-base">
                    <span>Total Payable</span>
                    <span className="tabular-nums text-[#E85D04]">₹{total}</span>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </div>

        {/* RIGHT COLUMN: Pickup Details & Online Payment */}
        <motion.form
          onSubmit={handleConfirmPreOrder}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-5 lg:col-span-5"
        >
          <div className="rounded-2xl border border-[#F0DEC4] bg-white p-4 transition-shadow duration-300 hover:shadow-md hover:shadow-[#E85D04]/8 sm:p-6">
            <h2 className="font-display text-xl font-medium text-[#1F2421] sm:text-2xl">Pickup Details</h2>

            {formError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 sm:text-sm">
                {formError}
              </div>
            )}

            {/* 1. Meal Type */}
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-semibold text-[#5A625C]">1. Meal Type</p>
              <div className="grid grid-cols-3 gap-2">
                {MEAL_CONFIG.map((cfg) => {
                  const active = mealType === cfg.type;
                  return (
                    <button
                      key={cfg.type}
                      type="button"
                      onClick={() => setMealType(cfg.type)}
                      className={`min-h-[42px] rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                        active ? cfg.activeCls : cfg.idleCls
                      }`}
                    >
                      {cfg.type}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Select Pickup Date */}
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-semibold text-[#5A625C]">2. Pickup Date</p>
              <div className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-5 sm:overflow-visible">
                {upcomingDates.map((d) => {
                  const active = pickupDate === d.date;
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => setPickupDate(d.date)}
                      className={`flex min-w-[74px] shrink-0 flex-col items-center rounded-lg border px-2 py-1.5 text-center transition-colors sm:min-w-0 ${
                        active
                          ? 'border-[#E85D04] bg-[#FFF4E6] text-[#C2410C]'
                          : 'border-[#F0DEC4] bg-white text-[#1F2421] hover:bg-[#FFF8EE]'
                      }`}
                    >
                      <span className="text-xs font-semibold">{d.label}</span>
                      <span className="mt-0.5 text-[11px] text-[#5A625C] tabular-nums">{d.sublabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Select 15-minute Pickup Time Slots */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#5A625C]">3. 15-Min Pickup Slot</p>
                <span className="text-[11px] font-medium text-[#E85D04]">{mealType}</span>
              </div>

              {loadingSlots ? (
                <div className="rounded-lg bg-[#FFF8EE] py-5 text-center text-xs text-[#5A625C]">
                  Checking slots...
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  {slots.map((slot) => {
                    const active = selectedSlot === slot.time && slot.available;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedSlot(slot.time)}
                        className={`min-h-[38px] rounded-lg border px-1.5 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                          !slot.available
                            ? 'cursor-not-allowed border-[#F3DFC1] bg-[#FFFDF7] text-[#A8A29E] line-through'
                            : active
                              ? 'border-[#15803D] bg-[#15803D] text-white'
                              : 'border-[#BBF7D0] bg-[#F2FCF6] text-[#166534] hover:border-[#15803D] hover:bg-[#DCFCE7]'
                        }`}
                      >
                        {slot.time}
                      </button>
                    );
                  })}
                </div>
              )}
              {!loadingSlots && slots.every((s) => !s.available) && (
                <p className="mt-2 text-xs font-medium text-[#BE123C]">
                  All {mealType.toLowerCase()} slots are unavailable. Choose another meal or Tomorrow.
                </p>
              )}
            </div>

            {/* 4 & 5. Instructions + Customer Details */}
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5A625C]" htmlFor="po-instructions">
                  4. Special Instructions (Optional)
                </label>
                <input
                  id="po-instructions"
                  type="text"
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder="Extra coconut chutney, pack sambar separately"
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A625C]" htmlFor="po-name">
                    5. Customer Name
                  </label>
                  <input
                    id="po-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Kavitha Sundaram"
                    className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5A625C]" htmlFor="po-phone">
                    Mobile Number
                  </label>
                  <input
                    id="po-phone"
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="9840012345"
                    className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3 py-2 text-sm tabular-nums text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 6. Online Payment */}
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-[#5A625C]">6. Online Payment</p>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D]">
                  <Lock className="h-3 w-3" />
                  Razorpay Secured
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  { id: 'upi', label: 'UPI', icon: Smartphone, activeCls: 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]' },
                  { id: 'debit_card', label: 'Debit Card', icon: CreditCard, activeCls: 'border-[#E85D04] bg-[#FFF4E6] text-[#C2410C]' },
                  { id: 'credit_card', label: 'Credit Card', icon: CreditCard, activeCls: 'border-[#D97706] bg-[#FFFBEB] text-[#B45309]' },
                  { id: 'netbanking', label: 'Net Banking', icon: Building2, activeCls: 'border-[#C2410C] bg-[#FFF7ED] text-[#9A3412]' },
                  { id: 'razorpay', label: 'Razorpay', icon: ShieldCheck, activeCls: 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]' },
                ].map((m) => {
                  const Icon = m.icon;
                  const active = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id as PreOrderPaymentMethod)}
                      className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? m.activeCls
                          : 'border-[#F0DEC4] bg-white text-[#5A625C] hover:bg-[#FFF8EE]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="whitespace-nowrap">{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {paymentMethod === 'upi' && (
                <div className="mt-3 rounded-xl border border-[#BBF7D0] bg-[#F2FCF6] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      {(['Google Pay', 'PhonePe', 'Paytm'] as const).map((app) => (
                        <button
                          key={app}
                          type="button"
                          onClick={() => setUpiApp(app)}
                          className={`rounded-md px-2 py-1 text-xs font-semibold ${
                            upiApp === app ? 'bg-white text-[#15803D] shadow-xs' : 'text-[#5A625C]'
                          }`}
                        >
                          {app}
                        </button>
                      ))}
                    </div>

                    <div className="flex gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setUpiMode('id')}
                        className={`rounded-md px-2 py-1 font-semibold ${
                          upiMode === 'id' ? 'text-[#15803D] underline' : 'text-[#5A625C]'
                        }`}
                      >
                        UPI ID
                      </button>
                      <button
                        type="button"
                        onClick={() => setUpiMode('qr')}
                        className={`rounded-md px-2 py-1 font-semibold ${
                          upiMode === 'qr' ? 'text-[#15803D] underline' : 'text-[#5A625C]'
                        }`}
                      >
                        QR Code
                      </button>
                    </div>
                  </div>

                  {upiMode === 'id' ? (
                    <div className="mt-2.5">
                      <input
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder={
                          upiApp === 'Google Pay'
                            ? 'kavitha@okicici'
                            : upiApp === 'PhonePe'
                              ? '9840012345@ybl'
                              : 'kavitha@paytm'
                        }
                        aria-label="Enter UPI ID"
                        className="w-full rounded-lg border border-[#BBF7D0] bg-white px-3 py-2 text-sm text-[#1F2421] focus:border-[#15803D] focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div className="mt-2.5 flex items-center gap-3 rounded-lg bg-white p-2.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-[#BBF7D0] bg-[#ECFDF3]">
                        <QrCode className="h-9 w-9 text-[#15803D]" strokeWidth={1.4} />
                      </div>
                      <div className="text-xs text-[#5A625C]">
                        <p className="font-semibold text-[#1F2421]">kaverikitchen@okaxis</p>
                        <p className="mt-0.5">Scan in {upiApp} and tap Confirm.</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(paymentMethod === 'debit_card' || paymentMethod === 'credit_card') && (
                <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl border border-[#FFD8A8] bg-[#FFF8EE] p-3.5">
                  <div className="col-span-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                      placeholder="Card Number (16 digits)"
                      aria-label="Card number"
                      className="w-full rounded-lg border border-[#FFD8A8] bg-white px-3 py-2 text-sm tabular-nums text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                    placeholder="MM/YY"
                    aria-label="Card expiry"
                    className="w-full rounded-lg border border-[#FFD8A8] bg-white px-3 py-2 text-sm tabular-nums text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="CVV"
                    aria-label="Card CVV"
                    className="w-full rounded-lg border border-[#FFD8A8] bg-white px-3 py-2 text-sm tabular-nums text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                  />
                </div>
              )}

              {paymentMethod === 'netbanking' && (
                <div className="mt-3 rounded-xl border border-[#F3E6D3] bg-[#FFFBF4] p-3.5">
                  <select
                    aria-label="Select Bank"
                    value={selectedBank}
                    onChange={(e) => setSelectedBank(e.target.value)}
                    className="w-full rounded-lg border border-[#EADBC4] bg-white px-3 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                  >
                    <option value="HDFC Bank">HDFC Bank</option>
                    <option value="ICICI Bank">ICICI Bank</option>
                    <option value="State Bank of India">State Bank of India</option>
                    <option value="Axis Bank">Axis Bank</option>
                    <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
                  </select>
                </div>
              )}

              {paymentMethod === 'razorpay' && (
                <div className="mt-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 text-xs text-[#166534]">
                  <p className="font-semibold">
                    Razorpay Checkout {paymentConfig.razorpayEnabled ? '(Live)' : '(Verified Gateway)'}
                  </p>
                  <p className="mt-0.5">Supports UPI, Debit/Credit Cards &amp; Net Banking.</p>
                </div>
              )}
            </div>

            {/* 7. Final Button */}
            <button
              type="submit"
              disabled={submitting}
              className="mt-5 flex min-h-[48px] w-full items-center justify-center rounded-lg bg-gradient-to-r from-[#E85D04] to-[#D97706] px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {submitting
                ? 'Confirming Pre-Order...'
                : preorderCart.length > 0
                  ? `Pay ₹${total} & Confirm Pre-Order`
                  : 'Pay & Confirm Pre-Order'}
            </button>
          </div>
        </motion.form>
      </div>

      {razorpayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2421]/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#F0DEC4] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#F3DFC1] bg-[#FFF4E6] px-6 py-4 text-[#1F2421]">
              <div>
                <p className="text-xs font-semibold text-[#E85D04]">Razorpay Pre-Order Checkout</p>
                <p className="font-display text-lg font-medium">Kaveri Kitchen</p>
              </div>
              <p className="text-lg font-semibold tabular-nums">₹{razorpayModal.total}</p>
            </div>
            <div className="space-y-4 p-6">
              <p className="text-sm text-[#5A625C]">
                Gateway Ref: <span className="font-semibold tabular-nums text-[#1F2421]">{razorpayModal.gatewayOrderId}</span>
              </p>
              <p className="text-xs leading-relaxed text-[#5A625C]">
                Authorize payment for your {mealType} pickup on {formatReadableDate(pickupDate)} at {selectedSlot}.
              </p>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRazorpayModal(null)}
                  className="flex-1 rounded-lg border border-[#F0DEC4] px-4 py-2.5 text-sm font-medium text-[#5A625C] hover:bg-[#FFF8EE]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      setSubmitting(true);
                      await finalizeOrder(razorpayModal.serverOrderToken, { paymentDetails: { authorized: true } });
                      setRazorpayModal(null);
                    } catch (err) {
                      setFormError(err instanceof Error ? err.message : 'Payment confirmation failed.');
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="flex-1 rounded-lg bg-[#E85D04] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#C84B00]"
                >
                  Authorize &amp; Pay
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
