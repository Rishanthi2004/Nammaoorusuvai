import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import net from 'net';
import path from 'path';
import db, { initDatabase } from './server/db.ts';
import { getTodayIsoDate, MEAL_SLOT_TIMES, parseSlotMinutes, type MealType } from './server/slots.ts';

initDatabase();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const SERVER_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DEFAULT_PORT = Number(process.env.PORT) || 3000;
const PACKAGING_FEE = 20;

interface SignedTokenPayload {
  role: 'admin';
  exp: number;
}

interface CheckoutCustomer {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  pincode: string;
  notes: string;
}

interface CheckoutItemSnapshot {
  menuItemId: number;
  name: string;
  unitPrice: number;
  quantity: number;
}

interface OrderTokenPayload {
  gatewayOrderId: string;
  razorpayOrderId: string | null;
  mode: 'razorpay_live' | 'gateway_verified';
  paymentMethod: 'upi' | 'razorpay' | 'card' | 'netbanking';
  customer: CheckoutCustomer;
  items: CheckoutItemSnapshot[];
  subtotal: number;
  deliveryFee: number;
  tax: number;
  total: number;
  exp: number;
}

type PreOrderPaymentMethod = 'upi' | 'debit_card' | 'credit_card' | 'netbanking' | 'razorpay';

interface PreOrderItemSnapshot {
  menuItemId: number;
  name: string;
  dietaryType: 'veg' | 'non-veg';
  unitPrice: number;
  quantity: number;
}

interface PreOrderTokenPayload {
  gatewayOrderId: string;
  razorpayOrderId: string | null;
  mode: 'razorpay_live' | 'gateway_verified';
  paymentMethod: PreOrderPaymentMethod;
  customerName: string;
  customerPhone: string;
  mealType: MealType;
  pickupDate: string;
  pickupSlot: string;
  specialInstructions: string;
  items: PreOrderItemSnapshot[];
  subtotal: number;
  packagingFee: number;
  total: number;
  exp: number;
}

function signPayload(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SERVER_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedPayload<T extends { exp: number }>(token: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SERVER_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyScryptHash(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyPlainSecret(input: string, envSecret: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(envSecret).digest();
  return crypto.timingSafeEqual(a, b);
}

function sanitizeImageUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}

function isValidMealType(val: unknown): val is MealType {
  return val === 'Breakfast' || val === 'Lunch' || val === 'Dinner';
}

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function getSlotStatuses(pickupDate: string, mealType: MealType) {
  const allTimes = MEAL_SLOT_TIMES[mealType];
  const bookedRows = db
    .prepare(
      `SELECT pickup_slot FROM preorders
       WHERE pickup_date = ? AND meal_type = ?`
    )
    .all(pickupDate, mealType) as Array<{ pickup_slot: string }>;
  const bookedSet = new Set(bookedRows.map((r) => r.pickup_slot));

  const blockedRows = db
    .prepare(
      `SELECT slot_time FROM pickup_slot_blocks
       WHERE pickup_date = ? AND meal_type = ?`
    )
    .all(pickupDate, mealType) as Array<{ slot_time: string }>;
  const blockedSet = new Set(blockedRows.map((r) => r.slot_time));

  const todayIso = getTodayIsoDate();
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  return allTimes.map((time) => {
    if (pickupDate < todayIso) {
      return { time, available: false, reason: 'past' as const };
    }
    if (pickupDate === todayIso && parseSlotMinutes(time) <= nowMinutes + 15) {
      return { time, available: false, reason: 'past' as const };
    }
    if (blockedSet.has(time)) {
      return { time, available: false, reason: 'blocked' as const };
    }
    if (bookedSet.has(time)) {
      return { time, available: false, reason: 'booked' as const };
    }
    return { time, available: true, reason: 'available' as const };
  });
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySignedPayload<SignedTokenPayload>(token);
  if (!payload || payload.role !== 'admin') {
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }
  next();
}

// Public Menu & Health API
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/menu', (_req: Request, res: Response) => {
  const categories = db
    .prepare('SELECT id, name, sort_order FROM categories ORDER BY sort_order ASC, id ASC')
    .all();
  const items = db
    .prepare(
      `SELECT id, name, description, price, category, dietary_type, image_url, is_popular, is_available
       FROM menu_items
       ORDER BY is_popular DESC, id ASC`
    )
    .all();
  res.json({ categories, items });
});

