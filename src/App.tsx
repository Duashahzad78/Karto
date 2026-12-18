import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Check, Heart, Menu, Scale, Search, Star, X } from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  ensureUserProfile,
  fetchActiveProducts,
  fetchApprovedSellers,
  fetchBuyerOrders,
  fetchMarketplaceSettings,
  fetchSellerByOwner,
  fetchUserCart,
  fetchUserWishlist,
  getUserPrivateInfo,
  isOwnerUser,
  removeUserCartItem,
  seedMarketplaceData,
  toggleUserWishlist,
  upsertUserCartItem,
} from './lib/marketplaceService';
import {
  DEFAULT_MARKETPLACE_SETTINGS,
  HERO_IMAGE_URL,
} from './data/seedCatalog';
import {
  PRODUCT_CATEGORIES,
  type ActiveView,
  type CartItem,
  type MarketplaceSettings,
  type Order,
  type Product,
  type Seller,
  type UserPrivateInfo,
  type UserProfile,
  type WishlistItem,
} from './types';
import { ProductImage } from './components/ProductImage';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CompareModal } from './components/CompareModal';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { OrdersView } from './components/OrdersView';
import { AccountView } from './components/AccountView';
import { SellerDashboard } from './components/SellerDashboard';
import { OwnerDashboard } from './components/OwnerDashboard';

const GUEST_CART_KEY = 'karto_guest_cart_v1';

function loadGuestCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    return raw ? (JSON.parse(raw) as CartItem[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [sellerRecord, setSellerRecord] = useState<Seller | null>(null);

  const [view, setView] = useState<ActiveView>('shop');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Marketplace data
  const [liveProducts, setLiveProducts] = useState<Product[]>([]);
  const [liveSellers, setLiveSellers] = useState<Seller[]>([]);
  const [settings, setSettings] = useState<MarketplaceSettings>(DEFAULT_MARKETPLACE_SETTINGS);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [seedingQuick, setSeedingQuick] = useState(false);

  // User data
  const [cart, setCart] = useState<CartItem[]>(() => loadGuestCart());
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [buyerOrders, setBuyerOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Storefront interaction state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedSellerId, setSelectedSellerId] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'rating'>('featured');
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [dismissedBanner, setDismissedBanner] = useState(false);

  const [isOwner, setIsOwner] = useState(false);
  useEffect(() => { let active = true; setIsOwner(false); void isOwnerUser(user).then(v => {if(active) setIsOwner(v);}).catch(console.error); return () => {active=false;}; }, [user]);
  const isLiveCatalog = liveProducts.length > 0;
  const products = liveProducts;
  const sellers = liveSellers;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const loadPublicMarketplace = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const [prods, sells, cfg] = await Promise.all([
        fetchActiveProducts(),
        fetchApprovedSellers(),
        fetchMarketplaceSettings(),
      ]);
      setLiveProducts(prods);
      setLiveSellers(sells);
      setSettings(cfg);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadUserWorkspace = useCallback(async (u: User) => {
    setOrdersLoading(true);
    try {
      const [prof, pInfo, uCart, uWish, uOrders, sRec] = await Promise.all([
        ensureUserProfile(u),
        getUserPrivateInfo(u.uid),
        fetchUserCart(u.uid),
        fetchUserWishlist(u.uid),
        fetchBuyerOrders(u.uid),
        fetchSellerByOwner(u.uid),
      ]);
      setProfile(prof);
      setPrivateInfo(pInfo);
      const guestItems = loadGuestCart();
      const merged = new Map(uCart.map(i => [i.productId,i]));
      if (guestItems.length) {
        const current = await fetchActiveProducts();
        for (const item of guestItems) {
          const p = current.find(p => p.id === item.productId);
          if (!p || p.stock < 1) continue;
          const quantity = Math.min(99,p.stock,Math.max(item.quantity,merged.get(p.id)?.quantity || 0));
          await upsertUserCartItem(u.uid,p,quantity);
        }
        setCart(await fetchUserCart(u.uid));
        localStorage.removeItem(GUEST_CART_KEY);
      } else setCart(uCart);
      setWishlist(uWish);
      setBuyerOrders(uOrders);
      setSellerRecord(sRec);
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  // Boot auth listener + public catalog
  useEffect(() => {
    void loadPublicMarketplace().catch(e => showToast(String(e)));
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void loadUserWorkspace(firebaseUser).catch(e => showToast(String(e)));
      } else {
        setProfile(null);
        setPrivateInfo(null);
        setSellerRecord(null);
        setWishlist([]);
        setBuyerOrders([]);
        setCart(loadGuestCart());
      }
    });
    return unsub;
  }, [loadPublicMarketplace, loadUserWorkspace]);

  // Persist guest cart in localStorage when signed out
  useEffect(() => {
    if (authReady && !user) {
      try {
        localStorage.setItem(GUEST_CART_KEY, JSON.stringify(cart));
      } catch {
        // Ignore storage errors
      }
    }
  }, [authReady, user, cart]);

  async function handleSignIn() {
    try {
      await signInWithGoogle();
      showToast('Signed in to Karto');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sign-in cancelled');
    }
  }

  async function handleSignOut() {
    await signOutUser();
    setView('shop');
    showToast('Signed out');
  }

  async function handleQuickSeed() {
    if (!user || !isOwner) return;
    setSeedingQuick(true);
    try {
      await seedMarketplaceData(user.uid);
      await loadPublicMarketplace();
      await loadUserWorkspace(user);
      showToast('Live Firestore catalog initialized');
    } finally {
      setSeedingQuick(false);
    }
  }

  async function handleAddToCart(product: Product, qty: number) {
    const existing = cart.find((i) => i.productId === product.id);
    const nextQty = Math.min(product.stock || 99, (existing?.quantity || 0) + qty);

    const optimisticItem: CartItem = {
      productId: product.id,
      sellerId: product.sellerId,
      sellerOwnerId: product.sellerOwnerId,
      sellerName: product.sellerName,
      title: product.title,
      price: product.price,
      quantity: nextQty,
      imageUrl: product.imageUrl,
    };

    setCart((prev) => {
      const rest = prev.filter((i) => i.productId !== product.id);
      return [...rest, optimisticItem];
    });
    showToast(`Added ${product.title} to cart`);

    if (user && isLiveCatalog) {
      await upsertUserCartItem(user.uid, product, nextQty);
    }
  }

  async function handleUpdateCartQty(productId: string, qty: number) {
    const prod = products.find((p) => p.id === productId);
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, quantity: qty } : i)),
    );
    if (user && prod && isLiveCatalog) {
      await upsertUserCartItem(user.uid, prod, qty);
    }
  }

  async function handleRemoveCartItem(productId: string) {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
    if (user && isLiveCatalog) {
      await removeUserCartItem(user.uid, productId);
    }
  }

  async function handleToggleWishlist(product: Product) {
    if (!user) {
      void handleSignIn();
      return;
    }
    const exists = wishlist.some((w) => w.productId === product.id);
    if (exists) {
      setWishlist((prev) => prev.filter((w) => w.productId !== product.id));
      showToast('Removed from wishlist');
    } else {
      setWishlist((prev) => [
        ...prev,
        {
          productId: product.id,
          title: product.title,
          category: product.category,
          price: product.price,
          imageUrl: product.imageUrl,
        },
      ]);
      showToast('Saved to wishlist');
    }
    if (isLiveCatalog) {
      await toggleUserWishlist(user.uid, product, exists);
    }
  }

  function handleToggleCompare(product: Product) {
    setCompareIds((prev) => {
      if (prev.includes(product.id)) {
        return prev.filter((id) => id !== product.id);
      }
      if (prev.length >= 3) {
        showToast('Comparison holds up to 3 products at once');
        return prev;
      }
      return [...prev, product.id];
    });
  }

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (selectedSellerId !== 'All' && p.sellerId !== selectedSellerId) return false;
      if (q) {
        const hay = `${p.title} ${p.brand} ${p.sellerName} ${p.category} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.price - b.price;
      if (sortBy === 'price_desc') return b.price - a.price;
      if (sortBy === 'rating') return b.ratingAvg - a.ratingAvg;
      return Number(b.featured) - Number(a.featured);
    });
  }, [products, searchQuery, selectedCategory, selectedSellerId, sortBy]);

  const compareProducts = useMemo(
    () => products.filter((p) => compareIds.includes(p.id)),
    [products, compareIds],
  );

  const purchasedProductIds = useMemo(() => {
    const set = new Set<string>();
    for (const o of buyerOrders) {
      if (o.status !== 'cancelled') {
        for (const item of o.items) set.add(item.productId);
      }
    }
    return set;
  }, [buyerOrders]);

  const totalCartItems = cart.reduce((sum, i) => sum + i.quantity, 0);

  const navLinks: { id: ActiveView; label: string }[] = [
    { id: 'shop', label: 'Shop' },
    { id: 'orders', label: 'Orders' },
    { id: 'seller', label: 'Seller' },
    { id: 'owner', label: 'Owner' },
    { id: 'account', label: user ? 'Account' : 'Sign In' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F9F7] text-[#141413]">
      {/* Optional single slim announcement banner (<= 40px) */}
      {settings.maintenanceNotice && !dismissedBanner && (
        <div className="bg-[#141413] text-white px-6 py-2 text-xs flex items-center justify-between gap-4">
          <p className="truncate">{settings.maintenanceNotice}</p>
          <button
            type="button"
            onClick={() => setDismissedBanner(true)}
            aria-label="Dismiss announcement"
            className="text-white/70 hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* STRICT 3-ZONE TOP BAR CONTRACT */}
      <header className="sticky top-0 z-40 bg-[#F9F9F7]/95 backdrop-blur-xs border-b border-[#E6E4DD]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => {
              setView('shop');
              setMobileMenuOpen(false);
            }}
            className="font-display text-xl font-bold tracking-tight text-[#141413] whitespace-nowrap shrink-0"
          >
            Karto
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#575652]">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => setView(link.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  view === link.id
                    ? 'text-[#141413] border-[#141413]'
                    : 'border-transparent hover:text-[#141413]'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-4 py-2 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              Cart ({totalCartItems})
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden w-10 h-10 rounded-lg flex items-center justify-center text-[#141413] hover:bg-[#EFECE5]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation sheet */}
        {mobileMenuOpen && (
          <nav className="md:hidden border-t border-[#E6E4DD] bg-white px-6 py-3 flex flex-col gap-1">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => {
                  setView(link.id);
                  setMobileMenuOpen(false);
                }}
                className={`text-left py-2.5 text-sm font-medium ${
                  view === link.id ? 'text-[#141413]' : 'text-[#575652]'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* MAIN VIEWPORT */}
      <main className="flex-1">
        {view === 'shop' && (
          <>
            {/* SECTION 1: EDITORIAL STOREFRONT HERO (2-column items-stretch) */}
            <section className="max-w-7xl mx-auto px-6 pt-8 pb-12">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-5 bg-white border border-[#E6E4DD] rounded-2xl p-8 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[#6B6A66] mb-3">
                      Multi-Category Marketplace · Verified Independent Sellers
                    </p>
                    <h1 className="text-3xl sm:text-4xl font-bold text-[#141413] tracking-tight leading-[1.12] mb-4">
                      Everyday hardware and craft, direct from independent makers.
                    </h1>
                    <p className="text-sm sm:text-base text-[#575652] leading-relaxed max-w-md">
                      Compare specifications side by side, check out with Cash on Delivery, and
                      track seller fulfillment in real time.
                    </p>
                  </div>

                  <div className="pt-8 space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href="#catalog"
                        className="px-5 py-2.5 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] transition-colors whitespace-nowrap"
                      >
                        Explore Catalog
                      </a>
                      <button
                        type="button"
                        onClick={() => setView('seller')}
                        className="px-4 py-2.5 text-sm font-medium text-[#141413] border border-[#D8D5CC] rounded-lg hover:border-[#141413] transition-colors whitespace-nowrap"
                      >
                        Open a Storefront
                      </button>
                    </div>

                    {isOwner && !isLiveCatalog && !catalogLoading && (
                      <div className="pt-3 border-t border-[#E6E4DD] flex items-center justify-between gap-3">
                        <p className="text-xs text-[#6B6A66]">
                          Preview mode active. Push starter catalog to Firestore?
                        </p>
                        <button
                          type="button"
                          disabled={seedingQuick}
                          onClick={handleQuickSeed}
                          className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                        >
                          {seedingQuick ? 'Seeding...' : 'Initialize Live Data'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <div className="h-full min-h-[260px] lg:min-h-[380px] rounded-2xl overflow-hidden border border-[#E6E4DD] bg-[#EFECE5]">
                    <img
                      src={HERO_IMAGE_URL}
                      alt="Curated Karto marketplace collection featuring wireless headphones, stoneware carafe, brass desk lamp, and waxed canvas backpack"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 2: FEATURED COLLECTION & INTERACTIVE CATALOG */}
            <section id="catalog" className="max-w-7xl mx-auto px-6 py-8 border-t border-[#E6E4DD]">
              {/* Filter & Search Toolbar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#787772] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search products, brands, or sellers..."
                    className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {compareIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCompareOpen(true)}
                      className="px-3.5 py-2 text-xs font-medium bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      Compare ({compareIds.length}/3)
                    </button>
                  )}

                  {selectedSellerId !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setSelectedSellerId('All')}
                      className="px-3 py-2 text-xs font-medium border border-[#141413] bg-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      Seller Filter Active
                      <X className="w-3 h-3" />
                    </button>
                  )}

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    aria-label="Sort products"
                    className="px-3 py-2 text-xs font-medium bg-white border border-[#E6E4DD] rounded-lg text-[#141413] focus:outline-none focus:border-[#141413]"
                  >
                    <option value="featured">Sort: Featured</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    <option value="rating">Highest Rated</option>
                  </select>
                </div>
              </div>

              {/* Category Segmented Controls */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-6">
                {['All', ...PRODUCT_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === cat
                        ? 'bg-[#141413] text-white'
                        : 'bg-[#EFECE5] text-[#4B4A46] hover:text-[#141413]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Product Grid (3-column desktop, 2-column tablet) */}
              {catalogLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((k) => (
                    <div
                      key={k}
                      className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden"
                    >
                      <div className="aspect-[4/3] bg-[#EFECE5] animate-pulse" />
                      <div className="p-5 space-y-2.5">
                        <div className="h-3 w-28 bg-[#EFECE5] rounded animate-pulse" />
                        <div className="h-5 w-48 bg-[#EFECE5] rounded animate-pulse" />
                        <div className="h-4 w-20 bg-[#EFECE5] rounded animate-pulse" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white border border-[#E6E4DD] rounded-xl p-12 text-center">
                  <p className="text-base font-semibold text-[#141413] mb-1">
                    No matching products found
                  </p>
                  <p className="text-sm text-[#6B6A66] mb-5">
                    Try adjusting your search keywords or clearing category filters.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setSelectedSellerId('All');
                    }}
                    className="px-4 py-2 text-xs font-medium bg-[#141413] text-white rounded-lg"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredProducts.map((product) => {
                    const isWishlisted = wishlist.some((w) => w.productId === product.id);
                    const isCompared = compareIds.includes(product.id);
                    return (
                      <article
                        key={product.id}
                        className="group bg-white border border-[#E6E4DD] rounded-xl overflow-hidden flex flex-col transition-transform duration-200 ease-settle hover:-translate-y-0.5"
                      >
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setActiveProduct(product)}
                            className="block w-full text-left"
                            aria-label={`View details for ${product.title}`}
                          >
                            <ProductImage
                              src={product.imageUrl}
                              alt={product.title}
                              category={product.category}
                              title={product.title}
                              aspectClass="aspect-[4/3]"
                            />
                          </button>

                          <div className="absolute top-3 right-3 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleWishlist(product)}
                              aria-label={
                                isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'
                              }
                              className="w-8 h-8 rounded-lg bg-white/90 backdrop-blur-xs border border-[#E6E4DD] flex items-center justify-center text-[#141413] hover:bg-white transition-colors"
                            >
                              <Heart
                                className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-[#141413]' : ''}`}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleCompare(product)}
                              aria-label={isCompared ? 'Remove from compare' : 'Add to compare'}
                              className={`w-8 h-8 rounded-lg backdrop-blur-xs border flex items-center justify-center transition-colors ${
                                isCompared
                                  ? 'bg-[#141413] text-white border-[#141413]'
                                  : 'bg-white/90 text-[#141413] border-[#E6E4DD] hover:bg-white'
                              }`}
                            >
                              {isCompared ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Scale className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-1.5 text-xs text-[#6B6A66] mb-1.5">
                              <span>{product.category}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{product.sellerName}</span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setActiveProduct(product)}
                              className="text-left block w-full"
                            >
                              <h2 className="text-base font-semibold text-[#141413] leading-snug group-hover:underline decoration-[#141413]/30 underline-offset-4 line-clamp-2">
                                {product.title}
                              </h2>
                            </button>

                            <div className="flex items-center gap-2 text-xs text-[#6B6A66] mt-2">
                              <span className="inline-flex items-center gap-1 text-[#141413] font-medium tabular-nums">
                                <Star className="w-3 h-3 fill-[#141413] text-[#141413]" />
                                {product.ratingAvg > 0 ? product.ratingAvg.toFixed(1) : 'New'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#F2F1EC]">
                            <div className="flex items-baseline gap-2">
                              <span className="text-[15px] font-mono font-semibold text-[#141413] tabular-nums">
                                ${product.price.toFixed(2)}
                              </span>
                              {product.compareAtPrice && product.compareAtPrice > product.price && (
                                <span className="text-xs font-mono text-[#8A8984] line-through tabular-nums">
                                  ${product.compareAtPrice.toFixed(2)}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={product.stock <= 0}
                              onClick={() => handleAddToCart(product, 1)}
                              className="px-3.5 py-2 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] disabled:bg-[#C9C6BE] transition-colors whitespace-nowrap"
                            >
                              {product.stock > 0 ? 'Add to Cart' : 'Sold Out'}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* SECTION 3: INDEPENDENT SELLERS & MARKETPLACE TRUST */}
            <section className="max-w-7xl mx-auto px-6 py-12 border-t border-[#E6E4DD]">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-xl font-semibold text-[#141413] tracking-tight">
                    Verified Independent Storefronts
                  </h2>
                  <p className="text-sm text-[#6B6A66] mt-1">
                    Every merchant is reviewed by the Karto platform owner before publishing to the
                    catalog.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('seller')}
                  className="text-xs font-medium text-[#141413] underline underline-offset-4 self-start sm:self-auto whitespace-nowrap"
                >
                  Apply to sell on Karto
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {sellers.slice(0, 3).map((seller) => (
                  <button
                    key={seller.id}
                    type="button"
                    onClick={() => {
                      setSelectedSellerId(seller.id);
                      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="text-left bg-white border border-[#E6E4DD] rounded-xl p-6 hover:border-[#141413] transition-colors flex flex-col justify-between gap-4"
                  >
                    <div>
                      <p className="text-xs text-[#6B6A66] mb-1">
                        {seller.category} · {seller.location}
                      </p>
                      <h3 className="text-base font-semibold text-[#141413] mb-2">
                        {seller.storeName}
                      </h3>
                      <p className="text-sm text-[#575652] leading-relaxed">{seller.tagline}</p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-[#F2F1EC] text-xs text-[#575652] tabular-nums">
                      <span>{seller.rating.toFixed(1)} rating</span>
                      <span>{seller.totalSales} fulfilled orders</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {view === 'orders' && (
          <OrdersView
            user={user}
            orders={buyerOrders}
            loading={ordersLoading}
            onSignIn={handleSignIn}
            onRefresh={() => user && void loadUserWorkspace(user)}
            onBrowseShop={() => setView('shop')}
          />
        )}

        {view === 'seller' && (
          <SellerDashboard
            user={user}
            isOwner={isOwner}
            seller={sellerRecord}
            onSignIn={handleSignIn}
            onSellerChanged={() => {
              if (user) void loadUserWorkspace(user);
              void loadPublicMarketplace().catch(e => showToast(String(e)));
            }}
            onCatalogChanged={() => void loadPublicMarketplace()}
          />
        )}

        {view === 'owner' && (
          <OwnerDashboard
            user={user}
            isOwner={isOwner}
            settings={settings}
            onSignIn={handleSignIn}
            onMarketplaceUpdated={() => {
              void loadPublicMarketplace().catch(e => showToast(String(e)));
              if (user) void loadUserWorkspace(user);
            }}
          />
        )}

        {view === 'account' && (
          <AccountView
            user={user}
            profile={profile}
            privateInfo={privateInfo}
            isOwner={isOwner}
            sellerRecord={sellerRecord}
            wishlist={wishlist}
            products={products}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onPrivateInfoSaved={() => user && void loadUserWorkspace(user)}
            onRemoveWishlist={(prod) => void handleToggleWishlist(prod)}
            onMoveWishlistToCart={(prod) => void handleAddToCart(prod, 1)}
            onNavigate={(next) => setView(next)}
          />
        )}
      </main>

      {/* QUIET FOOTER */}
      <footer className="border-t border-[#E6E4DD] bg-white mt-12">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6B6A66]">
          <div>
            <span className="font-display font-semibold text-[#141413]">Karto</span>
            <span className="mx-2" aria-hidden="true">
              ·
            </span>
            <span>Multi-Category Marketplace Prototype · Mobile App Development</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => setView('shop')} className="hover:text-[#141413]">
              Storefront
            </button>
            <button type="button" onClick={() => setView('orders')} className="hover:text-[#141413]">
              Orders
            </button>
            <button type="button" onClick={() => setView('seller')} className="hover:text-[#141413]">
              Seller Hub
            </button>
            <button type="button" onClick={() => setView('owner')} className="hover:text-[#141413]">
              Owner Console
            </button>
          </div>
        </div>
      </footer>

      {/* MODALS & DRAWERS */}
      {activeProduct && (
        <ProductDetailModal
          product={activeProduct}
          user={user}
          isLiveCatalog={isLiveCatalog}
          isWishlisted={wishlist.some((w) => w.productId === activeProduct.id)}
          isCompared={compareIds.includes(activeProduct.id)}
          hasPurchased={purchasedProductIds.has(activeProduct.id)}
          onClose={() => setActiveProduct(null)}
          onAddToCart={(p, q) => void handleAddToCart(p, q)}
          onToggleWishlist={(p) => void handleToggleWishlist(p)}
          onToggleCompare={handleToggleCompare}
          onSignIn={() => void handleSignIn()}
          onReviewSubmitted={() => void loadPublicMarketplace()}
        />
      )}

      {compareOpen && (
        <CompareModal
          products={compareProducts}
          onClose={() => setCompareOpen(false)}
          onRemove={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
          onAddToCart={(p, q) => void handleAddToCart(p, q)}
        />
      )}

      <CartCheckoutDrawer
        isOpen={cartOpen}
        user={user}
        privateInfo={privateInfo}
        cartItems={cart}
        products={products}
        settings={settings}
        isLiveCatalog={isLiveCatalog}
        onClose={() => setCartOpen(false)}
        onUpdateQty={(id, q) => void handleUpdateCartQty(id, q)}
        onRemoveItem={(id) => void handleRemoveCartItem(id)}
        onSignIn={() => void handleSignIn()}
        onOrderSuccess={() => {
          setCart([]);
          if (user) void loadUserWorkspace(user);
          void loadPublicMarketplace().catch(e => showToast(String(e)));
        }}
        onViewOrders={() => setView('orders')}
      />

      {/* Lightweight Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-[#141413] text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-md"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
