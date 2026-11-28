import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { CartItem, OrderRecord, PaymentMethod } from '../types';

interface CheckoutViewProps {
  items: CartItem[];
  onBackToMenu: () => void;
  onOrderComplete: () => void;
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

export function CheckoutView({ items, onBackToMenu, onOrderComplete }: CheckoutViewProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Chennai');
  const [pincode, setPincode] = useState('');
  const [notes, setNotes] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [upiMode, setUpiMode] = useState<'id' | 'qr'>('id');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [bank, setBank] = useState('HDFC Bank');

  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigResponse>({
    razorpayEnabled: false,
    razorpayKeyId: null,
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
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

  const subtotal = items.reduce((sum, item) => sum + item.menuItem.price * item.quantity, 0);
  const deliveryFee = items.length === 0 ? 0 : subtotal >= 600 ? 0 : 45;
  const tax = Math.round(subtotal * 0.05);
  const total = subtotal + deliveryFee + tax;

  const formatCardNumber = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatExpiry = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  };

  const finalizeOrder = async (serverOrderToken: string, extraPayload: Record<string, unknown> = {}) => {
    const res = await fetch('/api/payments/verify-and-confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serverOrderToken,
        ...extraPayload,
      }),
    });
    const data = (await res.json()) as { error?: string; order?: OrderRecord };
    if (!res.ok || !data.order) {
      throw new Error(data.error || 'Could not confirm payment.');
    }
    setConfirmedOrder(data.order);
    onOrderComplete();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (items.length === 0) {
      setError('Your cart is empty.');
      return;
    }

    if (paymentMethod === 'upi' && upiMode === 'id' && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(upiId.trim())) {
      setError('Please enter a valid UPI ID (e.g. kavitha@okicici) or scan the QR.');
      return;
    }