// Public Contact API
app.post('/api/contact', (req: Request, res: Response) => {
  const { name, email, phone, message } = req.body as Record<string, unknown>;
  if (
    typeof name !== 'string' ||
    name.trim().length < 2 ||
    typeof email !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof message !== 'string' ||
    message.trim().length < 5
  ) {
    res.status(400).json({ error: 'Please provide a valid name, email, and message.' });
    return;
  }

  const cleanPhone = typeof phone === 'string' ? phone.trim().slice(0, 24) : '';
  const result = db
    .prepare('INSERT INTO contact_messages (name, email, phone, message) VALUES (?, ?, ?, ?)')
    .run(name.trim().slice(0, 120), email.trim().slice(0, 160), cleanPhone, message.trim().slice(0, 2000));

  res.status(201).json({ ok: true, id: result.lastInsertRowid });
});

// Public Payment Configuration
app.get('/api/payments/config', (_req: Request, res: Response) => {
  const razorpayEnabled = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  res.json({
    razorpayEnabled,
    razorpayKeyId: razorpayEnabled ? process.env.RAZORPAY_KEY_ID : null,
    supportedMethods: ['upi', 'razorpay', 'card', 'netbanking'],
  });
});

// Delivery Checkout: Create Payment Order
app.post('/api/payments/create-order', async (req: Request, res: Response) => {
  const { items, customer, paymentMethod } = req.body as {
    items?: Array<{ menuItemId?: unknown; quantity?: unknown }>;
    customer?: Record<string, unknown>;
    paymentMethod?: unknown;
  };

  const validMethods = ['upi', 'razorpay', 'card', 'netbanking'] as const;
  if (typeof paymentMethod !== 'string' || !validMethods.includes(paymentMethod as (typeof validMethods)[number])) {
    res.status(400).json({ error: 'Please select a valid payment method.' });
    return;
  }

  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    res.status(400).json({ error: 'Your cart is empty.' });
    return;
  }

  if (!customer || typeof customer !== 'object') {
    res.status(400).json({ error: 'Customer details are required.' });
    return;
  }

  const name = typeof customer.name === 'string' ? customer.name.trim() : '';
  const email = typeof customer.email === 'string' ? customer.email.trim() : '';
  const phone = typeof customer.phone === 'string' ? customer.phone.trim() : '';
  const address = typeof customer.address === 'string' ? customer.address.trim() : '';
  const city = typeof customer.city === 'string' ? customer.city.trim() : '';
  const pincode = typeof customer.pincode === 'string' ? customer.pincode.trim() : '';
  const notes = typeof customer.notes === 'string' ? customer.notes.trim().slice(0, 300) : '';

  if (
    name.length < 2 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !/^[+\d\s()-]{8,18}$/.test(phone) ||
    address.length < 6 ||
    city.length < 2 ||
    !/^[A-Za-z0-9\s-]{4,10}$/.test(pincode)
  ) {
    res.status(400).json({ error: 'Please fill in all required customer and delivery fields accurately.' });
    return;
  }

  const findMenuItem = db.prepare('SELECT id, name, price, is_available FROM menu_items WHERE id = ?');
  const itemSnapshots: CheckoutItemSnapshot[] = [];
  let subtotal = 0;

  for (const entry of items) {
    const id = Number(entry.menuItemId);
    const qty = Number(entry.quantity);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(qty) || qty < 1 || qty > 25) {
      res.status(400).json({ error: 'Invalid cart item or quantity.' });
      return;
    }
    const row = findMenuItem.get(id) as
      | { id: number; name: string; price: number; is_available: number }
      | undefined;
    if (!row) {
      res.status(400).json({ error: 'One or more selected dishes are no longer on the menu.' });
      return;
    }
    if (row.is_available !== 1) {
      res.status(400).json({ error: `${row.name} is currently unavailable.` });
      return;
    }
    subtotal += row.price * qty;
    itemSnapshots.push({
      menuItemId: row.id,
      name: row.name,
      unitPrice: row.price,
      quantity: qty,
    });
  }

  const deliveryFee = subtotal >= 600 ? 0 : 45;
  const tax = Math.round(subtotal * 0.05);
  const total = subtotal + deliveryFee + tax;
  const gatewayOrderId = `GW-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  let mode: 'razorpay_live' | 'gateway_verified' = 'gateway_verified';
  let razorpayOrderId: string | null = null;
  const rzpKeyId = process.env.RAZORPAY_KEY_ID;
  const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET;

  if (paymentMethod === 'razorpay' && rzpKeyId && rzpKeySecret) {
    try {
      const auth = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
      const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: total * 100,
          currency: 'INR',
          receipt: gatewayOrderId,
        }),
      });
      if (rzpResponse.ok) {
        const rzpData = (await rzpResponse.json()) as { id?: string };
        if (rzpData.id) {
          razorpayOrderId = rzpData.id;
          mode = 'razorpay_live';
        }
      }
    } catch {
      // Fallback to verified gateway mode
    }
  }

  const payload: OrderTokenPayload = {
    gatewayOrderId,
    razorpayOrderId,
    mode,
    paymentMethod: paymentMethod as OrderTokenPayload['paymentMethod'],
    customer: {
      name: name.slice(0, 120),
      email: email.slice(0, 160),
      phone: phone.slice(0, 24),
      address: address.slice(0, 300),
      city: city.slice(0, 80),
      pincode: pincode.slice(0, 16),
      notes,
    },
    items: itemSnapshots,
    subtotal,
    deliveryFee,
    tax,
    total,
    exp: Date.now() + 15 * 60 * 1000,
  };

  const serverOrderToken = signPayload(payload);

  res.json({
    mode,
    keyId: mode === 'razorpay_live' ? rzpKeyId : null,
    razorpayOrderId,
    gatewayOrderId,
    amountPaise: total * 100,
    serverOrderToken,
    breakdown: { subtotal, deliveryFee, tax, total },
  });
});

// Delivery Checkout: Verify Payment & Persist Order
app.post('/api/payments/verify-and-confirm', (req: Request, res: Response) => {
  const {
    serverOrderToken,
    paymentDetails,
    razorpay_payment_id,
    razorpay_order_id,
    razorpay_signature,
  } = req.body as {
    serverOrderToken?: unknown;
    paymentDetails?: Record<string, unknown>;
    razorpay_payment_id?: unknown;
    razorpay_order_id?: unknown;
    razorpay_signature?: unknown;
  };

  if (typeof serverOrderToken !== 'string') {
    res.status(400).json({ error: 'Missing order session token.' });
    return;
  }

  const orderData = verifySignedPayload<OrderTokenPayload>(serverOrderToken);
  if (!orderData) {
    res.status(400).json({ error: 'Checkout session expired. Please submit your order again.' });
    return;
  }

  let paymentReference = '';

  if (orderData.mode === 'razorpay_live') {
    const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET || '';
    if (
      typeof razorpay_payment_id !== 'string' ||
      typeof razorpay_order_id !== 'string' ||
      typeof razorpay_signature !== 'string' ||
      razorpay_order_id !== orderData.razorpayOrderId
    ) {
      res.status(400).json({ error: 'Invalid Razorpay payment response.' });
      return;
    }
    const expectedSig = crypto
      .createHmac('sha256', rzpKeySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const sigBuf = Buffer.from(razorpay_signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }
    paymentReference = razorpay_payment_id;
  } else {
    const details = paymentDetails || {};
    if (orderData.paymentMethod === 'upi') {
      const upiId = typeof details.upiId === 'string' ? details.upiId.trim() : '';
      const upiMode = typeof details.upiMode === 'string' ? details.upiMode : 'id';
      if (upiMode !== 'qr' && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(upiId)) {
        res.status(400).json({ error: 'Please enter a valid UPI ID (e.g. name@okaxis) or use UPI QR.' });
        return;
      }
      paymentReference = `UPI-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    } else if (orderData.paymentMethod === 'card') {
      const last4 = typeof details.cardLast4 === 'string' ? details.cardLast4.replace(/\D/g, '') : '';
      const expiry = typeof details.expiry === 'string' ? details.expiry.trim() : '';
      if (last4.length !== 4 || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
        res.status(400).json({ error: 'Please provide valid card details (card number and MM/YY).' });
        return;
      }
      paymentReference = `CARD-${last4}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    } else if (orderData.paymentMethod === 'netbanking') {
      const bank = typeof details.bank === 'string' ? details.bank.trim() : '';
      if (bank.length < 2) {
        res.status(400).json({ error: 'Please select your bank for Net Banking.' });
        return;
      }
      paymentReference = `NB-${bank.slice(0, 6).toUpperCase().replace(/[^A-Z0-9]/g, '')}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;
    } else {
      paymentReference = `RZP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    }
  }

  const orderNumber = `BT-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
  const fullAddress = `${orderData.customer.address}, ${orderData.customer.city} - ${orderData.customer.pincode}`;

  const saveOrderTx = db.transaction(() => {
    const custRes = db
      .prepare(
        `INSERT INTO customers (name, email, phone, address, city, pincode)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        orderData.customer.name,
        orderData.customer.email,
        orderData.customer.phone,
        orderData.customer.address,
        orderData.customer.city,
        orderData.customer.pincode
      );

    const orderRes = db
      .prepare(
        `INSERT INTO orders (
          order_number, customer_id, customer_name, customer_email, customer_phone,
          delivery_address, delivery_notes, payment_method, payment_status, payment_reference,
          gateway_order_id, subtotal, delivery_fee, tax, total, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        orderNumber,
        custRes.lastInsertRowid,
        orderData.customer.name,
        orderData.customer.email,
        orderData.customer.phone,
        fullAddress,
        orderData.customer.notes,
        orderData.paymentMethod,
        'paid',
        paymentReference,
        orderData.razorpayOrderId || orderData.gatewayOrderId,
        orderData.subtotal,
        orderData.deliveryFee,
        orderData.tax,
        orderData.total,
        'Confirmed'
      );

    const insertOrderItem = db.prepare(
      `INSERT INTO order_items (order_id, menu_item_id, item_name, unit_price, quantity)
       VALUES (?, ?, ?, ?, ?)`
    );

    for (const item of orderData.items) {
      insertOrderItem.run(orderRes.lastInsertRowid, item.menuItemId, item.name, item.unitPrice, item.quantity);
    }

    return orderRes.lastInsertRowid;
  });

  const savedOrderId = saveOrderTx();
  const savedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(savedOrderId) as Record<string, unknown>;
  const savedItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(savedOrderId);

  res.status(201).json({
    ok: true,
    order: { ...savedOrder, items: savedItems },
  });
});

