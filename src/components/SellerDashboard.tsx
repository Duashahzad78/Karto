import { uploadProductImage } from '../lib/marketplaceService';
import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  createSellerProduct,
  deleteSellerProduct,
  fetchSellerOrders,
  fetchSellerProducts,
  registerSellerStorefront,
  updateOrderFulfillment,
  updateSellerProduct,
  updateSellerProfile,
  type ProductFormInput,
} from '../lib/marketplaceService';
import { SEED_PRODUCTS } from '../data/seedCatalog';
import {
  PRODUCT_CATEGORIES,
  SCHEMA_LIMITS,
  type Order,
  type OrderStatus,
  type Product,
  type ProductCategory,
  type ProductStatus,
  type Seller,
} from '../types';
import { ProductImage } from './ProductImage';

interface SellerDashboardProps {
  user: User | null;
  isOwner: boolean;
  seller: Seller | null;
  onSignIn: () => void;
  onSellerChanged: () => void;
  onCatalogChanged: () => void;
}

const NEXT_STATUS_OPTIONS: Record<OrderStatus, OrderStatus[]> = {
  placed: ['confirmed', 'packed', 'shipped', 'cancelled'],
  confirmed: ['packed', 'shipped', 'delivered', 'cancelled'],
  packed: ['shipped', 'delivered', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

const STUDIO_IMAGE_PRESETS = SEED_PRODUCTS.filter((p) => p.imageUrl).map((p) => ({
  label: p.category,
  url: p.imageUrl,
}));

const EMPTY_PRODUCT_FORM: ProductFormInput = {
  title: '',
  description: '',
  category: 'Audio',
  brand: '',
  sku: '',
  price: 49,
  compareAtPrice: undefined,
  stock: 10,
  imageUrl: STUDIO_IMAGE_PRESETS[0]?.url || '',
  weight: '450 g',
  dimensions: '20 × 15 × 8 cm',
  warranty: '1-year limited warranty',
  status: 'active',
};

export function SellerDashboard({
  user,
  isOwner,
  seller,
  onSignIn,
  onSellerChanged,
  onCatalogChanged,
}: SellerDashboardProps) {
  const [tab, setTab] = useState<'inventory' | 'orders' | 'storefront'>('inventory');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);

  // Registration / profile form
  const [storeName, setStoreName] = useState(seller?.storeName || '');
  const [tagline, setTagline] = useState(seller?.tagline || '');
  const [category, setCategory] = useState<string>(seller?.category || 'Audio');
  const [location, setLocation] = useState(seller?.location || 'Karachi, PK');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  // Product modal form
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormInput>(EMPTY_PRODUCT_FORM);
  const [productSaving, setProductSaving] = useState(false);
  const [productError, setProductError] = useState<string | null>(null);

  // Order notes map
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (seller) {
      setStoreName(seller.storeName);
      setTagline(seller.tagline);
      setCategory(seller.category);
      setLocation(seller.location);
    }
  }, [seller]);

  async function loadSellerWorkspace() {
    if (!user || !seller) return;
    setLoading(true);
    try {
      const [prods, ords] = await Promise.all([
        fetchSellerProducts(user.uid),
        fetchSellerOrders(user.uid),
      ]);
      setProducts(prods);
      setOrders(ords);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user && seller && seller.status === 'approved') {
      void loadSellerWorkspace();
    }
  }, [user, seller?.id, seller?.status]);

  if (!user) {
    return (
      <section className="max-w-2xl mx-auto px-6 py-16 text-center">
        <h1 className="text-2xl font-semibold text-[#141413] mb-2">Karto Seller Hub</h1>
        <p className="text-sm text-[#575652] mb-6">
          Open an independent storefront, list products, manage inventory, and fulfill customer
          orders from one workspace.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A]"
        >
          Sign In with Google to Start Selling
        </button>
      </section>
    );
  }

  // Registration screen if user has no seller storefront yet
  if (!seller) {
    async function handleRegister(e: React.FormEvent) {
      e.preventDefault();
      if (!user) return;
      setProfileSaving(true);
      setProfileMsg(null);
      try {
        await registerSellerStorefront(
          user,
          { storeName, tagline, category, location },
          isOwner,
        );
        onSellerChanged();
      } catch (err) {
        setProfileMsg(err instanceof Error ? err.message : 'Unable to register storefront.');
      } finally {
        setProfileSaving(false);
      }
    }

    return (
      <section className="max-w-xl mx-auto px-6 py-12">
        <p className="text-xs text-[#6B6A66] mb-1">Independent Seller Onboarding</p>
        <h1 className="text-2xl font-semibold text-[#141413] tracking-tight mb-2">
          Create Your Karto Storefront
        </h1>
        <p className="text-sm text-[#575652] mb-6">
          {isOwner
            ? 'As the Platform Owner, your storefront will be approved immediately.'
            : 'Submit your storefront details for marketplace owner review. Once approved, you can publish products and receive orders.'}
        </p>

        <form
          onSubmit={handleRegister}
          className="bg-white border border-[#E6E4DD] rounded-xl p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Storefront Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={SCHEMA_LIMITS.STORE_NAME_MAX}
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="e.g. Harbor Industrial Goods"
              className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Store Tagline</label>
            <input
              type="text"
              required
              maxLength={SCHEMA_LIMITS.TAGLINE_MAX}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Short description of what your store crafts or curates"
              className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Primary Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Location</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={SCHEMA_LIMITS.LOCATION_MAX}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Karachi, PK"
                className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
              />
            </div>
          </div>

          {profileMsg && <p className="text-xs text-[#DC2626]">{profileMsg}</p>}

          <button
            type="submit"
            disabled={profileSaving}
            className="w-full py-2.5 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] disabled:opacity-50"
          >
            {profileSaving ? 'Submitting Storefront...' : 'Submit Storefront Application'}
          </button>
        </form>
      </section>
    );
  }

  // Pending or Suspended gate
  if (seller.status !== 'approved') {
    return (
      <section className="max-w-2xl mx-auto px-6 py-16">
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 space-y-3">
          <p className="text-xs font-medium text-[#D97706]">
            Storefront Status: {seller.status === 'pending' ? 'Pending Owner Approval' : 'Suspended'}
          </p>
          <h1 className="text-xl font-semibold text-[#141413]">{seller.storeName}</h1>
          <p className="text-sm text-[#575652] leading-relaxed">
            {seller.status === 'pending'
              ? 'Your storefront application has been recorded in Firestore. Product listing and inventory tools unlock automatically once the Platform Owner approves your store in the Owner Console.'
              : 'This storefront is currently suspended by the marketplace administrator. Contact the platform owner to restore listing privileges.'}
          </p>
          <div className="pt-3 text-xs text-[#6B6A66]">
            {seller.category} · {seller.location}
          </div>
        </div>
      </section>
    );
  }

  // Approved Seller KPIs
  const grossSales = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.subtotal, 0);
  const netPayout = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + (o.subtotal - o.commissionAmount), 0);
  const pendingShipments = orders.filter((o) =>
    ['placed', 'confirmed', 'packed'].includes(o.status),
  ).length;
  const lowStockCount = products.filter((p) => p.stock <= 5).length;

  function openNewProductModal() {
    if (!seller) return;
    setEditingId(null);
    setForm({ ...EMPTY_PRODUCT_FORM, brand: seller.storeName });
    setProductError(null);
    setModalOpen(true);
  }

  function openEditProductModal(p: Product) {
    setEditingId(p.id);
    setForm({
      title: p.title,
      description: p.description,
      category: p.category,
      brand: p.brand,
      sku: p.sku,
      price: p.price,
      compareAtPrice: p.compareAtPrice,
      stock: p.stock,
      imageUrl: p.imageUrl,
      weight: p.weight,
      dimensions: p.dimensions,
      warranty: p.warranty,
      status: p.status,
    });
    setProductError(null);
    setModalOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!seller) return;
    if (form.title.trim().length < 2 || form.description.trim().length < 10) {
      setProductError('Title must be at least 2 characters and description at least 10 characters.');
      return;
    }
    setProductSaving(true);
    setProductError(null);
    try {
      if (editingId) {
        await updateSellerProduct(editingId, form);
      } else {
        await createSellerProduct(seller, form);
      }
      setModalOpen(false);
      await loadSellerWorkspace();
      onCatalogChanged();
    } catch (err) {
      setProductError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setProductSaving(false);
    }
  }

  async function handleDeleteProduct(productId: string) {
    await deleteSellerProduct(productId);
    await loadSellerWorkspace();
    onCatalogChanged();
  }

  async function handleQuickStock(p: Product, delta: number) {
    const nextStock = Math.max(0, p.stock + delta);
    await updateSellerProduct(p.id, {
      title: p.title,
      description: p.description,
      category: p.category,
      brand: p.brand,
      sku: p.sku,
      price: p.price,
      compareAtPrice: p.compareAtPrice,
      stock: nextStock,
      imageUrl: p.imageUrl,
      weight: p.weight,
      dimensions: p.dimensions,
      warranty: p.warranty,
      status: p.status,
    });
    await loadSellerWorkspace();
    onCatalogChanged();
  }

  async function handleAdvanceOrder(order: Order, nextStatus: OrderStatus) {
    if (!seller) return;
    setUpdatingOrderId(order.id);
    try {
      const customNote =
        noteDrafts[order.id]?.trim() || `Order marked ${nextStatus} by ${seller.storeName}.`;
      await updateOrderFulfillment(order.id, nextStatus, customNote);
      await loadSellerWorkspace();
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function handleUpdateStorefront(e: React.FormEvent) {
    e.preventDefault();
    if (!seller) return;
    setProfileSaving(true);
    setProfileMsg(null);
    try {
      await updateSellerProfile(seller.id, { storeName, tagline, category, location });
      setProfileMsg('Storefront profile updated.');
      onSellerChanged();
    } finally {
      setProfileSaving(false);
    }
  }

  return (
    <section className="max-w-7xl mx-auto px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E4DD]">
        <div>
          <p className="text-xs text-[#6B6A66] mb-1">
            Seller Dashboard · {seller.location} · Verified Storefront
          </p>
          <h1 className="text-2xl font-semibold text-[#141413] tracking-tight">
            {seller.storeName}
          </h1>
        </div>
        <button
          type="button"
          onClick={openNewProductModal}
          className="px-4 py-2.5 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Product
        </button>
      </div>

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
          <p className="text-xs text-[#6B6A66]">Gross Sales</p>
          <p className="text-2xl font-mono font-semibold text-[#141413] mt-1 tabular-nums">
            ${grossSales.toFixed(2)}
          </p>
          <p className="text-xs text-[#6B6A66] mt-1 tabular-nums">
            Net est. ${netPayout.toFixed(2)}
          </p>
        </div>
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
          <p className="text-xs text-[#6B6A66]">Active Listings</p>
          <p className="text-2xl font-mono font-semibold text-[#141413] mt-1 tabular-nums">
            {products.filter((p) => p.status === 'active').length}
          </p>
          <p className="text-xs text-[#6B6A66] mt-1 tabular-nums">{products.length} total SKUs</p>
        </div>
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
          <p className="text-xs text-[#6B6A66]">Pending Shipments</p>
          <p className="text-2xl font-mono font-semibold text-[#141413] mt-1 tabular-nums">
            {pendingShipments}
          </p>
          <p className="text-xs text-[#6B6A66] mt-1 tabular-nums">{orders.length} total orders</p>
        </div>
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
          <p className="text-xs text-[#6B6A66]">Low Stock (&le; 5)</p>
          <p
            className={`text-2xl font-mono font-semibold mt-1 tabular-nums ${
              lowStockCount > 0 ? 'text-[#D97706]' : 'text-[#141413]'
            }`}
          >
            {lowStockCount}
          </p>
          <p className="text-xs text-[#6B6A66] mt-1">Restock threshold</p>
        </div>
      </div>

      {/* Segmented Workspace Navigation */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EFECE5] rounded-lg">
        {(
          [
            { id: 'inventory', label: `Inventory (${products.length})` },
            { id: 'orders', label: `Fulfillment Orders (${orders.length})` },
            { id: 'storefront', label: 'Storefront Profile' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-white text-[#141413] shadow-xs'
                : 'text-[#575652] hover:text-[#141413]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: INVENTORY TABLE */}
      {tab === 'inventory' && (
        <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-sm text-[#6B6A66]">Loading inventory...</div>
          ) : products.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-[#141413] mb-1">No products listed yet</p>
              <p className="text-xs text-[#6B6A66] mb-4">
                Add your first listing to appear in the Karto marketplace catalog.
              </p>
              <button
                type="button"
                onClick={openNewProductModal}
                className="px-4 py-2 text-xs font-medium bg-[#141413] text-white rounded-lg"
              >
                Create First Listing
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#E6E4DD] bg-[#F9F9F7] text-xs text-[#6B6A66]">
                    <th className="py-3 px-4 font-medium">Product</th>
                    <th className="py-3 px-4 font-medium">Category</th>
                    <th className="py-3 px-4 font-medium text-right">Price</th>
                    <th className="py-3 px-4 font-medium text-right">Stock</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E4DD] text-sm">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F9F9F7]/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-12 shrink-0">
                            <ProductImage
                              src={p.imageUrl}
                              alt={p.title}
                              aspectClass="aspect-[4/3]"
                              className="rounded border border-[#E6E4DD]"
                            />
                          </div>
                          <div>
                            <p className="font-medium text-[#141413]">{p.title}</p>
                            <p className="text-xs font-mono text-[#6B6A66]">{p.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#575652]">{p.category}</td>
                      <td className="py-3 px-4 text-right font-mono text-[#141413] tabular-nums">
                        ${p.price.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2 font-mono text-xs tabular-nums">
                          <button
                            type="button"
                            onClick={() => handleQuickStock(p, -1)}
                            disabled={p.stock <= 0}
                            className="w-6 h-6 rounded border border-[#E6E4DD] hover:border-[#141413] disabled:opacity-35"
                          >
                            -
                          </button>
                          <span
                            className={`w-8 text-center font-semibold ${
                              p.stock <= 5 ? 'text-[#D97706]' : 'text-[#141413]'
                            }`}
                          >
                            {p.stock}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuickStock(p, 5)}
                            className="w-6 h-6 rounded border border-[#E6E4DD] hover:border-[#141413]"
                          >
                            +5
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs capitalize">
                        <span
                          className={
                            p.status === 'active'
                              ? 'text-[#15803D] font-medium'
                              : 'text-[#6B6A66]'
                          }
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditProductModal(p)}
                            aria-label={`Edit ${p.title}`}
                            className="p-1.5 text-[#575652] hover:text-[#141413] rounded hover:bg-[#EFECE5]"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id)}
                            aria-label={`Delete ${p.title}`}
                            className="p-1.5 text-[#575652] hover:text-[#DC2626] rounded hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SELLER ORDERS */}
      {tab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-white border border-[#E6E4DD] rounded-xl p-10 text-center text-sm text-[#6B6A66]">
              No customer orders have arrived for {seller.storeName} yet.
            </div>
          ) : (
            orders.map((order) => {
              const nextChoices = NEXT_STATUS_OPTIONS[order.status];
              return (
                <div
                  key={order.id}
                  className="bg-white border border-[#E6E4DD] rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E6E4DD]">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6A66]">
                      <span className="font-mono font-semibold text-[#141413]">
                        #{order.id.slice(-8).toUpperCase()}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Buyer: {order.buyerName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{order.shippingCity}</span>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <span className="font-semibold capitalize text-[#1D4ED8]">{order.status}</span>
                      <span className="font-mono font-semibold text-[#141413] tabular-nums">
                        ${order.subtotal.toFixed(2)} (Fee: ${order.commissionAmount.toFixed(2)})
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
                    <div className="md:col-span-6 space-y-1">
                      {order.items.map((item) => (
                        <p key={item.productId} className="text-[#141413]">
                          {item.title} × {item.quantity}{' '}
                          <span className="font-mono text-[#6B6A66]">
                            (${(item.price * item.quantity).toFixed(2)})
                          </span>
                        </p>
                      ))}
                      <p className="text-[#6B6A66] pt-1">
                        Ship to: {order.shippingAddress}, {order.shippingCity} {order.postalCode} ·{' '}
                        {order.buyerPhone}
                      </p>
                    </div>

                    <div className="md:col-span-6 flex flex-col gap-2">
                      {nextChoices.length > 0 ? (
                        <>
                          <input
                            type="text"
                            maxLength={SCHEMA_LIMITS.TRACKING_NOTE_MAX}
                            value={noteDrafts[order.id] ?? order.trackingNote}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                            }
                            placeholder="Add dispatch or tracking note..."
                            className="w-full px-3 py-1.5 text-xs bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
                          />
                          <div className="flex flex-wrap gap-2">
                            {nextChoices.map((next) => (
                              <button
                                key={next}
                                type="button"
                                disabled={updatingOrderId === order.id}
                                onClick={() => handleAdvanceOrder(order, next)}
                                className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize transition-colors whitespace-nowrap ${
                                  next === 'cancelled'
                                    ? 'border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2]'
                                    : 'bg-[#141413] text-white hover:bg-[#2C2C2A]'
                                }`}
                              >
                                Mark {next}
                              </button>
                            ))}
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-[#6B6A66]">
                          Fulfillment locked in terminal state ({order.status}).
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: STOREFRONT PROFILE */}
      {tab === 'storefront' && (
        <form
          onSubmit={handleUpdateStorefront}
          className="max-w-xl bg-white border border-[#E6E4DD] rounded-xl p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Storefront Name</label>
            <input
              type="text"
              required
              maxLength={SCHEMA_LIMITS.STORE_NAME_MAX}
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Tagline</label>
            <input
              type="text"
              required
              maxLength={SCHEMA_LIMITS.TAGLINE_MAX}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Location</label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.LOCATION_MAX}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
              />
            </div>
          </div>
          {profileMsg && <p className="text-xs text-[#15803D]">{profileMsg}</p>}
          <button
            type="submit"
            disabled={profileSaving}
            className="px-5 py-2.5 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A]"
          >
            {profileSaving ? 'Saving...' : 'Save Storefront Changes'}
          </button>
        </form>
      )}

      {/* ADD / EDIT PRODUCT MODAL */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white w-full max-w-2xl rounded-2xl border border-[#E6E4DD] overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E4DD]">
              <h2 className="text-base font-semibold text-[#141413]">
                {editingId ? 'Edit Product Listing' : 'New Product Listing'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close product form"
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[#F2F1EC]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="overflow-y-auto p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Product Title</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={SCHEMA_LIMITS.TITLE_MAX}
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, category: e.target.value as ProductCategory }))
                    }
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.value as ProductStatus }))
                    }
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  >
                    <option value="active">Active (Published)</option>
                    <option value="draft">Draft (Hidden)</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Price (USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.5"
                    required
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: Number(e.target.value) }))}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Stock Quantity</label>
                  <input
                    type="number"
                    min="0"
                    max="100000"
                    required
                    value={form.stock}
                    onChange={(e) => setForm((f) => ({ ...f, stock: Number(e.target.value) }))}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Brand</label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.BRAND_MAX}
                    value={form.brand}
                    onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">SKU</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={SCHEMA_LIMITS.SKU_MAX}
                    value={form.sku}
                    onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                    placeholder="KRT-102"
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Description</label>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    maxLength={SCHEMA_LIMITS.DESCRIPTION_MAX}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Weight</label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.WEIGHT_MAX}
                    value={form.weight}
                    onChange={(e) => setForm((f) => ({ ...f, weight: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Dimensions</label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.DIMENSIONS_MAX}
                    value={form.dimensions}
                    onChange={(e) => setForm((f) => ({ ...f, dimensions: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Warranty</label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.WARRANTY_MAX}
                    value={form.warranty}
                    onChange={(e) => setForm((f) => ({ ...f, warranty: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3F3E3B] mb-1">
                    Product Image / Studio Preset
                  </label>
                  <input type="file" accept="image/jpeg,image/png,image/webp" disabled={productSaving} onChange={async e => { const file=e.target.files?.[0]; if(!file || !user) return; setProductSaving(true); try {const imageUrl=await uploadProductImage(user,file); setForm(f=>({...f,imageUrl}));} catch(err){setProductError(String(err));} finally {setProductSaving(false);} }} />
                  <select
                    value={form.imageUrl}
                    onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
                  >
                    {form.imageUrl && !STUDIO_IMAGE_PRESETS.some(p=>p.url===form.imageUrl) && <option value={form.imageUrl}>Uploaded image</option>}
                    {STUDIO_IMAGE_PRESETS.map((preset) => (
                      <option key={preset.url} value={preset.url}>
                        {preset.label} Studio Photo
                      </option>
                    ))}
                    <option value="">Minimalist Vector Card</option>
                  </select>
                </div>
              </div>

              {productError && <p className="text-xs text-[#DC2626]">{productError}</p>}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium border border-[#E6E4DD] rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={productSaving}
                  className="px-5 py-2 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] disabled:opacity-50"
                >
                  {productSaving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
