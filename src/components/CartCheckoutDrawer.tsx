import { useEffect, useState } from 'react';
import { CheckCircle2, Minus, Plus, Trash2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { placeMarketplaceOrder, saveUserPrivateInfo } from '../lib/marketplaceService';
import {
  SCHEMA_LIMITS,
  type CartItem,
  type MarketplaceSettings,
  type Order,
  type PaymentMethod,
  type Product,
  type UserPrivateInfo,
} from '../types';
import { ProductImage } from './ProductImage';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  user: User | null;
  privateInfo: UserPrivateInfo | null;
  cartItems: CartItem[];
  products: Product[];
  settings: MarketplaceSettings;
  isLiveCatalog: boolean;
  onClose: () => void;
  onUpdateQty: (productId: string, qty: number) => void;
  onRemoveItem: (productId: string) => void;
  onSignIn: () => void;
  onOrderSuccess: (orders: Order[]) => void;
  onViewOrders: () => void;
}

export function CartCheckoutDrawer({
  isOpen,
  user,
  privateInfo,
  cartItems,
  products,
  settings,
  isLiveCatalog,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onSignIn,
  onOrderSuccess,
  onViewOrders,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'receipt'>('cart');
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [placedOrders, setPlacedOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (user && !buyerName) {
      setBuyerName(user.displayName || '');
    }
    if (privateInfo) {
      if (privateInfo.phone && !buyerPhone) setBuyerPhone(privateInfo.phone);
      if (privateInfo.address && !shippingAddress) setShippingAddress(privateInfo.address);
      if (privateInfo.city && !shippingCity) setShippingCity(privateInfo.city);
      if (privateInfo.postalCode && !postalCode) setPostalCode(privateInfo.postalCode);
    }
  }, [user, privateInfo, buyerName, buyerPhone, shippingAddress, shippingCity, postalCode]);

  if (!isOpen) return null;

  const subtotal = cartItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const sellerCount = new Set(cartItems.map((i) => i.sellerId)).size;
  const qualifiesFreeShipping = subtotal >= settings.freeShippingThreshold;
  const estimatedShipping =
    cartItems.length === 0 ? 0 : qualifiesFreeShipping ? 0 : settings.flatShippingFee * Math.max(1, sellerCount);
  const grandTotal = subtotal + estimatedShipping;
  const remainingForFree = Math.max(0, settings.freeShippingThreshold - subtotal);

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onSignIn();
      return;
    }
    if (!isLiveCatalog) {
      setErrorMsg('Please initialize the Firestore catalog from Owner Console before placing live orders.');
      return;
    }
    if (
      buyerName.trim().length < 2 ||
      buyerPhone.trim().length < 6 ||
      shippingAddress.trim().length < 5 ||
      shippingCity.trim().length < 2 ||
      postalCode.trim().length < 2
    ) {
      setErrorMsg('Please fill out all shipping contact fields.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const productsMap = new Map(products.map((p) => [p.id, p]));
      const orders = await placeMarketplaceOrder({
        buyer: user,
        cartItems,
        productsMap,
        settings,
        shipping: {
          buyerName,
          buyerPhone,
          shippingAddress,
          shippingCity,
          postalCode,
          paymentMethod,
        },
      });
      void saveUserPrivateInfo(user.uid, {
        email: user.email || privateInfo?.email || 'member@karto.app',
        phone: buyerPhone,
        address: shippingAddress,
        city: shippingCity,
        postalCode,
      }).catch(console.error);
      setPlacedOrders(orders);
      setStep('receipt');
      onOrderSuccess(orders);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag and Checkout"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#E6E4DD]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E4DD]">
          <div>
            <h2 className="text-base font-semibold text-[#141413]">
              {step === 'cart' && `Shopping Cart (${cartItems.reduce((s, i) => s + i.quantity, 0)})`}
              {step === 'checkout' && 'Delivery & Payment'}
              {step === 'receipt' && 'Order Confirmed'}
            </h2>
            {step === 'cart' && cartItems.length > 0 && (
              <p className="text-xs text-[#6B6A66] tabular-nums">
                {qualifiesFreeShipping
                  ? 'Free standard delivery unlocked'
                  : `Add $${remainingForFree.toFixed(2)} more for free delivery`}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              if (step === 'receipt') setStep('cart');
              onClose();
            }}
            aria-label="Close shopping cart"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#575652] hover:bg-[#F2F1EC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* STEP 1: CART */}
        {step === 'cart' && (
          <>
            <div className="flex-1 overflow-y-auto p-6">
              {cartItems.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-sm font-medium text-[#141413] mb-1">Your cart is empty</p>
                  <p className="text-xs text-[#6B6A66] mb-6">
                    Explore verified independent sellers across audio, workspace, and homeware.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A]"
                  >
                    Continue Shopping
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[#E6E4DD]">
                  {cartItems.map((item) => (
                    <li key={item.productId} className="py-4 first:pt-0 flex gap-4">
                      <div className="w-20 shrink-0">
                        <ProductImage
                          src={item.imageUrl}
                          alt={item.title}
                          aspectClass="aspect-[4/3]"
                          className="rounded-lg border border-[#E6E4DD]"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] text-[#6B6A66] truncate">{item.sellerName}</p>
                        <h3 className="text-sm font-medium text-[#141413] line-clamp-1">
                          {item.title}
                        </h3>
                        <p className="text-xs font-mono text-[#141413] mt-1 tabular-nums">
                          ${(item.price * item.quantity).toFixed(2)}
                        </p>
                        <div className="flex items-center justify-between mt-2.5">
                          <div className="inline-flex items-center border border-[#E6E4DD] rounded-md bg-[#F9F9F7]">
                            <button
                              type="button"
                              onClick={() =>
                                item.quantity <= 1
                                  ? onRemoveItem(item.productId)
                                  : onUpdateQty(item.productId, item.quantity - 1)
                              }
                              aria-label="Decrease quantity"
                              className="w-7 h-7 flex items-center justify-center text-[#141413]"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-7 text-center text-xs font-mono tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.productId, item.quantity + 1)}
                              aria-label="Increase quantity"
                              className="w-7 h-7 flex items-center justify-center text-[#141413]"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.productId)}
                            aria-label={`Remove ${item.title}`}
                            className="p-1.5 text-[#787772] hover:text-[#DC2626] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="border-t border-[#E6E4DD] p-6 bg-[#F9F9F7] space-y-3">
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#575652]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">${subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-[#575652]">
                    <span>
                      Shipping ({sellerCount} {sellerCount === 1 ? 'seller' : 'sellers'})
                    </span>
                    <span className="font-mono tabular-nums">
                      {estimatedShipping === 0 ? 'Free' : `$${estimatedShipping.toFixed(2)}`}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold text-[#141413] pt-2 border-t border-[#E6E4DD]">
                    <span>Total</span>
                    <span className="font-mono tabular-nums">${grandTotal.toFixed(2)}</span>
                  </div>
                </div>

                {user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setStep('checkout');
                    }}
                    className="w-full py-3 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] transition-colors"
                  >
                    Proceed to Checkout
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="w-full py-3 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] transition-colors"
                  >
                    Sign In with Google to Checkout
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {/* STEP 2: CHECKOUT FORM */}
        {step === 'checkout' && (
          <form onSubmit={handleCheckoutSubmit} className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#141413]">Shipping Verification</p>
                <div>
                  <label className="block text-xs text-[#575652] mb-1">Recipient Full Name</label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Ayesha Khan"
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#575652] mb-1">Phone Number</label>
                  <input
                    type="tel"
                    required
                    maxLength={SCHEMA_LIMITS.PHONE_MAX}
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="+92 300 1234567"
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#575652] mb-1">Street Address</label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.ADDRESS_MAX}
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="House 14-B, Block 4, Clifton"
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#575652] mb-1">City</label>
                    <input
                      type="text"
                      required
                      maxLength={SCHEMA_LIMITS.CITY_MAX}
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      placeholder="Karachi"
                      className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#575652] mb-1">Postal Code</label>
                    <input
                      type="text"
                      required
                      maxLength={SCHEMA_LIMITS.POSTAL_MAX}
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="75600"
                      className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E6E4DD] space-y-2.5">
                <p className="text-xs font-semibold text-[#141413]">Payment Method</p>
                {(
                  [
                    {
                      id: 'cod',
                      label: 'Cash on Delivery (COD)',
                      desc: 'Pay in cash when your parcel arrives at your doorstep.',
                    },
                  ] as const
                ).map((option) => (
                  <label
                    key={option.id}
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      paymentMethod === option.id
                        ? 'border-[#141413] bg-[#F9F9F7]'
                        : 'border-[#E6E4DD] hover:border-[#C9C6BE]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={option.id}
                      checked={paymentMethod === option.id}
                      onChange={() => setPaymentMethod(option.id)}
                      className="mt-0.5 accent-[#141413]"
                    />
                    <div>
                      <p className="text-xs font-semibold text-[#141413]">{option.label}</p>
                      <p className="text-[11px] text-[#6B6A66] mt-0.5">{option.desc}</p>
                    </div>
                  </label>
                ))}
              </div>

              {errorMsg && (
                <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3">
                  {errorMsg}
                </p>
              )}
            </div>

            <div className="border-t border-[#E6E4DD] p-6 bg-[#F9F9F7] space-y-3">
              <div className="flex justify-between text-sm font-semibold text-[#141413]">
                <span>Amount Due</span>
                <span className="font-mono tabular-nums">${grandTotal.toFixed(2)}</span>
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 py-2.5 text-xs font-medium border border-[#D8D5CC] bg-white text-[#141413] rounded-lg hover:bg-[#F2F1EC]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] disabled:opacity-50 transition-colors"
                >
                  {submitting ? 'Confirming Order...' : 'Place Order'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* STEP 3: ORDER CONFIRMATION RECEIPT */}
        {step === 'receipt' && (
          <div className="flex-1 overflow-y-auto p-6 flex flex-col justify-between">
            <div className="space-y-5">
              <div className="pt-2">
                <CheckCircle2 className="w-8 h-8 text-[#15803D] mb-3" />
                <h3 className="text-xl font-semibold text-[#141413]">
                  Order Confirmed — Preparing Shipment
                </h3>
                <p className="text-xs text-[#6B6A66] mt-1">
                  {placedOrders.length === 1
                    ? 'Your order has been routed directly to the independent seller.'
                    : `Split into ${placedOrders.length} seller shipments for faster dispatch.`}
                </p>
              </div>

              <div className="space-y-3">
                {placedOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="border border-[#E6E4DD] rounded-xl p-4 bg-[#F9F9F7] space-y-2 text-xs"
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-mono font-semibold text-[#141413]">
                        #{ord.id.slice(-8).toUpperCase()}
                      </span>
                      <span className="text-[#15803D] font-medium">Placed</span>
                    </div>
                    <p className="text-[#575652]">Seller: {ord.sellerName}</p>
                    <p className="text-[#575652]">
                      Ship to: {ord.shippingAddress}, {ord.shippingCity} {ord.postalCode}
                    </p>
                    <div className="pt-2 border-t border-[#E6E4DD] flex justify-between font-semibold text-[#141413]">
                      <span>Total ({ord.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Demo'})</span>
                      <span className="font-mono tabular-nums">${ord.total.toFixed(2)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setStep('cart');
                  onClose();
                  onViewOrders();
                }}
                className="w-full py-2.5 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A]"
              >
                Track My Orders
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep('cart');
                  onClose();
                }}
                className="w-full py-2.5 text-xs font-medium border border-[#E6E4DD] text-[#3F3E3B] rounded-lg hover:bg-[#F9F9F7]"
              >
                Return to Storefront
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
