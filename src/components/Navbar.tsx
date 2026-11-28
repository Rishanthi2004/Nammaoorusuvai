import { CalendarClock, Menu, ShoppingBag, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import type { AppView } from '../types';

interface NavbarProps {
  activeView: AppView;
  cartCount: number;
  onNavigateSection: (sectionId: string) => void;
  onOpenPreOrder: () => void;
  onOpenCart: () => void;
}

export function Navbar({
  activeView,
  cartCount,
  onNavigateSection,
  onOpenPreOrder,
  onOpenCart,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const sectionLinks = [
    { label: 'Home', id: 'home' },
    { label: 'Menu', id: 'menu' },
    { label: 'About', id: 'about' },
    { label: 'Contact', id: 'contact' },
  ];

  const handleLinkClick = (id: string) => {
    setMobileOpen(false);
    onNavigateSection(id);
  };

  const handlePreOrderClick = () => {
    setMobileOpen(false);
    onOpenPreOrder();
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#F3E6D3] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3.5 lg:px-8">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('home');
          }}
          className="flex min-w-0 items-center gap-2 text-[#1F2421] transition-opacity hover:opacity-85 sm:gap-2.5"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#E85D04] to-[#F59E0B] font-display text-base font-semibold text-white shadow-xs sm:h-9 sm:w-9 sm:text-lg">
            K
          </span>
          <span className="truncate font-display text-lg font-semibold tracking-tight sm:text-xl">
            Kaveri Kitchen
          </span>
        </a>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-6 md:flex" aria-label="Primary">
          {sectionLinks.slice(0, 2).map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick(item.id);
              }}
              className="text-sm font-medium text-[#464F49] whitespace-nowrap shrink-0 transition-colors hover:text-[#E85D04]"
            >
              {item.label}
            </a>
          ))}

          <button
            type="button"
            onClick={handlePreOrderClick}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
              activeView === 'preorder'
                ? 'bg-[#15803D] text-white'
                : 'border border-[#BBF7D0] bg-[#ECFDF3] text-[#15803D] hover:bg-[#15803D] hover:text-white'
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5 shrink-0" />
            <span>Pre-Order</span>
          </button>

          {sectionLinks.slice(2).map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={(e) => {
                e.preventDefault();
                handleLinkClick(item.id);
              }}
              className="text-sm font-medium text-[#464F49] whitespace-nowrap shrink-0 transition-colors hover:text-[#E85D04]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#FFD8A8] bg-[#FFF4E6] px-2.5 py-1.5 text-xs font-semibold text-[#C2410C] whitespace-nowrap shrink-0 transition-colors hover:bg-[#E85D04] hover:text-white sm:min-h-[42px] sm:gap-2 sm:px-4 sm:py-2 sm:text-sm"
          >
            <ShoppingBag className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>Cart</span>
            <span className="tabular-nums">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#F0DEC4] bg-white text-[#1F2421] sm:h-10 sm:w-10 md:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Nav */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            aria-label="Mobile Navigation"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="border-t border-[#F3E6D3] bg-white px-4 py-4 md:hidden"
          >
            <div className="flex flex-col gap-1">
              {sectionLinks.slice(0, 2).map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick(item.id);
                  }}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#1F2421] hover:bg-[#FFF4E6]"
                >
                  {item.label}
                </a>
              ))}
              <button
                type="button"
                onClick={handlePreOrderClick}
                className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold ${
                  activeView === 'preorder'
                    ? 'bg-[#15803D] text-white'
                    : 'bg-[#ECFDF3] text-[#15803D]'
                }`}
              >
                <CalendarClock className="h-4 w-4" />
                <span>Pre-Order Pickup</span>
              </button>
              {sectionLinks.slice(2).map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleLinkClick(item.id);
                  }}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#1F2421] hover:bg-[#FFF4E6]"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