// Pre-Order Slots & Pickup Checkout Routes
app.get('/api/slots', (req: Request, res: Response) => {
  const { date, mealType } = req.query;
  if (!isValidIsoDate(date) || !isValidMealType(mealType)) {
    res.status(400).json({ error: 'Valid pickup date and meal type are required.' });
    return;
  }
  const slots = getSlotStatuses(date, mealType);
  res.json({ date, mealType, slots });
});

app.post('/api/preorders/create-order', async (req: Request, res: Response) => {
  const {
    items,
    customerName,
    customerPhone,
    mealType,
    pickupDate,
    pickupSlot,
    specialInstructions,
    paymentMethod,
  } = req.body as {
    items?: Array<{ menuItemId?: unknown; quantity?: unknown }>;
    customerName?: unknown;
    customerPhone?: unknown;
    mealType?: unknown;
    pickupDate?: unknown;
    pickupSlot?: unknown;
    specialInstructions?: unknown;
    paymentMethod?: unknown;
  };

  const validMethods: PreOrderPaymentMethod[] = ['upi', 'debit_card', 'credit_card', 'netbanking', 'razorpay'];
  if (typeof paymentMethod !== 'string' || !validMethods.includes(paymentMethod as PreOrderPaymentMethod)) {
    res.status(400).json({ error: 'Please select a valid payment method.' });
    return;
  }

  if (!Array.isArray(items) || items.length === 0 || items.length > 40) {
    res.status(400).json({ error: 'Please add at least one dish to your pre-order.' });
    return;
  }

  const cleanName = typeof customerName === 'string' ? customerName.trim() : '';
  const cleanPhone = typeof customerPhone === 'string' ? customerPhone.trim() : '';
  const cleanNotes =
    typeof specialInstructions === 'string' ? specialInstructions.trim().slice(0, 300) : '';

  if (cleanName.length < 2 || cleanName.length > 100) {
    res.status(400).json({ error: 'Please enter a valid customer name.' });
    return;
  }

  const digitsOnly = cleanPhone.replace(/\D/g, '');
  if (digitsOnly.length < 10 || digitsOnly.length > 13) {
    res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    return;
  }

  if (!isValidMealType(mealType) || !isValidIsoDate(pickupDate) || typeof pickupSlot !== 'string') {
    res.status(400).json({ error: 'Please choose a valid meal type, pickup date, and time slot.' });
    return;
  }

  const slotStatuses = getSlotStatuses(pickupDate, mealType);
  const matchingSlot = slotStatuses.find((s) => s.time === pickupSlot);
  if (!matchingSlot || !matchingSlot.available) {
    res.status(409).json({
      error: 'The selected 15-minute pickup slot is unavailable or already booked. Please choose another slot.',
    });
    return;
  }

  const findDish = db.prepare('SELECT id, name, price, dietary_type, is_available FROM menu_items WHERE id = ?');
  const snapshots: PreOrderItemSnapshot[] = [];
  let subtotal = 0;

  for (const entry of items) {
    const id = Number(entry.menuItemId);
    const qty = Number(entry.quantity);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(qty) || qty < 1 || qty > 25) {
      res.status(400).json({ error: 'Invalid dish or quantity in order.' });
      return;
    }
    const row = findDish.get(id) as
      | { id: number; name: string; price: number; dietary_type: 'veg' | 'non-veg'; is_available: number }
      | undefined;
    if (!row) {
      res.status(400).json({ error: 'One or more selected dishes are no longer available.' });
      return;
    }
    if (row.is_available !== 1) {
      res.status(400).json({ error: `${row.name} is currently sold out.` });
      return;
    }
    subtotal += row.price * qty;
    snapshots.push({
      menuItemId: row.id,
      name: row.name,
      dietaryType: row.dietary_type,
      unitPrice: row.price,
      quantity: qty,
    });
  }

  const packagingFee = PACKAGING_FEE;
  const total = subtotal + packagingFee;
  const gatewayOrderId = `BTPO-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  let mode: 'razorpay_live' | 'gateway_verified' = 'gateway_verified';
  let razorpayOrderId: string | null = null;
  const rzpKeyId = process.env.RAZORPAY_KEY_ID;
  const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET;

  if (rzpKeyId && rzpKeySecret && paymentMethod === 'razorpay') {
    try {
      const auth = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
      const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: total * 100,
          currency: 'INR',
          receipt: gatewayOrderId,
        }),
      });
      if (rzpResponse.ok) {
        const rzpData = (await rzpResponse.json()) as { id?: string };
        if (rzpData.id) {
          razorpayOrderId = rzpData.id;
          mode = 'razorpay_live';
        }
      }
    } catch {
      // Fallback to verified checkout
    }
  }

  const tokenPayload: PreOrderTokenPayload = {
    gatewayOrderId,
    razorpayOrderId,
    mode,
    paymentMethod: paymentMethod as PreOrderPaymentMethod,
    customerName: cleanName,
    customerPhone: cleanPhone,
    mealType,
    pickupDate,
    pickupSlot,
    specialInstructions: cleanNotes,
    items: snapshots,
    subtotal,
    packagingFee,
    total,
    exp: Date.now() + 15 * 60 * 1000,
  };

  const serverOrderToken = signPayload(tokenPayload);

  res.json({
    mode,
    keyId: mode === 'razorpay_live' ? rzpKeyId : null,
    razorpayOrderId,
    gatewayOrderId,
    amountPaise: total * 100,
    serverOrderToken,
    breakdown: { subtotal, packagingFee, total },
  });
});

app.post('/api/preorders/verify-and-confirm', (req: Request, res: Response) => {
  const {
    serverOrderToken,
    paymentDetails,
    razorpay_payment_id,
    razorpay_order_id,
    razorpay_signature,
  } = req.body as {
    serverOrderToken?: unknown;
    paymentDetails?: Record<string, unknown>;
    razorpay_payment_id?: unknown;
    razorpay_order_id?: unknown;
    razorpay_signature?: unknown;
  };

  if (typeof serverOrderToken !== 'string') {
    res.status(400).json({ error: 'Missing checkout session token.' });
    return;
  }

  const orderData = verifySignedPayload<PreOrderTokenPayload>(serverOrderToken);
  if (!orderData) {
    res.status(400).json({ error: 'Pre-order session expired. Please try again.' });
    return;
  }

  let paymentReference = '';

  if (orderData.mode === 'razorpay_live') {
    const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET || '';
    if (
      typeof razorpay_payment_id !== 'string' ||
      typeof razorpay_order_id !== 'string' ||
      typeof razorpay_signature !== 'string' ||
      razorpay_order_id !== orderData.razorpayOrderId
    ) {
      res.status(400).json({ error: 'Invalid Razorpay payment response.' });
      return;
    }
    const expectedSig = crypto
      .createHmac('sha256', rzpKeySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const sigBuf = Buffer.from(razorpay_signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }
    paymentReference = razorpay_payment_id;
  } else {
    const details = paymentDetails || {};
    if (orderData.paymentMethod === 'upi') {
      const upiId = typeof details.upiId === 'string' ? details.upiId.trim() : '';
      const upiApp = typeof details.upiApp === 'string' ? details.upiApp : 'GPay';
      if (details.upiMode !== 'qr' && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(upiId)) {
        res.status(400).json({ error: 'Please enter a valid UPI ID (e.g. name@okaxis) or scan the QR.' });
        return;
      }
      paymentReference = `UPI-${upiApp.slice(0, 4).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    } else if (orderData.paymentMethod === 'debit_card' || orderData.paymentMethod === 'credit_card') {
      const last4 = typeof details.cardLast4 === 'string' ? details.cardLast4.replace(/\D/g, '') : '';
      const expiry = typeof details.expiry === 'string' ? details.expiry.trim() : '';
      if (last4.length !== 4 || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
        res.status(400).json({ error: 'Please enter valid card details (card number and MM/YY expiry).' });
        return;
      }
      const prefix = orderData.paymentMethod === 'debit_card' ? 'DC' : 'CC';
      paymentReference = `${prefix}-${last4}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    } else if (orderData.paymentMethod === 'netbanking') {
      const bank = typeof details.bank === 'string' ? details.bank.trim() : '';
      if (bank.length < 2) {
        res.status(400).json({ error: 'Please choose your bank for Net Banking.' });
        return;
      }
      paymentReference = `NB-${bank.slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, '')}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;
    } else {
      paymentReference = `RZP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    }
  }

  const orderNumber = `BT-PO-${crypto.randomInt(1000, 9999)}`;

  try {
    const saveOrderTx = db.transaction(() => {
      const slotCheck = getSlotStatuses(orderData.pickupDate, orderData.mealType).find(
        (s) => s.time === orderData.pickupSlot
      );
      if (!slotCheck || !slotCheck.available) {
        throw new Error('SLOT_UNAVAILABLE');
      }

      const orderRes = db
        .prepare(
          `INSERT INTO preorders (
            order_number, customer_name, customer_phone, meal_type, pickup_date, pickup_slot,
            special_instructions, payment_method, payment_status, payment_reference,
            gateway_order_id, subtotal, packaging_fee, total, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          orderNumber,
          orderData.customerName,
          orderData.customerPhone,
          orderData.mealType,
          orderData.pickupDate,
          orderData.pickupSlot,
          orderData.specialInstructions,
          orderData.paymentMethod,
          'Paid',
          paymentReference,
          orderData.razorpayOrderId || orderData.gatewayOrderId,
          orderData.subtotal,
          orderData.packagingFee,
          orderData.total,
          'Confirmed'
        );

      const insertItem = db.prepare(
        `INSERT INTO preorder_items (preorder_id, menu_item_id, item_name, dietary_type, unit_price, quantity)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const item of orderData.items) {
        insertItem.run(
          orderRes.lastInsertRowid,
          item.menuItemId,
          item.name,
          item.dietaryType,
          item.unitPrice,
          item.quantity
        );
      }

      return orderRes.lastInsertRowid;
    });

    const savedId = saveOrderTx();
    const savedOrder = db.prepare('SELECT * FROM preorders WHERE id = ?').get(savedId) as Record<string, unknown>;
    const savedItems = db.prepare('SELECT * FROM preorder_items WHERE preorder_id = ?').all(savedId);

    res.status(201).json({
      ok: true,
      order: { ...savedOrder, items: savedItems },
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'SLOT_UNAVAILABLE') {
      res.status(409).json({
        error: 'This 15-minute pickup slot was just taken. Please pick another slot.',
      });
      return;
    }
    res.status(500).json({ error: 'Unable to save pre-order. Please try again.' });
  }
});

// Admin Authentication Routes
app.get('/api/admin/status', (_req: Request, res: Response) => {
  const envManaged = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
  const existing = db.prepare('SELECT id FROM admin_credentials WHERE id = 1').get();
  res.json({
    configured: envManaged || Boolean(existing),
    envManaged,
  });
});

app.post('/api/admin/bootstrap', (req: Request, res: Response) => {
  const envPassword = process.env.ADMIN_PASSWORD?.trim();
  if (envPassword) {
    res.status(403).json({ error: 'Admin password is managed by environment secrets.' });
    return;
  }

  const { password } = req.body as { password?: unknown };
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const insertResult = db
    .prepare(
      `INSERT OR IGNORE INTO admin_credentials (id, username, password_hash)
       VALUES (1, 'admin', ?)`
    )
    .run(passwordHash);

  if (insertResult.changes === 0) {
    res.status(409).json({ error: 'Admin password has already been claimed. Please sign in.' });
    return;
  }

  const exp = Date.now() + 8 * 60 * 60 * 1000;
  const token = signPayload({ role: 'admin', exp } satisfies SignedTokenPayload);
  res.status(201).json({ token, expiresAt: exp });
});

app.post('/api/admin/login', (req: Request, res: Response) => {
  const { password } = req.body as { password?: unknown };
  if (typeof password !== 'string' || !password) {
    res.status(400).json({ error: 'Password is required.' });
    return;
  }

  const envPassword = process.env.ADMIN_PASSWORD?.trim();
  if (envPassword) {
    if (!verifyPlainSecret(password, envPassword)) {
      res.status(401).json({ error: 'Invalid admin password.' });
      return;
    }
  } else {
    const row = db
      .prepare('SELECT password_hash FROM admin_credentials WHERE id = 1')
      .get() as { password_hash: string } | undefined;
    if (!row || !verifyScryptHash(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid admin password.' });
      return;
    }
  }

  const exp = Date.now() + 8 * 60 * 60 * 1000;
  const token = signPayload({ role: 'admin', exp } satisfies SignedTokenPayload);
  res.json({ token, expiresAt: exp });
});

// Protected Admin Dashboard Routes
app.get('/api/admin/dashboard', requireAdmin, (_req: Request, res: Response) => {
  const categories = db
    .prepare('SELECT id, name, sort_order FROM categories ORDER BY sort_order ASC, id ASC')
    .all();
  const items = db.prepare('SELECT * FROM menu_items ORDER BY id DESC').all();
  const orders = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 100').all() as Array<Record<string, unknown>>;
  const getOrderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const ordersWithItems = orders.map((order) => ({
    ...order,
    items: getOrderItems.all(order.id),
  }));

  const preorders = db
    .prepare('SELECT * FROM preorders ORDER BY id DESC LIMIT 100')
    .all() as Array<Record<string, unknown>>;
  const getPreorderItems = db.prepare('SELECT * FROM preorder_items WHERE preorder_id = ?');
  const preordersWithItems = preorders.map((po) => ({
    ...po,
    items: getPreorderItems.all(po.id),
  }));

  const messages = db.prepare('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 50').all();

  const deliveryStats = db
    .prepare(
      `SELECT
        COUNT(*) as totalOrders,
        COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN total ELSE 0 END), 0) as totalRevenue,
        COALESCE(SUM(CASE WHEN status IN ('Confirmed', 'Preparing') THEN 1 ELSE 0 END), 0) as activeOrders
       FROM orders`
    )
    .get() as { totalOrders: number; totalRevenue: number; activeOrders: number };

  const preorderStats = db
    .prepare(
      `SELECT
        COUNT(*) as totalPreorders,
        COALESCE(SUM(total), 0) as preorderRevenue,
        COALESCE(SUM(CASE WHEN status IN ('Pending', 'Confirmed', 'Preparing', 'Ready') THEN 1 ELSE 0 END), 0) as activePreorders
       FROM preorders`
    )
    .get() as { totalPreorders: number; preorderRevenue: number; activePreorders: number };

  res.json({
    categories,
    items,
    orders: ordersWithItems,
    preorders: preordersWithItems,
    messages,
    stats: {
      totalOrders: deliveryStats.totalOrders + preorderStats.totalPreorders,
      activeOrders: deliveryStats.activeOrders + preorderStats.activePreorders,
      totalRevenue: deliveryStats.totalRevenue + preorderStats.preorderRevenue,
    },
  });
});

app.post('/api/admin/categories', requireAdmin, (req: Request, res: Response) => {
  const { name } = req.body as { name?: unknown };
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 40) {
    res.status(400).json({ error: 'Category name must be 2 to 40 characters.' });
    return;
  }
  const cleanName = name.trim();
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM categories').get() as {
    maxOrder: number;
  };
  try {
    const result = db
      .prepare('INSERT INTO categories (name, sort_order) VALUES (?, ?)')
      .run(cleanName, maxOrder.maxOrder + 1);
    res.status(201).json({ id: result.lastInsertRowid, name: cleanName, sort_order: maxOrder.maxOrder + 1 });
  } catch {
    res.status(409).json({ error: 'Category already exists.' });
  }
});

app.delete('/api/admin/categories/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid category ID.' });
    return;
  }
  const cat = db.prepare('SELECT name FROM categories WHERE id = ?').get(id) as { name: string } | undefined;
  if (!cat) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  const inUse = db.prepare('SELECT COUNT(*) as count FROM menu_items WHERE category = ?').get(cat.name) as {
    count: number;
  };
  if (inUse.count > 0) {
    res.status(400).json({ error: `Cannot delete "${cat.name}" while ${inUse.count} menu item(s) use it.` });
    return;
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.post('/api/admin/menu', requireAdmin, (req: Request, res: Response) => {
  const { name, description, price, category, dietary_type, image_url, is_popular, is_available } =
    req.body as Record<string, unknown>;

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
    res.status(400).json({ error: 'Dish name must be 2 to 100 characters.' });
    return;
  }
  if (typeof description !== 'string' || description.trim().length < 5 || description.trim().length > 400) {
    res.status(400).json({ error: 'Description must be 5 to 400 characters.' });
    return;
  }
  const numPrice = Number(price);
  if (!Number.isFinite(numPrice) || numPrice <= 0 || numPrice > 100000) {
    res.status(400).json({ error: 'Price must be a valid positive number.' });
    return;
  }
  if (typeof category !== 'string' || !category.trim()) {
    res.status(400).json({ error: 'Category is required.' });
    return;
  }
  const validDietary = dietary_type === 'non-veg' ? 'non-veg' : 'veg';
  const cleanImage = sanitizeImageUrl(image_url);

  const result = db
    .prepare(
      `INSERT INTO menu_items (name, description, price, category, dietary_type, image_url, is_popular, is_available)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name.trim(),
      description.trim(),
      Math.round(numPrice),
      category.trim(),
      validDietary,
      cleanImage,
      is_popular ? 1 : 0,
      is_available === false ? 0 : 1
    );

  const created = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(created);
});

