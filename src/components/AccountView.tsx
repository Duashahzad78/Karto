import { useEffect, useState } from 'react';
import { LogOut, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import { saveUserPrivateInfo } from '../lib/marketplaceService';
import {
  SCHEMA_LIMITS,
  type Product,
  type Seller,
  type UserPrivateInfo,
  type UserProfile,
  type WishlistItem,
} from '../types';
import { ProductImage } from './ProductImage';

interface AccountViewProps {
  user: User | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  isOwner: boolean;
  sellerRecord: Seller | null;
  wishlist: WishlistItem[];
  products: Product[];
  onSignIn: () => void;
  onSignOut: () => void;
  onPrivateInfoSaved: () => void;
  onRemoveWishlist: (product: Product) => void;
  onMoveWishlistToCart: (product: Product) => void;
  onNavigate: (view: 'seller' | 'owner' | 'orders') => void;
}

export function AccountView({
  user,
  profile,
  privateInfo,
  isOwner,
  sellerRecord,
  wishlist,
  products,
  onSignIn,
  onSignOut,
  onPrivateInfoSaved,
  onRemoveWishlist,
  onMoveWishlistToCart,
  onNavigate,
}: AccountViewProps) {
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (privateInfo) {
      setPhone(privateInfo.phone || '');
      setAddress(privateInfo.address || '');
      setCity(privateInfo.city || '');
      setPostalCode(privateInfo.postalCode || '');
    }
  }, [privateInfo]);

  if (!user) {
    return (
      <section className="max-w-2xl mx-auto px-6 py-16 text-center">
        <h1 className="text-2xl font-semibold text-[#141413] mb-2">Your Karto Account</h1>
        <p className="text-sm text-[#575652] mb-6">
          Sign in with Google to sync your cart, wishlist, shipping profile, and unlock Seller or
          Owner dashboards.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A]"
        >
          Continue with Google
        </button>
      </section>
    );
  }

  async function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      await saveUserPrivateInfo(user.uid, {
        email: user.email || 'member@karto.app',
        phone,
        address,
        city,
        postalCode,
      });
      setSavedMsg('Shipping profile saved securely.');
      onPrivateInfoSaved();
    } finally {
      setSaving(false);
    }
  }

  const productLookup = new Map(products.map((p) => [p.id, p]));
  const roleLabel = isOwner
    ? 'Platform Owner'
    : sellerRecord?.status === 'approved'
      ? 'Approved Seller & Customer'
      : sellerRecord?.status === 'pending'
        ? 'Seller Applicant & Customer'
        : profile?.role === 'seller'
          ? 'Seller'
          : 'Customer';

  return (
    <section className="max-w-6xl mx-auto px-6 py-10 space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E6E4DD]">
        <div>
          <p className="text-xs text-[#6B6A66] mb-1">
            {roleLabel} · {user.email}
          </p>
          <h1 className="text-2xl font-semibold text-[#141413] tracking-tight">
            {profile?.displayName || user.displayName || 'Karto Member'}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="px-3.5 py-2 text-xs font-medium border border-[#E6E4DD] bg-white rounded-lg hover:border-[#141413]"
          >
            View Orders
          </button>
          <button
            type="button"
            onClick={() => onNavigate('seller')}
            className="px-3.5 py-2 text-xs font-medium border border-[#E6E4DD] bg-white rounded-lg hover:border-[#141413]"
          >
            Seller Hub
          </button>
          {isOwner && (
            <button
              type="button"
              onClick={() => onNavigate('owner')}
              className="px-3.5 py-2 text-xs font-medium border border-[#E6E4DD] bg-white rounded-lg hover:border-[#141413]"
            >
              Owner Console
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="px-3.5 py-2 text-xs font-medium text-[#575652] hover:text-[#141413] inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Private Shipping Profile */}
        <div className="lg:col-span-5">
          <h2 className="text-base font-semibold text-[#141413] mb-1">Private Shipping Profile</h2>
          <p className="text-xs text-[#6B6A66] mb-4">
            Stored in an isolated private document accessible only to your account and platform
            administrators.
          </p>
          <form
            onSubmit={handleSaveAddress}
            className="bg-white border border-[#E6E4DD] rounded-xl p-6 space-y-3.5"
          >
            <div>
              <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Phone</label>
              <input
                type="tel"
                maxLength={SCHEMA_LIMITS.PHONE_MAX}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 0000000"
                className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Street Address</label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.ADDRESS_MAX}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, apartment, neighborhood"
                className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#3F3E3B] mb-1">City</label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.CITY_MAX}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Karachi"
                  className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Postal Code</label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.POSTAL_MAX}
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="75600"
                  className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
                />
              </div>
            </div>
            {savedMsg && <p className="text-xs text-[#15803D]">{savedMsg}</p>}
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Shipping Profile'}
            </button>
          </form>
        </div>

        {/* Saved Wishlist */}
        <div className="lg:col-span-7">
          <h2 className="text-base font-semibold text-[#141413] mb-1">
            Saved Wishlist ({wishlist.length})
          </h2>
          <p className="text-xs text-[#6B6A66] mb-4">
            Items bookmarked across sessions for quick comparison or checkout.
          </p>

          {wishlist.length === 0 ? (
            <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 text-sm text-[#6B6A66]">
              Your wishlist is currently empty. Save items from any product card or detail page.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {wishlist.map((item) => {
                const live = productLookup.get(item.productId);
                return (
                  <div
                    key={item.productId}
                    className="bg-white border border-[#E6E4DD] rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex gap-3">
                      <div className="w-20 shrink-0">
                        <ProductImage
                          src={item.imageUrl}
                          alt={item.title}
                          category={item.category}
                          aspectClass="aspect-[4/3]"
                          className="rounded-lg border border-[#E6E4DD]"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#6B6A66]">{item.category}</p>
                        <h3 className="text-sm font-medium text-[#141413] line-clamp-2">
                          {item.title}
                        </h3>
                        <p className="text-xs font-mono font-semibold text-[#141413] mt-1 tabular-nums">
                          ${item.price.toFixed(2)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-[#F2F1EC]">
                      {live && (
                        <button
                          type="button"
                          onClick={() => onMoveWishlistToCart(live)}
                          className="flex-1 py-2 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A]"
                        >
                          Add to Cart
                        </button>
                      )}
                      {live && (
                        <button
                          type="button"
                          onClick={() => onRemoveWishlist(live)}
                          aria-label={`Remove ${item.title} from wishlist`}
                          className="p-2 text-[#787772] hover:text-[#DC2626] border border-[#E6E4DD] rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
