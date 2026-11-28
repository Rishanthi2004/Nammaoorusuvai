import { ArrowLeft, Check, Edit3, LogOut, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  Category,
  ContactMessage,
  DietaryType,
  MealType,
  MenuItem,
  OrderRecord,
  OrderStatus,
  PreOrderRecord,
  PreOrderStatus,
  SlotStatus,
} from '../types';
import { getCategoryPalette } from '../utils/categoryTheme';

interface AdminDashboardProps {
  onBackToStore: () => void;
  onMenuUpdated: () => void;
}

const PHOTO_PRESETS = [
  { label: 'No Photo', value: '' },
  { label: 'Ghee Roast Masala Dosa', value: '/src/assets/images/dish_breakfast_masala_dosa_1795855171514.jpg' },
  { label: 'Mallige Idli & Medu Vada', value: '/src/assets/images/dish_south_idli_vada_1795856366902.jpg' },
  { label: 'Mylapore Banana Leaf Meals', value: '/src/assets/images/dish_lunch_veg_thali_1795855171558.jpg' },
  { label: 'Appam & Coconut Vegetable Stew', value: '/src/assets/images/dish_south_appam_stew_1795857114670.jpg' },
  { label: 'Chettinad Chicken & Parotta', value: '/src/assets/images/dish_south_chettinad_chicken_1795856367698.jpg' },
  { label: 'Ambur Chicken Dum Biryani', value: '/src/assets/images/dish_dinner_chicken_biryani_1795855172641.jpg' },
  { label: 'Malabar Meen Moilee', value: '/src/assets/images/dish_south_meen_moilee_1795857114371.jpg' },
  { label: 'Madurai Mutton Sukka', value: '/src/assets/images/dish_south_mutton_sukka_1795857114854.jpg' },
  { label: 'Kumbakonam Filter Kaapi', value: '/src/assets/images/dish_coffee_filter_kaapi_1795855172442.jpg' },
  { label: 'Neer Mor (Spiced Buttermilk)', value: '/src/assets/images/dish_south_neer_mor_1795857115866.jpg' },
  { label: 'Elaneer Payasam', value: '/src/assets/images/dish_south_elaneer_payasam_1795856368189.jpg' },
  { label: 'Mysore Pak & Rava Kesari Duo', value: '/src/assets/images/dish_south_mysore_pak_1795857116232.jpg' },
  { label: 'Mylapore Courtyard Dining', value: '/src/assets/images/place_mylapore_courtyard_1795856366624.jpg' },
];

const DELIVERY_STATUSES: OrderStatus[] = [
  'Confirmed',
  'Preparing',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

const PREORDER_STATUSES: PreOrderStatus[] = [
  'Pending',
  'Confirmed',
  'Preparing',
  'Ready',
  'Completed',
];

const MEAL_TYPES: MealType[] = ['Breakfast', 'Lunch', 'Dinner'];

function getUpcomingDates(): Array<{ date: string; label: string }> {
  const list: Array<{ date: string; label: string }> = [];
  const now = new Date();
  for (let i = 0; i < 5; i++) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const label =
      i === 0
        ? `Today (${dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })})`
        : i === 1
          ? `Tomorrow (${dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })})`
          : dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    list.push({ date: iso, label });
  }
  return list;
}