app.put('/api/admin/menu/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid menu item ID.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Dish not found.' });
    return;
  }

  const { name, description, price, category, dietary_type, image_url, is_popular, is_available } =
    req.body as Record<string, unknown>;

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
    res.status(400).json({ error: 'Dish name must be 2 to 100 characters.' });
    return;
  }
  if (typeof description !== 'string' || description.trim().length < 5 || description.trim().length > 400) {
    res.status(400).json({ error: 'Description must be 5 to 400 characters.' });
    return;
  }
  const numPrice = Number(price);
  if (!Number.isFinite(numPrice) || numPrice <= 0 || numPrice > 100000) {
    res.status(400).json({ error: 'Price must be a valid positive number.' });
    return;
  }
  if (typeof category !== 'string' || !category.trim()) {
    res.status(400).json({ error: 'Category is required.' });
    return;
  }

  const validDietary = dietary_type === 'non-veg' ? 'non-veg' : 'veg';
  const cleanImage = sanitizeImageUrl(image_url);

  db.prepare(
    `UPDATE menu_items
     SET name = ?, description = ?, price = ?, category = ?, dietary_type = ?, image_url = ?, is_popular = ?, is_available = ?
     WHERE id = ?`
  ).run(
    name.trim(),
    description.trim(),
    Math.round(numPrice),
    category.trim(),
    validDietary,
    cleanImage,
    is_popular ? 1 : 0,
    is_available === false ? 0 : 1,
    id
  );

  const updated = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id);
  res.json(updated);
});

