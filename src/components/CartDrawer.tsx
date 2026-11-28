import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { CartItem } from '../types';
import { DishVisual } from './DishVisual';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (menuItemId: number, delta: number) => void;
  onRemoveItem: (menuItemId: number) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  isOpen,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
}: CartDrawerProps) {
  const subtotal = items.reduce((sum, item) => sum + item.menuItem.price * item.quantity, 0);
  const deliveryFee = items.length === 0 ? 0 : subtotal >= 600 ? 0 : 45;
  const tax = Math.round(subtotal * 0.05);
  const total = subtotal + deliveryFee + tax;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Cart"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-[#1F2421]/35"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#F3E6D3] bg-[#FFFBF4] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[#E85D04]" />
                <h2 className="font-display text-xl font-semibold text-[#1F2421]">Your Order</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close cart"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#5A625C] hover:bg-white hover:text-[#1F2421]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FFF4E6] text-[#E85D04]">
                    <ShoppingBag className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-medium text-[#1F2421]">
                    Your cart is empty
                  </h3>
                  <p className="mt-1.5 max-w-xs text-sm text-[#5A625C]">
                    Browse our South Indian menu to add dishes for doorstep delivery.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {items.map(({ menuItem, quantity }) => (
                    <div
                      key={menuItem.id}
                      className="flex items-start gap-3.5 rounded-xl border border-[#F0DEC4] bg-white p-3.5"
                    >
                      <DishVisual
                        src={menuItem.image_url}
                        alt={menuItem.name}
                        category={menuItem.category}
                        className="h-16 w-16 shrink-0 rounded-lg border border-[#F0DEC4]"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-sans text-sm font-semibold text-[#1F2421]">
                            {menuItem.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(menuItem.id)}
                            aria-label={`Remove ${menuItem.name}`}
                            className="text-[#5A625C] hover:text-[#BE123C]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-xs text-[#5A625C] tabular-nums">
                          ₹{menuItem.price} each
                        </p>

                        <div className="mt-2.5 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-lg border border-[#FFD8A8] bg-[#FFF8EE]">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(menuItem.id, -1)}
                              aria-label={`Decrease quantity of ${menuItem.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center text-[#1F2421] hover:bg-[#FFEDD5]"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-7 text-center text-xs font-semibold tabular-nums text-[#1F2421]">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(menuItem.id, 1)}
                              aria-label={`Increase quantity of ${menuItem.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center text-[#1F2421] hover:bg-[#FFEDD5]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <span className="text-sm font-semibold tabular-nums text-[#1F2421]">
                            ₹{menuItem.price * quantity}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div className="border-t border-[#F3DFC1] bg-white px-6 py-5">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between text-[#5A625C]">
                    <span>Subtotal</span>
                    <span className="tabular-nums text-[#1F2421]">₹{subtotal}</span>
                  </div>
                  <div className="flex justify-between text-[#5A625C]">
                    <span>Delivery Fee {subtotal >= 600 ? '(Free above ₹600)' : ''}</span>
                    <span className="tabular-nums font-medium text-[#15803D]">
                      {deliveryFee === 0 ? 'Free' : `₹${deliveryFee}`}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#5A625C]">
                    <span>GST (5%)</span>
                    <span className="tabular-nums text-[#1F2421]">₹{tax}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#F3DFC1] pt-2.5 text-base font-semibold text-[#1F2421]">
                    <span>Total</span>
                    <span className="tabular-nums text-[#E85D04]">₹{total}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onCheckout}
                  className="mt-4 flex min-h-[46px] w-full items-center justify-center rounded-lg bg-[#E85D04] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#C84B00]"
                >
                  Proceed to Checkout
                </button>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