export function AdminDashboard({ onBackToStore, onMenuUpdated }: AdminDashboardProps) {
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<{ configured: boolean; envManaged: boolean } | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<'orders' | 'preorders' | 'slots' | 'menu' | 'messages'>('orders');
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [preorders, setPreorders] = useState<PreOrderRecord[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [stats, setStats] = useState({ totalOrders: 0, totalRevenue: 0, activeOrders: 0 });
  const [loadingData, setLoadingData] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  // Category creation
  const [newCategoryName, setNewCategoryName] = useState('');

  // Pickup slots management
  const slotDates = useMemo(() => getUpcomingDates(), []);
  const [slotDate, setSlotDate] = useState<string>(() => slotDates[0]?.date || '');
  const [slotMeal, setSlotMeal] = useState<MealType>('Lunch');
  const [managedSlots, setManagedSlots] = useState<SlotStatus[]>([]);

  // Dish modal state
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [showDishForm, setShowDishForm] = useState(false);
  const [dishName, setDishName] = useState('');
  const [dishDesc, setDishDesc] = useState('');
  const [dishPrice, setDishPrice] = useState('');
  const [dishCategory, setDishCategory] = useState('Veg');
  const [dishDietary, setDishDietary] = useState<DietaryType>('veg');
  const [dishImageUrl, setDishImageUrl] = useState('');
  const [dishPopular, setDishPopular] = useState(false);
  const [dishAvailable, setDishAvailable] = useState(true);

  useEffect(() => {
    fetch('/api/admin/status')
      .then((res) => res.json())
      .then((data) => setAuthStatus(data))
      .catch(() => setAuthStatus({ configured: true, envManaged: false }));
  }, []);

  const loadDashboard = useCallback(async (authToken: string) => {
    setLoadingData(true);
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        setToken(null);
        return;
      }
      const data = await res.json();
      setCategories(data.categories || []);
      setItems(data.items || []);
      setOrders(data.orders || []);
      setPreorders(data.preorders || []);
      setMessages(data.messages || []);
      setStats(data.stats || { totalOrders: 0, totalRevenue: 0, activeOrders: 0 });
    } catch {
      setActionError('Unable to load dashboard data.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  const loadSlots = useCallback(async (date: string, meal: MealType) => {
    if (!date) return;
    try {
      const res = await fetch(`/api/slots?date=${encodeURIComponent(date)}&mealType=${encodeURIComponent(meal)}`);
      if (!res.ok) return;
      const data = (await res.json()) as { slots: SlotStatus[] };
      setManagedSlots(data.slots || []);
    } catch {
      setManagedSlots([]);
    }
  }, []);

  useEffect(() => {
    if (token) {
      loadDashboard(token);
      loadSlots(slotDate, slotMeal);
    }
  }, [token, loadDashboard, loadSlots, slotDate, slotMeal]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (authStatus && !authStatus.configured) {
        if (password.length < 8) {
          throw new Error('Choose a password with at least 8 characters.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        const res = await fetch('/api/admin/bootstrap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Setup failed.');
        setToken(data.token);
        setAuthStatus({ configured: true, envManaged: false });
      } else {
        const res = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Incorrect password.');
        setToken(data.token);
      }
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !newCategoryName.trim()) return;
    setActionError('');
    setActionMessage('');
    try {
      const res = await fetch('/api/admin/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: newCategoryName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add category.');
      setNewCategoryName('');
      setActionMessage(`Added category "${data.name}".`);
      await loadDashboard(token);
      onMenuUpdated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to add category.');
    }
  };

  const handleDeleteCategory = async (id: number) => {
    if (!token) return;
    setActionError('');
    setActionMessage('');
    try {
      const res = await fetch(`/api/admin/categories/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete category.');
      setActionMessage('Category removed.');
      await loadDashboard(token);
      onMenuUpdated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const openAddDish = () => {
    setEditingItem(null);
    setDishName('');
    setDishDesc('');
    setDishPrice('');
    setDishCategory(categories[0]?.name || 'Veg');
    setDishDietary('veg');
    setDishImageUrl('');
    setDishPopular(false);
    setDishAvailable(true);
    setShowDishForm(true);
  };

  const openEditDish = (item: MenuItem) => {
    setEditingItem(item);
    setDishName(item.name);
    setDishDesc(item.description);
    setDishPrice(String(item.price));
    setDishCategory(item.category);
    setDishDietary(item.dietary_type);
    setDishImageUrl(item.image_url || '');
    setDishPopular(item.is_popular === 1);
    setDishAvailable(item.is_available === 1);
    setShowDishForm(true);
  };

  const handleSaveDish = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setActionError('');
    setActionMessage('');

    const payload = {
      name: dishName,
      description: dishDesc,
      price: Number(dishPrice),
      category: dishCategory,
      dietary_type: dishDietary,
      image_url: dishImageUrl,
      is_popular: dishPopular,
      is_available: dishAvailable,
    };

    try {
      const url = editingItem ? `/api/admin/menu/${editingItem.id}` : '/api/admin/menu';
      const method = editingItem ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save dish.');

      setShowDishForm(false);
      setActionMessage(editingItem ? 'Menu item updated.' : 'New dish added to menu.');
      await loadDashboard(token);
      onMenuUpdated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save dish.');
    }
  };

  const handleToggleAvailability = async (item: MenuItem) => {
    if (!token) return;
    setActionError('');
    try {
      const res = await fetch(`/api/admin/menu/${item.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: item.name,
          description: item.description,
          price: item.price,
          category: item.category,
          dietary_type: item.dietary_type,
          image_url: item.image_url,
          is_popular: item.is_popular === 1,
          is_available: item.is_available !== 1,
        }),
      });
      if (!res.ok) throw new Error('Could not update availability.');
      await loadDashboard(token);
      onMenuUpdated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDeleteDish = async (id: number) => {
    if (!token) return;
    setActionError('');
    setActionMessage('');
    try {
      const res = await fetch(`/api/admin/menu/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to delete dish.');
      setActionMessage('Dish deleted.');
      await loadDashboard(token);
      onMenuUpdated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleDeliveryStatusChange = async (orderId: number, status: OrderStatus) => {
    if (!token) return;
    setActionError('');
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Could not update delivery order status.');
      await loadDashboard(token);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handlePreorderStatusChange = async (orderId: number, status: PreOrderStatus) => {
    if (!token) return;
    setActionError('');
    try {
      const res = await fetch(`/api/admin/preorders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error('Could not update pre-order status.');
      await loadDashboard(token);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleToggleSlotBlock = async (slot: SlotStatus) => {
    if (!token || slot.reason === 'booked' || slot.reason === 'past') return;
    setActionError('');
    try {
      const res = await fetch('/api/admin/slots/toggle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          pickupDate: slotDate,
          mealType: slotMeal,
          slotTime: slot.time,
          block: slot.available,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update slot.');
      setManagedSlots(data.slots || []);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Slot update failed.');
    }
  };

  if (!token) {
    const needsSetup = authStatus && !authStatus.configured;
    return (
      <section className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <button
          type="button"
          onClick={onBackToStore}
          className="mb-6 inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-[#5A625C] hover:text-[#E85D04]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Restaurant</span>
        </button>

        <div className="rounded-2xl border border-[#FFD8A8] bg-white p-8">
          <p className="text-xs font-semibold text-[#E85D04]">Kaveri Kitchen · Admin</p>
          <h1 className="mt-1 font-display text-2xl font-medium text-[#1F2421]">
            {needsSetup ? 'Set Admin Password' : 'Admin Dashboard Sign In'}
          </h1>
          <p className="mt-2 text-sm text-[#5A625C]">
            {needsSetup
              ? 'First-time setup: create a secure password to manage menu dishes, delivery orders, pickup pre-orders, and time slots.'
              : 'Sign in to manage menu items, categories, orders, and 15-minute pickup slots.'}
          </p>

          {authError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#5A625C]" htmlFor="admin-pw">
                {needsSetup ? 'New Password (min 8 chars)' : 'Admin Password'}
              </label>
              <input
                id="admin-pw"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
              />
            </div>

            {needsSetup && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5A625C]" htmlFor="admin-pw-confirm">
                  Confirm Password
                </label>
                <input
                  id="admin-pw-confirm"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2.5 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading || authStatus === null}
              className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#E85D04] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#C84B00] disabled:opacity-60"
            >
              {authLoading ? 'Signing In...' : needsSetup ? 'Save Password & Enter' : 'Sign In'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F3DFC1] pb-6">
        <div>
          <button
            type="button"
            onClick={onBackToStore}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Restaurant</span>
          </button>
          <h1 className="font-display text-3xl font-medium text-[#1F2421]">Admin Dashboard</h1>
        </div>

        <button
          type="button"
          onClick={() => setToken(null)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#F0DEC4] bg-white px-4 py-2 text-sm font-medium text-[#1F2421] hover:bg-[#FFF4E6]"
        >
          <LogOut className="h-4 w-4 text-[#E85D04]" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Colorful Summary Metrics */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#FFD8A8] bg-[#FFF8EE] p-5">
          <p className="text-xs font-semibold text-[#C2410C]">Total Orders (Delivery + Pickup)</p>
          <p className="mt-1 font-display text-2xl font-medium tabular-nums text-[#1F2421]">
            {stats.totalOrders}
          </p>
        </div>
        <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF3] p-5">
          <p className="text-xs font-semibold text-[#15803D]">Active Kitchen Orders</p>
          <p className="mt-1 font-display text-2xl font-medium tabular-nums text-[#15803D]">
            {stats.activeOrders}
          </p>
        </div>
        <div className="rounded-xl border border-[#99F6E4] bg-[#F0FDFA] p-5">
          <p className="text-xs font-semibold text-[#0F766E]">Total Revenue</p>
          <p className="mt-1 font-display text-2xl font-medium tabular-nums text-[#1F2421]">
            ₹{stats.totalRevenue}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex gap-2 overflow-x-auto border-b border-[#F3DFC1] pb-3 sm:mt-8 sm:flex-wrap sm:overflow-visible">
        {[
          { id: 'orders', label: `Delivery Orders (${orders.length})`, activeCls: 'bg-[#E85D04] text-white' },
          { id: 'preorders', label: `Pickup Pre-Orders (${preorders.length})`, activeCls: 'bg-[#15803D] text-white' },
          { id: 'slots', label: 'Pickup Slots', activeCls: 'bg-[#0F766E] text-white' },
          { id: 'menu', label: `Menu & Categories (${items.length})`, activeCls: 'bg-[#BE123C] text-white' },
          { id: 'messages', label: `Contact Messages (${messages.length})`, activeCls: 'bg-[#9333EA] text-white' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`min-h-[40px] shrink-0 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? tab.activeCls
                : 'text-[#5A625C] hover:bg-[#FFF4E6] hover:text-[#1F2421]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {actionMessage && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          <Check className="h-4 w-4" />
          <span>{actionMessage}</span>
        </div>
      )}

      {actionError && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {actionError}
        </div>
      )}

      {loadingData ? (
        <div className="py-12 text-center text-sm text-[#5A625C]">Loading dashboard data...</div>
      ) : activeTab === 'orders' ? (
        <div className="mt-6 space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-xl border border-[#F0DEC4] bg-white p-10 text-center text-sm text-[#5A625C]">
              No delivery orders yet.
            </div>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="rounded-xl border border-[#F0DEC4] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A625C]">
                      <span className="font-semibold tabular-nums text-[#E85D04]">{order.order_number}</span>
                      <span>·</span>
                      <span className="uppercase">{order.payment_method}</span>
                      <span>·</span>
                      <span>{order.payment_reference}</span>
                    </div>
                    <h3 className="mt-1.5 font-sans text-base font-semibold text-[#1F2421]">
                      {order.customer_name} · <span className="tabular-nums">{order.customer_phone}</span>
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5A625C]">{order.delivery_address}</p>
                    {order.delivery_notes && (
                      <p className="mt-1 text-xs text-[#0F766E]">Note: {order.delivery_notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-base font-semibold tabular-nums text-[#1F2421]">
                      ₹{order.total}
                    </span>
                    <select
                      aria-label={`Order status for ${order.order_number}`}
                      value={order.status}
                      onChange={(e) => handleDeliveryStatusChange(order.id, e.target.value as OrderStatus)}
                      className="rounded-lg border border-[#FFD8A8] bg-[#FFF8EE] px-3 py-2 text-xs font-semibold text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                    >
                      {DELIVERY_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-4 border-t border-[#FFF4E6] pt-3 text-sm text-[#5A625C]">
                  {order.items.map((item) => (
                    <span key={item.id} className="mr-4 inline-block">
                      {item.quantity} × {item.item_name} (₹{item.unit_price})
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      ) : activeTab === 'preorders' ? (
        <div className="mt-6 space-y-4">
          {preorders.length === 0 ? (
            <div className="rounded-xl border border-[#BBF7D0] bg-white p-10 text-center text-sm text-[#5A625C]">
              No pickup pre-orders yet.
            </div>
          ) : (
            preorders.map((po) => (
              <div key={po.id} className="rounded-xl border border-[#BBF7D0] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A625C]">
                      <span className="font-semibold tabular-nums text-[#15803D]">{po.order_number}</span>
                      <span>·</span>
                      <span>
                        {po.meal_type} Pickup: <strong className="text-[#1F2421]">{po.pickup_date}</strong> at{' '}
                        <strong className="tabular-nums text-[#E85D04]">{po.pickup_slot}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Payment: <strong className="text-[#15803D]">{po.payment_status}</strong> ({po.payment_method.replace('_', ' ').toUpperCase()})
                      </span>
                    </div>

                    <h3 className="mt-1.5 font-sans text-base font-semibold text-[#1F2421]">
                      {po.customer_name} · <span className="tabular-nums">{po.customer_phone}</span>
                    </h3>

                    {po.special_instructions && (
                      <p className="mt-1 text-xs text-[#0F766E]">Note: {po.special_instructions}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-base font-semibold tabular-nums text-[#1F2421]">
                      ₹{po.total}
                    </span>
                    <select
                      aria-label={`Pre-order status for ${po.order_number}`}
                      value={po.status}
                      onChange={(e) => handlePreorderStatusChange(po.id, e.target.value as PreOrderStatus)}
                      className="rounded-lg border border-[#BBF7D0] bg-[#ECFDF3] px-3 py-2 text-xs font-semibold text-[#166534] focus:border-[#15803D] focus:outline-none"
                    >
                      {PREORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-4 border-t border-[#ECFDF3] pt-3 text-sm text-[#5A625C]">
                  {po.items.map((item) => (
                    <span key={item.id} className="mr-4 inline-block">
                      {item.quantity} × {item.item_name} (₹{item.unit_price})
                    </span>
                  ))}
                  <span className="text-xs text-[#5A625C]">· Packaging ₹{po.packaging_fee}</span>
                </div>
              </div>
            ))
          )}
        </div>
      ) : activeTab === 'slots' ? (
        <div className="mt-6 rounded-xl border border-[#99F6E4] bg-white p-6">
          <h2 className="font-display text-xl font-medium text-[#1F2421]">
            Manage 15-Minute Pickup Time Slots
          </h2>
          <p className="mt-1 text-sm text-[#5A625C]">
            Click any open slot to block or unblock it for customer pre-orders. Booked slots remain locked automatically.
          </p>

          <div className="mt-5 flex flex-wrap gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="admin-slot-date">
                Pickup Date
              </label>
              <select
                id="admin-slot-date"
                value={slotDate}
                onChange={(e) => setSlotDate(e.target.value)}
                className="rounded-lg border border-[#99F6E4] bg-[#F0FDFA] px-3.5 py-2 text-sm text-[#1F2421] focus:border-[#0F766E] focus:outline-none"
              >
                {slotDates.map((d) => (
                  <option key={d.date} value={d.date}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="mb-1 text-xs font-medium text-[#5A625C]">Meal Type</p>
              <div className="flex gap-2">
                {MEAL_TYPES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSlotMeal(m)}
                    className={`rounded-lg border px-4 py-2 text-sm font-semibold ${
                      slotMeal === m
                        ? 'border-[#0F766E] bg-[#0F766E] text-white'
                        : 'border-[#99F6E4] bg-[#F0FDFA] text-[#115E59]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
            {managedSlots.map((slot) => {
              const isBooked = slot.reason === 'booked';
              const isBlocked = slot.reason === 'blocked';
              const isPast = slot.reason === 'past';
              return (
                <button
                  key={slot.time}
                  type="button"
                  disabled={isBooked || isPast}
                  onClick={() => handleToggleSlotBlock(slot)}
                  className={`flex flex-col items-center rounded-lg border px-3 py-2.5 text-center transition-colors ${
                    isBooked
                      ? 'cursor-not-allowed border-[#FFD8A8] bg-[#FFF4E6] text-[#C2410C]'
                      : isPast
                        ? 'cursor-not-allowed border-[#F3DFC1] bg-[#FFFDF7] text-[#A8A29E]'
                        : isBlocked
                          ? 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100'
                          : 'border-[#BBF7D0] bg-[#ECFDF3] text-[#166534] hover:bg-[#DCFCE7]'
                  }`}
                >
                  <span className="text-xs font-semibold tabular-nums">{slot.time}</span>
                  <span className="mt-0.5 text-[11px]">
                    {isBooked ? 'Booked' : isPast ? 'Passed' : isBlocked ? 'Blocked' : 'Available'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : activeTab === 'menu' ? (
        <div className="mt-6 space-y-8">
          <div className="rounded-xl border border-[#F0DEC4] bg-white p-5">
            <h2 className="font-display text-lg font-medium text-[#1F2421]">Food Categories</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {categories.map((cat) => {
                const palette = getCategoryPalette(cat.name);
                return (
                  <span
                    key={cat.id}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold ${palette.border} ${palette.softBg} ${palette.text}`}
                  >
                    <span>{cat.name}</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat.id)}
                      aria-label={`Delete category ${cat.name}`}
                      className="opacity-70 hover:opacity-100"
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>

            <form onSubmit={handleAddCategory} className="mt-4 flex flex-wrap gap-2">
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="New category name (e.g. Starters)"
                className="w-64 rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#E85D04] px-4 py-2 text-xs font-semibold text-white hover:bg-[#C84B00]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Category</span>
              </button>
            </form>
          </div>

          <div>
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-medium text-[#1F2421]">Menu Items</h2>
              <button
                type="button"
                onClick={openAddDish}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#BE123C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9F1239]"
              >
                <Plus className="h-4 w-4" />
                <span>Add Dish</span>
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#F0DEC4] bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#F3DFC1] bg-[#FFF8EE] text-xs font-semibold text-[#5A625C]">
                  <tr>
                    <th className="px-4 py-3">Dish</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Availability</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FFF4E6]">
                  {items.map((item) => {
                    const palette = getCategoryPalette(item.category);
                    return (
                      <tr key={item.id}>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#1F2421]">
                            {item.name}
                            {item.is_popular === 1 && (
                              <span className="ml-2 text-xs font-semibold text-[#D97706]">· Popular</span>
                            )}
                          </p>
                          <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-[#5A625C]">
                            {item.description}
                          </p>
                        </td>
                        <td className={`px-4 py-3.5 whitespace-nowrap font-medium ${palette.text}`}>
                          {item.category} · {item.dietary_type === 'veg' ? 'Veg' : 'Non-Veg'}
                        </td>
                        <td className="px-4 py-3.5 font-semibold tabular-nums text-[#1F2421]">
                          ₹{item.price}
                        </td>
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => handleToggleAvailability(item)}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                              item.is_available === 1
                                ? 'bg-[#ECFDF3] text-[#15803D]'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {item.is_available === 1 ? 'Available' : 'Unavailable'}
                          </button>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditDish(item)}
                            aria-label={`Edit ${item.name}`}
                            className="mr-2 inline-flex h-8 w-8 items-center justify-center rounded-md text-[#5A625C] hover:bg-[#FFF4E6] hover:text-[#E85D04]"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDish(item.id)}
                            aria-label={`Delete ${item.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#5A625C] hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {messages.length === 0 ? (
            <div className="rounded-xl border border-[#E9D5FF] bg-white p-10 text-center text-sm text-[#5A625C]">
              No contact inquiries received yet.
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className="rounded-xl border border-[#E9D5FF] bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A625C]">
                  <span className="font-semibold text-[#9333EA]">{msg.name}</span>
                  <span>
                    {msg.email} {msg.phone ? `· ${msg.phone}` : ''}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#1F2421]">{msg.message}</p>
              </div>
            ))
          )}
        </div>
      )}

      {showDishForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2421]/40 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#F0DEC4] bg-white p-6 shadow-2xl">
            <h2 className="font-display text-xl font-medium text-[#1F2421]">
              {editingItem ? 'Edit Menu Item' : 'Add Menu Item'}
            </h2>

            <form onSubmit={handleSaveDish} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="dish-name">
                  Dish Name
                </label>
                <input
                  id="dish-name"
                  type="text"
                  required
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="dish-desc">
                  Description
                </label>
                <textarea
                  id="dish-desc"
                  required
                  rows={3}
                  value={dishDesc}
                  onChange={(e) => setDishDesc(e.target.value)}
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="dish-price">
                    Price (₹)
                  </label>
                  <input
                    id="dish-price"
                    type="number"
                    min={1}
                    required
                    value={dishPrice}
                    onChange={(e) => setDishPrice(e.target.value)}
                    className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2 text-sm tabular-nums text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="dish-category">
                    Category
                  </label>
                  <select
                    id="dish-category"
                    value={dishCategory}
                    onChange={(e) => setDishCategory(e.target.value)}
                    className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="dish-dietary">
                    Veg / Non-Veg
                  </label>
                  <select
                    id="dish-dietary"
                    value={dishDietary}
                    onChange={(e) => setDishDietary(e.target.value as DietaryType)}
                    className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                  >
                    <option value="veg">Veg</option>
                    <option value="non-veg">Non-Veg</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="dish-preset">
                    Dish Photo
                  </label>
                  <select
                    id="dish-preset"
                    value={PHOTO_PRESETS.some((p) => p.value === dishImageUrl) ? dishImageUrl : 'custom'}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') setDishImageUrl(e.target.value);
                    }}
                    className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                  >
                    {PHOTO_PRESETS.map((p) => (
                      <option key={p.label} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                    <option value="custom">Custom URL</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="dish-url">
                  Image URL (Optional)
                </label>
                <input
                  id="dish-url"
                  type="text"
                  value={dishImageUrl}
                  onChange={(e) => setDishImageUrl(e.target.value)}
                  placeholder="https://... or /src/assets/images/..."
                  className="w-full rounded-lg border border-[#F0DEC4] bg-[#FFFDF7] px-3.5 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-sm text-[#1F2421]">
                  <input
                    type="checkbox"
                    checked={dishAvailable}
                    onChange={(e) => setDishAvailable(e.target.checked)}
                    className="h-4 w-4 accent-[#15803D]"
                  />
                  <span>Available on Menu</span>
                </label>

                <label className="inline-flex items-center gap-2 text-sm text-[#1F2421]">
                  <input
                    type="checkbox"
                    checked={dishPopular}
                    onChange={(e) => setDishPopular(e.target.checked)}
                    className="h-4 w-4 accent-[#E85D04]"
                  />
                  <span>Mark as Popular Dish</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDishForm(false)}
                  className="rounded-lg border border-[#F0DEC4] px-4 py-2 text-sm font-medium text-[#5A625C] hover:bg-[#FFF8EE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#E85D04] px-5 py-2 text-sm font-semibold text-white hover:bg-[#C84B00]"
                >
                  {editingItem ? 'Save Changes' : 'Add Dish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