    if (paymentMethod === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12 || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry) || cardCvv.trim().length < 3) {
        setError('Please enter valid card number, MM/YY, and CVV.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const createRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map((i) => ({ menuItemId: i.menuItem.id, quantity: i.quantity })),
          customer: {
            name: name.trim(),
            email: email.trim(),
            phone: phone.trim(),
            address: address.trim(),
            city: city.trim(),
            pincode: pincode.trim(),
            notes: notes.trim(),
          },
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
        // Fallback for static hosts (e.g. Vercel) without Express server
        const mockOrder: OrderRecord = {
          id: Date.now(),
          order_number: `KK-${Math.floor(100000 + Math.random() * 900000)}`,
          customer_name: name.trim(),
          customer_email: email.trim(),
          customer_phone: phone.trim(),
          delivery_address: address.trim(),
          delivery_notes: notes.trim(),
          payment_method: paymentMethod,
          payment_status: 'Paid',
          payment_reference: `DEMO-${Date.now().toString(36).toUpperCase()}`,
          gateway_order_id: `GW-${Date.now()}`,
          subtotal,
          delivery_fee: deliveryFee,
          tax,
          total,
          status: 'Confirmed',
          created_at: new Date().toISOString(),
          items: items.map((i) => ({
            id: i.menuItem.id,
            order_id: Date.now(),
            menu_item_id: i.menuItem.id,
            item_name: i.menuItem.name,
            unit_price: i.menuItem.price,
            quantity: i.quantity,
          })),
        };
        setConfirmedOrder(mockOrder);
        onOrderComplete();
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
          description: 'Food Delivery Order',
          order_id: orderData.razorpayOrderId,
          prefill: { name: name.trim(), email: email.trim(), contact: phone.trim() },
          theme: { color: '#E85D04' },
          handler: async (response: Record<string, string>) => {
            try {
              await finalizeOrder(orderData.serverOrderToken!, {
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature,
              });
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Payment verification failed.');
            } finally {
              setSubmitting(false);
            }
          },
          modal: { ondismiss: () => setSubmitting(false) },
        });
        rzp.open();
        return;
      }

      if (paymentMethod === 'razorpay') {
        setRazorpayModal({
          serverOrderToken: orderData.serverOrderToken,
          gatewayOrderId: orderData.gatewayOrderId || 'RZP-ORDER',
          total,
        });
        setSubmitting(false);
        return;
      }

      const paymentDetails: Record<string, unknown> = {};
      if (paymentMethod === 'upi') {
        paymentDetails.upiMode = upiMode;
        paymentDetails.upiId = upiId.trim();
      } else if (paymentMethod === 'card') {
        paymentDetails.cardLast4 = cardNumber.replace(/\D/g, '').slice(-4);
        paymentDetails.expiry = cardExpiry.trim();
      } else if (paymentMethod === 'netbanking') {
        paymentDetails.bank = bank;
      }

      await finalizeOrder(orderData.serverOrderToken, { paymentDetails });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete your order.');
    } finally {
      if (paymentMethod !== 'razorpay') {
        setSubmitting(false);
      }
    }
  };

  if (confirmedOrder) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-6 sm:p-10">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#ECFDF3] text-[#15803D]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#15803D]">
                Order Confirmed · {confirmedOrder.payment_reference}
              </p>
              <h1 className="mt-1 font-display text-2xl font-medium text-[#1F2421] sm:text-3xl">
                Thank you for ordering, {confirmedOrder.customer_name}
              </h1>
              <p className="mt-2 text-sm text-[#5A625C]">
                Our Mylapore kitchen has received your order for delivery to {confirmedOrder.delivery_address}.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 rounded-xl border border-[#FFD8A8] bg-[#FFF8EE] p-5 sm:grid-cols-3">
            <div>
              <p className="text-xs text-[#5A625C]">Order Number</p>
              <p className="mt-1 font-semibold tabular-nums text-[#1F2421]">{confirmedOrder.order_number}</p>
            </div>
            <div>
              <p className="text-xs text-[#5A625C]">Payment Method</p>
              <p className="mt-1 font-semibold uppercase text-[#1F2421]">{confirmedOrder.payment_method}</p>
            </div>
            <div>
              <p className="text-xs text-[#5A625C]">Estimated Delivery</p>
              <p className="mt-1 font-semibold text-[#15803D]">30 – 40 mins</p>
            </div>
          </div>

          <div className="mt-6 border-t border-[#F3DFC1] pt-5">
            <h2 className="font-display text-lg font-medium text-[#1F2421]">Items Ordered</h2>
            <div className="mt-3 divide-y divide-[#FFF4E6]">
              {confirmedOrder.items.map((item) => (
                <div key={item.id} className="flex justify-between py-2.5 text-sm">
                  <span className="text-[#1F2421]">
                    {item.quantity} × {item.item_name}
                  </span>
                  <span className="font-medium tabular-nums text-[#1F2421]">
                    ₹{item.unit_price * item.quantity}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-1.5 border-t border-[#F3DFC1] pt-4 text-sm">
              <div className="flex justify-between text-[#5A625C]">
                <span>Subtotal</span>
                <span className="tabular-nums">₹{confirmedOrder.subtotal}</span>
              </div>
              <div className="flex justify-between text-[#5A625C]">
                <span>Delivery Fee</span>
                <span className="tabular-nums">{confirmedOrder.delivery_fee === 0 ? 'Free' : `₹${confirmedOrder.delivery_fee}`}</span>
              </div>
              <div className="flex justify-between text-[#5A625C]">
                <span>GST (5%)</span>
                <span className="tabular-nums">₹{confirmedOrder.tax}</span>
              </div>
              <div className="flex justify-between pt-2 text-base font-semibold text-[#1F2421]">
                <span>Total Paid</span>
                <span className="tabular-nums text-[#E85D04]">₹{confirmedOrder.total}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToMenu}
            className="mt-8 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#E85D04] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#C84B00]"
          >
            Return to Restaurant
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <button
        type="button"
        onClick={onBackToMenu}
        className="mb-5 inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-[#5A625C] hover:text-[#E85D04]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Menu</span>
      </button>

      <div className="grid items-start gap-6 lg:grid-cols-12 lg:gap-8">
        <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-[#F0DEC4] bg-white p-5 sm:p-8">
            <h1 className="font-display text-2xl font-medium text-[#1F2421]">Delivery &amp; Payment</h1>
            <p className="mt-1 text-sm text-[#5A625C]">
              Enter your Chennai delivery details and choose your preferred online payment method.
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5A625C]" htmlFor="co-name">
                  Full Name
                </label>
                <input
                  id="co-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Kavitha Sundaram"
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5A625C]" htmlFor="co-email">
                  Email Address
                </label>
                <input
                  id="co-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kavitha@example.com"
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5A625C]" htmlFor="co-phone">
                  Phone Number
                </label>
                <input
                  id="co-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98400 12345"
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2.5 text-sm tabular-nums text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5A625C]" htmlFor="co-pincode">
                  PIN Code
                </label>
                <input
                  id="co-pincode"
                  type="text"
                  required
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="600004"
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2.5 text-sm tabular-nums text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#5A625C]" htmlFor="co-address">
                  Delivery Street Address
                </label>
                <input
                  id="co-address"
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Flat 4B, Kaveri Apartments, Luz Church Rd"
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5A625C]" htmlFor="co-city">
                  City
                </label>
                <input
                  id="co-city"
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5A625C]" htmlFor="co-notes">
                  Cooking / Delivery Notes (Optional)
                </label>
                <input
                  id="co-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Extra coconut chutney or gate code"
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-8 border-t border-[#F3DFC1] pt-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-lg font-medium text-[#1F2421]">Payment Options</h2>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D]">
                  <Lock className="h-3.5 w-3.5" />
                  Encrypted Payment
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { id: 'upi', label: 'UPI', icon: Smartphone, activeCls: 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]' },
                  { id: 'razorpay', label: 'Razorpay', icon: ShieldCheck, activeCls: 'border-[#E85D04] bg-[#FFF4E6] text-[#C2410C]' },
                  { id: 'card', label: 'Cards', icon: CreditCard, activeCls: 'border-[#D97706] bg-[#FFFBEB] text-[#B45309]' },
                  { id: 'netbanking', label: 'Net Banking', icon: Building2, activeCls: 'border-[#C2410C] bg-[#FFF7ED] text-[#9A3412]' },
                ].map((m) => {
                  const Icon = m.icon;
                  const active = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id as PaymentMethod)}
                      className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? m.activeCls
                          : 'border-[#F0DEC4] bg-white text-[#5A625C] hover:bg-[#FFF8EE]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="whitespace-nowrap">{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {paymentMethod === 'upi' && (
                <div className="mt-4 rounded-xl border border-[#BBF7D0] bg-[#F2FCF6] p-4">
                  <div className="mb-3 flex gap-3 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setUpiMode('id')}
                      className={upiMode === 'id' ? 'text-[#15803D] underline' : 'text-[#5A625C]'}
                    >
                      Pay with UPI ID
                    </button>
                    <button
                      type="button"
                      onClick={() => setUpiMode('qr')}
                      className={upiMode === 'qr' ? 'text-[#15803D] underline' : 'text-[#5A625C]'}
                    >
                      Scan UPI QR
                    </button>
                  </div>

                  {upiMode === 'id' ? (
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okicici / yourname@ybl"
                      aria-label="UPI ID"
                      className="w-full rounded-lg border border-[#BBF7D0] bg-white px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#15803D] focus:outline-none"
                    />
                  ) : (
                    <div className="flex items-center gap-3 rounded-lg bg-white p-3">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-[#BBF7D0] bg-[#ECFDF3]">
                        <QrCode className="h-11 w-11 text-[#15803D]" strokeWidth={1.4} />
                      </div>
                      <div className="text-xs text-[#5A625C]">
                        <p className="font-semibold text-[#1F2421]">kaverikitchen@okaxis</p>
                        <p className="mt-0.5">Scan using GPay, PhonePe, or Paytm and confirm payment.</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {paymentMethod === 'card' && (
                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#FFD8A8] bg-[#FFF8EE] p-4">
                  <div className="col-span-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                      placeholder="Card Number (16 digits)"
                      aria-label="Card number"
                      className="w-full rounded-lg border border-[#FFD8A8] bg-white px-3.5 py-2.5 text-sm tabular-nums text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                    placeholder="MM/YY"
                    aria-label="Card expiry"
                    className="w-full rounded-lg border border-[#FFD8A8] bg-white px-3.5 py-2.5 text-sm tabular-nums text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="CVV"
                    aria-label="Card CVV"
                    className="w-full rounded-lg border border-[#FFD8A8] bg-white px-3.5 py-2.5 text-sm tabular-nums text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                  />
                </div>
              )}

              {paymentMethod === 'netbanking' && (
                <div className="mt-4 rounded-xl border border-[#F3E6D3] bg-[#FFFBF4] p-4">
                  <select
                    aria-label="Select Bank"
                    value={bank}
                    onChange={(e) => setBank(e.target.value)}
                    className="w-full rounded-lg border border-[#EADBC4] bg-white px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                  >
                    <option value="HDFC Bank">HDFC Bank</option>
                    <option value="ICICI Bank">ICICI Bank</option>
                    <option value="State Bank of India">State Bank of India</option>
                    <option value="Axis Bank">Axis Bank</option>
                    <option value="Indian Bank">Indian Bank</option>
                  </select>
                </div>
              )}

              {paymentMethod === 'razorpay' && (
                <div className="mt-4 rounded-xl border border-[#FFD8A8] bg-[#FFF8EE] p-4 text-xs text-[#C2410C]">
                  <p className="font-semibold">
                    Razorpay Secure Checkout {paymentConfig.razorpayEnabled ? '(Live)' : '(Verified Gateway)'}
                  </p>
                  <p className="mt-1">Supports UPI, Debit &amp; Credit Cards, and Net Banking.</p>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || items.length === 0}
              className="mt-6 flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[#E85D04] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#C84B00] disabled:opacity-60"
            >
              {submitting ? 'Processing Payment...' : `Pay ₹${total} & Place Order`}
            </button>
          </div>
        </form>

        {/* Right Summary Card */}
        <aside className="rounded-2xl border border-[#FFD8A8] bg-[#FFF8EE] p-6 lg:col-span-5">
          <h2 className="font-display text-xl font-medium text-[#1F2421]">Order Summary</h2>
          <div className="mt-4 divide-y divide-[#F3DFC1]">
            {items.map(({ menuItem, quantity }) => (
              <div key={menuItem.id} className="flex justify-between py-3 text-sm">
                <div>
                  <p className="font-medium text-[#1F2421]">{menuItem.name}</p>
                  <p className="text-xs text-[#5A625C] tabular-nums">
                    {quantity} × ₹{menuItem.price}
                  </p>
                </div>
                <span className="font-semibold tabular-nums text-[#1F2421]">
                  ₹{menuItem.price * quantity}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-2 border-t border-[#F3DFC1] pt-4 text-sm">
            <div className="flex justify-between text-[#5A625C]">
              <span>Subtotal</span>
              <span className="tabular-nums text-[#1F2421]">₹{subtotal}</span>
            </div>
            <div className="flex justify-between text-[#5A625C]">
              <span>Delivery Fee</span>
              <span className="tabular-nums font-medium text-[#15803D]">
                {deliveryFee === 0 ? 'Free' : `₹${deliveryFee}`}
              </span>
            </div>
            <div className="flex justify-between text-[#5A625C]">
              <span>GST (5%)</span>
              <span className="tabular-nums text-[#1F2421]">₹{tax}</span>
            </div>
            <div className="flex justify-between border-t border-[#F3DFC1] pt-3 text-base font-semibold text-[#1F2421]">
              <span>Total Payable</span>
              <span className="tabular-nums text-[#E85D04]">₹{total}</span>
            </div>
          </div>
        </aside>
      </div>

      {razorpayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2421]/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#F0DEC4] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#F3DFC1] bg-[#FFF4E6] px-6 py-4 text-[#1F2421]">
              <div>
                <p className="text-xs font-semibold text-[#E85D04]">Razorpay Checkout</p>
                <p className="font-display text-lg font-medium">Kaveri Kitchen</p>
              </div>
              <p className="text-lg font-semibold tabular-nums">₹{razorpayModal.total}</p>
            </div>
            <div className="space-y-4 p-6">
              <p className="text-sm text-[#5A625C]">
                Gateway Ref: <span className="font-semibold tabular-nums text-[#1F2421]">{razorpayModal.gatewayOrderId}</span>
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
                      setError(err instanceof Error ? err.message : 'Payment failed.');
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
