import {
  ArrowRight,
  CalendarClock,
  Check,
  Clock,
  Mail,
  MapPin,
  Minus,
  Phone,
  Plus,
  Search,
} from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutView } from './components/CheckoutView';
import { DishVisual } from './components/DishVisual';
import { Navbar } from './components/Navbar';
import { PreOrderWorkspace } from './components/PreOrderWorkspace';
import { RestaurantMap } from './components/RestaurantMap';
import { VegBadge } from './components/VegBadge';
import type { AppView, CartItem, Category, MenuItem } from './types';
import { getCategoryPalette } from './utils/categoryTheme';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('storefront');
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loadingMenu, setLoadingMenu] = useState(true);

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  // Contact form
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSending, setContactSending] = useState(false);
  const [contactSuccess, setContactSuccess] = useState(false);
  const [contactError, setContactError] = useState('');

  const loadMenu = useCallback(async () => {
    setLoadingMenu(true);
    try {
      const res = await fetch('/api/menu');
      if (!res.ok) return;
      const data = (await res.json()) as { categories: Category[]; items: MenuItem[] };
      setCategories(data.categories || []);
      setMenuItems(data.items || []);
    } finally {
      setLoadingMenu(false);
    }
  }, []);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const navigateToSection = (sectionId: string) => {
    setActiveView('storefront');
    requestAnimationFrame(() => {
      setTimeout(() => {
        const target = document.getElementById(sectionId);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth' });
        }
      }, 40);
    });
  };

  const openPreOrder = () => {
    setActiveView('preorder');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItem.id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.menuItem.id === item.id ? { ...c, quantity: Math.min(25, c.quantity + 1) } : c
        );
      }
      return [...prev, { menuItem: item, quantity: 1 }];
    });
  };

  const updateCartQuantity = (menuItemId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.menuItem.id === menuItemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const removeFromCart = (menuItemId: number) => {
    setCart((prev) => prev.filter((c) => c.menuItem.id !== menuItemId));
  };

  const getCartQuantity = (id: number) => cart.find((c) => c.menuItem.id === id)?.quantity || 0;
  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  const popularDishes = useMemo(
    () => menuItems.filter((m) => m.is_popular === 1 && m.is_available === 1).slice(0, 4),
    [menuItems]
  );

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [menuItems, selectedCategory, searchQuery]);

  const handleContactSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setContactError('');
    setContactSuccess(false);
    setContactSending(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          phone: contactPhone,
          message: contactMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send message.');
      setContactSuccess(true);
      setContactName('');
      setContactEmail('');
      setContactPhone('');
      setContactMessage('');
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setContactSending(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen overflow-x-clip bg-white text-[#1F2421]">
      <Navbar
        activeView={activeView}
        cartCount={totalCartItems}
        onNavigateSection={navigateToSection}
        onOpenPreOrder={openPreOrder}
        onOpenCart={() => setCartOpen(true)}
      />

      {activeView === 'admin' ? (
        <main>
          <AdminDashboard
            onBackToStore={() => setActiveView('storefront')}
            onMenuUpdated={loadMenu}
          />
        </main>
      ) : activeView === 'checkout' ? (
        <main>
          <CheckoutView
            items={cart}
            onBackToMenu={() => setActiveView('storefront')}
            onOrderComplete={() => setCart([])}
          />
        </main>
      ) : activeView === 'preorder' ? (
        <main>
          <PreOrderWorkspace
            categories={categories}
            menuItems={menuItems}
            loadingMenu={loadingMenu}
            onBackToStore={() => setActiveView('storefront')}
          />
        </main>
      ) : (
        <main>
          {/* 1. Centered South Indian Food-Framed Hero */}
          <section
            id="home"
            className="relative overflow-hidden border-b border-[#F3E6D3] bg-white"
          >
            <div className="relative h-[min(calc(100svh-71px),177.78vw)] min-h-[520px] w-full md:h-[min(calc(100vh-71px),56.25vw)] md:min-h-[480px]">
              {/* Mobile Vertical South Indian Food Framing */}
              <img
                src="/assets/aistudio/Gemini_Generated_Image_tr97ohtr97ohtr97_2d7cc85c.png"
                alt="South Indian dishes including ghee masala dosa, idli, pongal, poori, lemon rice, medu vada, and parotta"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center md:hidden"
              />

              {/* Desktop Full-Screen Edge-to-Edge South Indian Food Framing */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 hidden w-1/2 overflow-hidden md:block"
              >
                <img
                  src="/assets/aistudio/f605961d-0e75-47e2-8c71-c0f6cd18bd65_40fac375.png"
                  alt="South Indian dishes including ghee masala dosa, pongal, lemon rice, and parotta"
                  className="absolute top-0 left-0 h-full w-auto max-w-none"
                  style={{ clipPath: 'inset(0 50% 0 0)' }}
                />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 overflow-hidden md:block"
              >
                <img
                  src="/assets/aistudio/f605961d-0e75-47e2-8c71-c0f6cd18bd65_40fac375.png"
                  alt=""
                  className="absolute top-0 right-0 h-full w-auto max-w-none"
                  style={{ clipPath: 'inset(0 0 0 50%)' }}
                />
              </div>

              {/* Centered Hero Copy */}
              <div className="relative z-10 flex h-full items-center justify-center px-[21%] py-14 sm:px-[22%] md:px-[18%] md:py-8">
                <div className="mx-auto max-w-[235px] text-center sm:max-w-md lg:max-w-lg">
                  <h1 className="flex flex-wrap items-center justify-center gap-x-[0.26em] font-display text-[26px] leading-[1.18] font-semibold tracking-tight text-[#1F2421] sm:text-4xl lg:text-5xl">
                    {['Namma', 'Ooru', 'Suvai'].map((word, idx) => (
                      <motion.span
                        key={word}
                        initial={{ opacity: 0, y: 16, filter: 'blur(4px)' }}
                        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                        transition={{
                          duration: 0.45,
                          delay: 0.08 + idx * 0.14,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="inline-block"
                      >
                        {word}
                      </motion.span>
                    ))}
                  </h1>

                  <p
                    lang="ta"
                    style={{ fontFamily: '"Noto Sans Tamil", var(--font-sans)' }}
                    className="mt-2 flex flex-wrap items-center justify-center gap-x-[0.3em] text-base font-semibold text-[#E85D04] sm:mt-3 sm:text-xl lg:text-2xl"
                  >
                    {['நம்ம', 'ஊரு', 'சுவை'].map((word, idx) => (
                      <motion.span
                        key={word}
                        initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }}
                        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                        transition={{
                          duration: 0.45,
                          delay: 0.54 + idx * 0.14,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="inline-block"
                      >
                        {word}
                      </motion.span>
                    ))}
                  </p>

                  <p className="mx-auto mt-2 flex flex-wrap items-center justify-center gap-x-[0.28em] text-xs font-medium leading-relaxed text-[#5A625C] sm:mt-3 sm:text-base">
                    {['Freshly', 'Made.', 'Traditionally', 'Loved.'].map((word, idx) => (
                      <motion.span
                        key={word}
                        initial={{ opacity: 0, y: 12, filter: 'blur(3px)' }}
                        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                        transition={{
                          duration: 0.42,
                          delay: 1.0 + idx * 0.12,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="inline-block"
                      >
                        {word}
                      </motion.span>
                    ))}
                  </p>

                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.45,
                      delay: 1.5,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:mt-6 sm:gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => navigateToSection('menu')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#E85D04] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#C84B00] sm:min-h-[44px] sm:px-5 sm:text-sm"
                    >
                      <span>Explore Menu</span>
                      <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (cart.length > 0) {
                          setCartOpen(true);
                        } else {
                          navigateToSection('menu');
                        }
                      }}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[#F0DEC4] bg-white px-3.5 py-2 text-xs font-semibold text-[#1F2421] transition-colors hover:border-[#E85D04] hover:text-[#C2410C] sm:min-h-[44px] sm:px-5 sm:text-sm"
                    >
                      Order Now
                    </button>

                    <button
                      type="button"
                      onClick={openPreOrder}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#ECFDF3] px-3.5 py-2 text-xs font-semibold text-[#15803D] transition-colors hover:bg-[#15803D] hover:text-white sm:min-h-[44px] sm:px-5 sm:text-sm"
                    >
                      <CalendarClock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      <span>Pre-Order</span>
                    </button>
                  </motion.div>
                </div>
              </div>
            </div>
          </section>

          {/* Popular Dishes */}
          {popularDishes.length > 0 && (
            <section className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-[#D97706] uppercase">
                    Favorites
                  </p>
                  <h2 className="mt-0.5 font-display text-2xl font-medium text-[#1F2421] sm:text-3xl">
                    Popular Dishes
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToSection('menu')}
                  className="text-xs font-semibold text-[#E85D04] hover:underline sm:text-sm"
                >
                  Full Menu →
                </button>
              </div>

              <div className="mt-4 flex snap-x gap-3.5 overflow-x-auto pb-2 sm:mt-5 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:pb-0 lg:grid-cols-4">
                {popularDishes.map((dish, idx) => {
                  const qty = getCartQuantity(dish.id);
                  const palette = getCategoryPalette(dish.category);
                  return (
                    <motion.article
                      key={dish.id}
                      initial={{ opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.15 }}
                      transition={{
                        duration: 0.4,
                        delay: idx * 0.06,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      whileHover={{ y: -5 }}
                      className={`group flex w-[215px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border bg-white transition-shadow duration-300 hover:shadow-lg hover:shadow-[#E85D04]/10 sm:w-auto ${palette.border}`}
                    >
                      <DishVisual
                        src={dish.image_url}
                        alt={dish.name}
                        category={dish.category}
                        className="aspect-[4/3] w-full"
                      />
                      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
                        <div className="flex items-center justify-between gap-2">
                          <VegBadge type={dish.dietary_type} />
                          <span className={`text-xs font-semibold ${palette.text}`}>
                            {dish.category}
                          </span>
                        </div>
                        <h3 className="mt-1.5 font-display text-base font-medium text-[#1F2421] sm:text-lg">
                          {dish.name}
                        </h3>
                        <div className="mt-3 flex items-center justify-between border-t border-[#FFF4E6] pt-2.5">
                          <span className="text-sm font-semibold tabular-nums text-[#1F2421] sm:text-base">
                            ₹{dish.price}
                          </span>
                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => addToCart(dish)}
                              className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#FFD8A8] bg-[#FFF4E6] px-3 py-1 text-xs font-semibold text-[#C2410C] transition-colors hover:bg-[#E85D04] hover:text-white"
                            >
                              Add
                            </button>
                          ) : (
                            <div className="inline-flex items-center rounded-lg border border-[#E85D04] bg-[#FFF4E6]">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(dish.id, -1)}
                                aria-label={`Decrease ${dish.name}`}
                                className="inline-flex h-8 w-7 items-center justify-center text-[#C2410C] hover:bg-[#FFEDD5]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-5 text-center text-xs font-semibold tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(dish.id, 1)}
                                aria-label={`Increase ${dish.name}`}
                                className="inline-flex h-8 w-7 items-center justify-center text-[#C2410C] hover:bg-[#FFEDD5]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2. Menu Section */}
          <section id="menu" className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
            <div className="flex flex-col gap-3 border-b border-[#F3DFC1] pb-4 md:flex-row md:items-end md:justify-between md:pb-5">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#15803D] uppercase">
                  South Indian Kitchen
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-medium text-[#1F2421] sm:text-3xl">
                  Our Menu
                </h2>
              </div>

              <div className="relative w-full md:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#E85D04]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dosa, idli, biryani..."
                  aria-label="Search dishes"
                  className="w-full rounded-lg border border-[#FFD8A8] bg-white py-2 pr-4 pl-10 text-sm text-[#1F2421] focus:border-[#E85D04] focus:outline-none sm:py-2.5"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
                {['All', ...categories.map((c) => c.name)].map((cat) => {
                  const active = selectedCategory === cat;
                  const palette = getCategoryPalette(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`min-h-[36px] rounded-lg border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors sm:text-sm ${
                        active ? palette.activeBtn : palette.idleBtn
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={openPreOrder}
                className="inline-flex items-center gap-1.5 self-start text-xs font-semibold text-[#15803D] hover:underline sm:self-auto"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Schedule pickup pre-order →</span>
              </button>
            </div>

            {loadingMenu ? (
              <div className="py-10 text-center text-sm text-[#5A625C]">Loading menu...</div>
            ) : filteredMenu.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-[#F0DEC4] bg-white p-8 text-center text-sm text-[#5A625C]">
                No dishes matched your search or selected category.
              </div>
            ) : (
              <div className="mt-5 grid gap-3 sm:mt-6 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
                {filteredMenu.map((dish, idx) => {
                  const qty = getCartQuantity(dish.id);
                  const unavailable = dish.is_available !== 1;
                  const palette = getCategoryPalette(dish.category);
                  return (
                    <motion.article
                      key={`${selectedCategory}-${dish.id}`}
                      initial={{ opacity: 0, y: 16, scale: 0.98 }}
                      whileInView={{ opacity: 1, y: 0, scale: 1 }}
                      viewport={{ once: true, amount: 0.1 }}
                      transition={{
                        duration: 0.35,
                        delay: Math.min(idx, 6) * 0.045,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      whileHover={{ y: -5 }}
                      className={`group flex flex-row items-center gap-3 overflow-hidden rounded-xl border bg-white p-3 transition-shadow duration-300 hover:shadow-lg hover:shadow-[#E85D04]/10 sm:flex-col sm:items-stretch sm:gap-0 sm:rounded-2xl sm:p-0 ${palette.border}`}
                    >
                      <DishVisual
                        src={dish.image_url}
                        alt={dish.name}
                        category={dish.category}
                        className="h-20 w-20 shrink-0 rounded-lg sm:aspect-[4/3] sm:h-auto sm:w-full sm:rounded-none"
                      />
                      <div className="flex min-w-0 flex-1 flex-col sm:p-4">
                        <div className="flex items-center justify-between gap-2">
                          <VegBadge type={dish.dietary_type} />
                          <span className={`text-[11px] font-semibold sm:text-xs ${palette.text}`}>
                            {dish.category}
                          </span>
                        </div>
                        <h3 className="mt-1 truncate font-display text-base font-medium text-[#1F2421] sm:mt-1.5 sm:whitespace-normal sm:text-lg">
                          {dish.name}
                        </h3>
                        <p className="mt-0.5 line-clamp-1 text-xs text-[#5A625C] sm:mt-1 sm:text-sm">
                          {dish.description}
                        </p>

                        <div className="mt-2.5 flex items-center justify-between sm:mt-4 sm:border-t sm:border-[#FFF4E6] sm:pt-3">
                          <span className="text-sm font-semibold tabular-nums text-[#1F2421] sm:text-base">
                            ₹{dish.price}
                          </span>

                          {unavailable ? (
                            <span className="text-xs font-medium text-[#5A625C]">Unavailable</span>
                          ) : qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => addToCart(dish)}
                              className="inline-flex min-h-[34px] items-center justify-center rounded-lg bg-[#E85D04] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#C84B00]"
                            >
                              Add to Cart
                            </button>
                          ) : (
                            <div className="inline-flex items-center rounded-lg border border-[#E85D04] bg-[#FFF4E6]">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(dish.id, -1)}
                                aria-label={`Decrease ${dish.name}`}
                                className="inline-flex h-8 w-8 items-center justify-center text-[#C2410C] hover:bg-[#FFEDD5]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-6 text-center text-xs font-semibold tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(dish.id, 1)}
                                aria-label={`Increase ${dish.name}`}
                                className="inline-flex h-8 w-8 items-center justify-center text-[#C2410C] hover:bg-[#FFEDD5]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. About Us */}
          <section id="about" className="border-y border-[#F3E6D3] bg-[#FFFBF4] py-8 sm:py-11">
            <div className="mx-auto grid max-w-6xl items-center gap-6 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ y: -4 }}
                className="lg:col-span-6"
              >
                <div className="group overflow-hidden rounded-2xl border border-[#F3E6D3] bg-white shadow-xs transition-shadow duration-300 hover:shadow-lg hover:shadow-[#E85D04]/10">
                  <img
                    src="/assets/aistudio/12542161e0c9b5858ee3399e3c14e08c_4e7b1a23.jpg"
                    alt="Banyan Table restaurant dining room in Mylapore, Chennai"
                    className="h-52 w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03] sm:aspect-[4/3] sm:h-auto"
                  />
                </div>
              </motion.div>

              <div className="lg:col-span-6">
                <p className="text-xs font-semibold tracking-wider text-[#E85D04] uppercase">
                  About Us
                </p>
                <h2 className="mt-1 font-display text-2xl font-medium text-[#1F2421] sm:text-3xl">
                  South Indian kitchen in Mylapore
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#5A625C]">
                  We grind dosa and idli batters fresh every morning, temper with cold-pressed gingelly oil and curry leaves, and pack meals neatly for delivery or 15-minute pickup.
                </p>
              </div>
            </div>
          </section>

          {/* 4. Contact */}
          <section id="contact" className="bg-white py-8 sm:py-11">
            <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
              <p className="text-xs font-semibold tracking-wider text-[#E85D04] uppercase">
                Visit &amp; Contact
              </p>
              <h2 className="mt-0.5 font-display text-2xl font-medium text-[#1F2421] sm:text-3xl">
                Contact Us
              </h2>

              <div className="mt-5 grid gap-5 lg:grid-cols-12 lg:gap-8">
                <div className="space-y-4 lg:col-span-6">
                  <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                    whileHover={{ y: -3 }}
                    className="grid grid-cols-2 gap-3 rounded-2xl border border-[#F3E6D3] bg-[#FFFBF4] p-4 transition-shadow duration-300 hover:shadow-md hover:shadow-[#E85D04]/10 sm:gap-4 sm:p-5"
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#E85D04]" />
                      <div className="min-w-0 flex-1 text-xs sm:text-sm">
                        <p className="font-semibold text-[#1F2421]">Address</p>
                        <p className="mt-0.5 text-[#5A625C]">18 Sannidhi St, Mylapore, Chennai</p>
                      </div>
                    </div>

                    <div className="flex min-w-0 items-start gap-2">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                      <div className="min-w-0 flex-1 text-xs sm:text-sm">
                        <p className="font-semibold text-[#1F2421]">Hours</p>
                        <p className="mt-0.5 text-[#5A625C]">7:30 AM – 10:30 PM</p>
                      </div>
                    </div>

                    <div className="flex min-w-0 items-start gap-2">
                      <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                      <div className="min-w-0 flex-1 text-xs sm:text-sm">
                        <p className="font-semibold text-[#1F2421]">Phone</p>
                        <p className="mt-0.5 tabular-nums text-[#5A625C]">+91 44 2464 8120</p>
                      </div>
                    </div>

                    <div className="flex min-w-0 items-start gap-2">
                      <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                      <div className="min-w-0 flex-1 text-xs sm:text-sm">
                        <p className="font-semibold text-[#1F2421]">Email</p>
                        <p className="mt-0.5 truncate text-[#5A625C]">hello@banyantable.in</p>
                      </div>
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.42, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                    whileHover={{ y: -3 }}
                    className="rounded-2xl transition-shadow duration-300 hover:shadow-md hover:shadow-[#E85D04]/10"
                  >
                    <RestaurantMap />
                  </motion.div>
                </div>

                <motion.form
                  onSubmit={handleContactSubmit}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.42, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
                  whileHover={{ y: -3 }}
                  className="rounded-2xl border border-[#F3E6D3] bg-[#FFFBF4] p-5 transition-shadow duration-300 hover:shadow-md hover:shadow-[#E85D04]/10 sm:p-6 lg:col-span-6"
                >
                  <h3 className="font-display text-xl font-medium text-[#1F2421]">
                    Send a Message
                  </h3>

                  {contactSuccess && (
                    <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-xs text-[#166534] sm:text-sm">
                      <Check className="h-4 w-4" />
                      <span>Thank you! Your message has been received.</span>
                    </div>
                  )}

                  {contactError && (
                    <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 sm:text-sm">
                      {contactError}
                    </div>
                  )}

                  <div className="mt-4 space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="c-name">
                        Name
                      </label>
                      <input
                        id="c-name"
                        type="text"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        className="w-full rounded-lg border border-[#EADBC4] bg-white px-3 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="c-email">
                          Email
                        </label>
                        <input
                          id="c-email"
                          type="email"
                          required
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          className="w-full rounded-lg border border-[#EADBC4] bg-white px-3 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="c-phone">
                          Phone (Optional)
                        </label>
                        <input
                          id="c-phone"
                          type="tel"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          className="w-full rounded-lg border border-[#EADBC4] bg-white px-3 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#5A625C]" htmlFor="c-msg">
                        Message
                      </label>
                      <textarea
                        id="c-msg"
                        rows={3}
                        required
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        className="w-full rounded-lg border border-[#EADBC4] bg-white px-3 py-2 text-sm text-[#1F2421] focus:border-[#E85D04] focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={contactSending}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#E85D04] px-6 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#C84B00] disabled:opacity-60"
                    >
                      {contactSending ? 'Sending...' : 'Send Message'}
                    </button>
                  </div>
                </motion.form>
              </div>
            </div>
          </section>
        </main>
      )}

      <footer className="border-t border-[#F3E6D3] bg-[#FFFBF4]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-[#5A625C] sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-semibold text-[#E85D04]">Banyan Table</span>
            <span className="hidden sm:inline">· Mylapore, Chennai</span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={openPreOrder}
              className="font-semibold text-[#15803D] hover:underline"
            >
              Pre-Order Pickup
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('admin');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="font-semibold text-[#1F2421] hover:text-[#E85D04] hover:underline"
            >
              Admin Dashboard
            </button>
          </div>
        </div>
      </footer>

      <CartDrawer
        isOpen={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={updateCartQuantity}
        onRemoveItem={removeFromCart}
        onCheckout={() => {
          setCartOpen(false);
          setActiveView('checkout');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
    </MotionConfig>
  );
}
