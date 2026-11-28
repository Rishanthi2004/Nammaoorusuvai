export type DietaryType = 'veg' | 'non-veg';

export interface Category {
  id: number;
  name: string;
  sort_order: number;
}

export interface MenuItem {
  id: number;
  name: string;
  description: string;
  price: number;
  category: string;
  dietary_type: DietaryType;
  image_url: string;
  is_popular: number;
  is_available: number;
}

export interface CartItem {
  menuItem: MenuItem;
  quantity: number;
}

export type PaymentMethod = 'upi' | 'razorpay' | 'card' | 'netbanking';

export type OrderStatus = 'Confirmed' | 'Preparing' | 'Out for Delivery' | 'Delivered' | 'Cancelled';

export interface OrderItemRecord {
  id: number;
  order_id: number;
  menu_item_id: number | null;
  item_name: string;
  unit_price: number;
  quantity: number;
}

export interface OrderRecord {
  id: number;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  delivery_address: string;
  delivery_notes: string;
  payment_method: PaymentMethod;
  payment_status: string;
  payment_reference: string;
  gateway_order_id: string;
  subtotal: number;
  delivery_fee: number;
  tax: number;
  total: number;
  status: OrderStatus;
  created_at: string;
  items: OrderItemRecord[];
}

export type MealType = 'Breakfast' | 'Lunch' | 'Dinner';

export type PreOrderPaymentMethod = 'upi' | 'debit_card' | 'credit_card' | 'netbanking' | 'razorpay';

export type PreOrderStatus = 'Pending' | 'Confirmed' | 'Preparing' | 'Ready' | 'Completed';

export interface SlotStatus {
  time: string;
  available: boolean;
  reason: 'available' | 'booked' | 'blocked' | 'past';
}

export interface PreOrderItemRecord {
  id: number;
  preorder_id: number;
  menu_item_id: number | null;
  item_name: string;
  dietary_type: DietaryType;
  unit_price: number;
  quantity: number;
}

export interface PreOrderRecord {
  id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  meal_type: MealType;
  pickup_date: string;
  pickup_slot: string;
  special_instructions: string;
  payment_method: PreOrderPaymentMethod;
  payment_status: string;
  payment_reference: string;
  gateway_order_id: string;
  subtotal: number;
  packaging_fee: number;
  total: number;
  status: PreOrderStatus;
  created_at: string;
  items: PreOrderItemRecord[];
}

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  phone: string;
  message: string;
  created_at: string;
}

export type AppView = 'storefront' | 'checkout' | 'preorder' | 'admin';