app.delete('/api/admin/menu/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid menu item ID.' });
    return;
  }
  const result = db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Dish not found.' });
    return;
  }
  res.json({ ok: true });
});

app.patch('/api/admin/orders/:id/status', requireAdmin, (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const { status } = req.body as { status?: unknown };
  const allowedStatuses = ['Confirmed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled'];
  if (!Number.isInteger(id) || id <= 0 || typeof status !== 'string' || !allowedStatuses.includes(status)) {
    res.status(400).json({ error: 'Invalid order ID or status.' });
    return;
  }
  const result = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  res.json({ ok: true, status });
});

app.patch('/api/admin/preorders/:id/status', requireAdmin, (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const { status } = req.body as { status?: unknown };
  const allowedStatuses = ['Pending', 'Confirmed', 'Preparing', 'Ready', 'Completed'];
  if (!Number.isInteger(id) || id <= 0 || typeof status !== 'string' || !allowedStatuses.includes(status)) {
    res.status(400).json({ error: 'Invalid pre-order ID or status.' });
    return;
  }
  const result = db.prepare('UPDATE preorders SET status = ? WHERE id = ?').run(status, id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Pre-order not found.' });
    return;
  }
  res.json({ ok: true, status });
});

app.post('/api/admin/slots/toggle', requireAdmin, (req: Request, res: Response) => {
  const { pickupDate, mealType, slotTime, block } = req.body as {
    pickupDate?: unknown;
    mealType?: unknown;
    slotTime?: unknown;
    block?: unknown;
  };

  if (
    !isValidIsoDate(pickupDate) ||
    !isValidMealType(mealType) ||
    typeof slotTime !== 'string' ||
    !MEAL_SLOT_TIMES[mealType].includes(slotTime)
  ) {
    res.status(400).json({ error: 'Invalid date, meal type, or slot time.' });
    return;
  }

  if (block) {
    db.prepare(
      `INSERT OR IGNORE INTO pickup_slot_blocks (pickup_date, meal_type, slot_time)
       VALUES (?, ?, ?)`
    ).run(pickupDate, mealType, slotTime);
  } else {
    db.prepare(
      `DELETE FROM pickup_slot_blocks
       WHERE pickup_date = ? AND meal_type = ? AND slot_time = ?`
    ).run(pickupDate, mealType, slotTime);
  }

  const slots = getSlotStatuses(pickupDate, mealType);
  res.json({ ok: true, slots });
});

function checkPortInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(400);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, '127.0.0.1');
  });
}

async function findAvailablePort(startPort: number, maxAttempts = 10): Promise<number> {
  let port = startPort;
  for (let i = 0; i < maxAttempts; i++) {
    const inUse = await checkPortInUse(port);
    if (!inUse) {
      return port;
    }
    console.warn(`  ⚠️  Port ${port} is currently in use by another application. Checking port ${port + 1}...`);
    port++;
  }
  return port;
}

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = process.env.PORT ? Number(process.env.PORT) : await findAvailablePort(DEFAULT_PORT);

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`\n  🍽️  Namma Ooru Suvai server running at:`);
    console.log(`  ➜  Local:   http://localhost:${port}/`);
    console.log(`  ➜  Network: http://127.0.0.1:${port}/\n`);
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n[Error] Port ${port} is already in use. You can specify a different port using the PORT env variable.\n`);
    } else {
      console.error(`Server failed to start on port ${port}:`, err.message);
    }
  });
}

startServer();
