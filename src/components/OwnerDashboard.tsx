import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchAllSellersAdmin,
  seedMarketplaceData,
  updateMarketplaceSettings,
  updateOrderFulfillment,
  updateProductAdminFlags,
  updateSellerStatusAdmin,
} from '../lib/marketplaceService';
import {
  SCHEMA_LIMITS,
  type MarketplaceSettings,
  type Order,
  type OrderStatus,
  type Product,
  type Seller,
  type SellerStatus,
} from '../types';

interface OwnerDashboardProps {
  user: User | null;
  isOwner: boolean;
  settings: MarketplaceSettings;
  onSignIn: () => void;
  onMarketplaceUpdated: () => void;
}

export function OwnerDashboard({
  user,
  isOwner,
  settings,
  onSignIn,
  onMarketplaceUpdated,
}: OwnerDashboardProps) {
  const [tab, setTab] = useState<'sellers' | 'catalog' | 'orders' | 'settings'>('sellers');
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Settings form state
  const [commissionRate, setCommissionRate] = useState(settings.commissionRate);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(
    settings.freeShippingThreshold,
  );
  const [flatShippingFee, setFlatShippingFee] = useState(settings.flatShippingFee);
  const [maintenanceNotice, setMaintenanceNotice] = useState(settings.maintenanceNotice);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  useEffect(() => {
    setCommissionRate(settings.commissionRate);
    setFreeShippingThreshold(settings.freeShippingThreshold);
    setFlatShippingFee(settings.flatShippingFee);
    setMaintenanceNotice(settings.maintenanceNotice);
  }, [settings]);

  async function loadAdminData() {
    if (!isOwner) return;
    setLoading(true);
    try {
      const [s, p, o] = await Promise.all([
        fetchAllSellersAdmin(),
        fetchAllProductsAdmin(),
        fetchAllOrdersAdmin(),
      ]);
      setSellers(s);
      setProducts(p);
      setOrders(o);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isOwner) {
      void loadAdminData();
    }
  }, [isOwner]);

  if (!user) {
    return (
      <section className="max-w-2xl mx-auto px-6 py-16 text-center">
        <h1 className="text-2xl font-semibold text-[#141413] mb-2">Marketplace Owner Console</h1>
        <p className="text-sm text-[#575652] mb-6">
          Sign in with the verified platform owner account to approve sellers, oversee the global
          catalog, monitor orders, and configure commission rates.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A]"
        >
          Sign In as Owner
        </button>
      </section>
    );
  }

  if (!isOwner) {
    return (
      <section className="max-w-2xl mx-auto px-6 py-16">
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-8 space-y-2">
          <p className="text-xs font-medium text-[#DC2626]">Role-Based Access Restricted</p>
          <h1 className="text-xl font-semibold text-[#141413]">Owner Privileges Required</h1>
          <p className="text-sm text-[#575652] leading-relaxed">
            You are signed in as <span className="font-mono text-[#141413]">{user.email}</span>.
            Owner console operations are strictly protected by Firestore security rules for the
            verified marketplace owner (administrator role required).
          </p>
        </div>
      </section>
    );
  }

  const gmv = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.total, 0);
  const commissionRevenue = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.commissionAmount, 0);
  const pendingSellersCount = sellers.filter((s) => s.status === 'pending').length;

  async function handleSeedCatalog() {
    if (!user) return;
    setSeeding(true);
    try {
      await seedMarketplaceData(user.uid);
      await loadAdminData();
      onMarketplaceUpdated();
    } finally {
      setSeeding(false);
    }
  }

  async function handleSellerStatus(sellerId: string, nextStatus: SellerStatus) {
    await updateSellerStatusAdmin(sellerId, nextStatus);
    await loadAdminData();
    onMarketplaceUpdated();
  }

  async function handleProductToggle(
    productId: string,
    changes: { status?: Product['status']; featured?: boolean },
  ) {
    await updateProductAdminFlags(productId, changes);
    await loadAdminData();
    onMarketplaceUpdated();
  }

  async function handleAdminOrderStatus(orderId: string, status: OrderStatus) {
    await updateOrderFulfillment(orderId, status, `Status updated to ${status} by Platform Owner.`);
    await loadAdminData();
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg(null);
    try {
      await updateMarketplaceSettings({
        commissionRate,
        freeShippingThreshold,
        flatShippingFee,
        maintenanceNotice,
        seeded: settings.seeded,
      });
      setSettingsMsg('Marketplace configuration saved.');
      onMarketplaceUpdated();
    } finally {
      setSavingSettings(false);
    }
  }

  return (
    <section className="max-w-7xl mx-auto px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E4DD]">
        <div>
          <p className="text-xs text-[#6B6A66] mb-1">Platform Governance · {user.email}</p>
          <h1 className="text-2xl font-semibold text-[#141413] tracking-tight">
            Marketplace Owner Console
          </h1>
        </div>
        {!settings.seeded && (
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedCatalog}
            className="px-4 py-2.5 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] disabled:opacity-50 self-start sm:self-auto whitespace-nowrap"
          >
            {seeding ? 'Seeding Firestore...' : 'Initialize Live Catalog (10 Docs)'}
          </button>
        )}
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
          <p className="text-xs text-[#6B6A66]">Marketplace GMV</p>
          <p className="text-2xl font-mono font-semibold text-[#141413] mt-1 tabular-nums">
            ${gmv.toFixed(2)}
          </p>
          <p className="text-xs text-[#6B6A66] mt-1 tabular-nums">{orders.length} total orders</p>
        </div>
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
          <p className="text-xs text-[#6B6A66]">Commission Earned</p>
          <p className="text-2xl font-mono font-semibold text-[#15803D] mt-1 tabular-nums">
            ${commissionRevenue.toFixed(2)}
          </p>
          <p className="text-xs text-[#6B6A66] mt-1 tabular-nums">
            Current rate {settings.commissionRate}%
          </p>
        </div>
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
          <p className="text-xs text-[#6B6A66]">Verified Sellers</p>
          <p className="text-2xl font-mono font-semibold text-[#141413] mt-1 tabular-nums">
            {sellers.filter((s) => s.status === 'approved').length}
          </p>
          <p className="text-xs text-[#6B6A66] mt-1 tabular-nums">
            {pendingSellersCount} pending approval
          </p>
        </div>
        <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
          <p className="text-xs text-[#6B6A66]">Catalog Products</p>
          <p className="text-2xl font-mono font-semibold text-[#141413] mt-1 tabular-nums">
            {products.filter((p) => p.status === 'active').length}
          </p>
          <p className="text-xs text-[#6B6A66] mt-1 tabular-nums">{products.length} total records</p>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EFECE5] rounded-lg flex-wrap">
        {(
          [
            { id: 'sellers', label: `Sellers (${sellers.length})` },
            { id: 'catalog', label: `Catalog (${products.length})` },
            { id: 'orders', label: `Global Orders (${orders.length})` },
            { id: 'settings', label: 'Commission & Settings' },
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

      {/* TAB 1: SELLERS */}
      {tab === 'sellers' && (
        <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-sm text-[#6B6A66]">Loading sellers...</div>
          ) : sellers.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6B6A66]">
              No seller storefronts yet. Click "Initialize Live Catalog" above to seed starter
              sellers and products into Firestore.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b border-[#E6E4DD] bg-[#F9F9F7] text-xs text-[#6B6A66]">
                    <th className="py-3 px-4 font-medium">Storefront</th>
                    <th className="py-3 px-4 font-medium">Category</th>
                    <th className="py-3 px-4 font-medium">Location</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Governance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E4DD] text-sm">
                  {sellers.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F9F9F7]/70">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#141413]">{s.storeName}</p>
                        <p className="text-xs text-[#6B6A66] line-clamp-1">{s.tagline}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#575652]">{s.category}</td>
                      <td className="py-3 px-4 text-xs text-[#575652]">{s.location}</td>
                      <td className="py-3 px-4 text-xs font-medium capitalize">
                        <span
                          className={
                            s.status === 'approved'
                              ? 'text-[#15803D]'
                              : s.status === 'pending'
                                ? 'text-[#D97706]'
                                : 'text-[#DC2626]'
                          }
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {s.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleSellerStatus(s.id, 'approved')}
                            className="px-3 py-1 text-xs font-medium bg-[#141413] text-white rounded-md hover:bg-[#2C2C2A]"
                          >
                            Approve
                          </button>
                        )}
                        {s.status !== 'suspended' && (
                          <button
                            type="button"
                            onClick={() => handleSellerStatus(s.id, 'suspended')}
                            className="px-3 py-1 text-xs font-medium border border-[#FECACA] text-[#DC2626] rounded-md hover:bg-[#FEF2F2]"
                          >
                            Suspend
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CATALOG OVERSIGHT */}
      {tab === 'catalog' && (
        <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
          {products.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6B6A66]">No products in Firestore yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#E6E4DD] bg-[#F9F9F7] text-xs text-[#6B6A66]">
                    <th className="py-3 px-4 font-medium">Product</th>
                    <th className="py-3 px-4 font-medium">Seller</th>
                    <th className="py-3 px-4 font-medium text-right">Price</th>
                    <th className="py-3 px-4 font-medium text-right">Stock</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E4DD] text-sm">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F9F9F7]/70">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#141413]">{p.title}</p>
                        <p className="text-xs text-[#6B6A66]">
                          {p.category} · {p.featured ? 'Featured' : 'Standard'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#575652]">{p.sellerName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        ${p.price.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{p.stock}</td>
                      <td className="py-3 px-4 text-xs capitalize">
                        <span
                          className={
                            p.status === 'active' ? 'text-[#15803D] font-medium' : 'text-[#6B6A66]'
                          }
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleProductToggle(p.id, { featured: !p.featured })}
                          className="px-2.5 py-1 text-xs border border-[#E6E4DD] rounded-md hover:border-[#141413]"
                        >
                          {p.featured ? 'Unfeature' : 'Feature'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleProductToggle(p.id, {
                              status: p.status === 'active' ? 'archived' : 'active',
                            })
                          }
                          className="px-2.5 py-1 text-xs border border-[#E6E4DD] rounded-md hover:border-[#141413]"
                        >
                          {p.status === 'active' ? 'Archive' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GLOBAL ORDERS */}
      {tab === 'orders' && (
        <div className="bg-white border border-[#E6E4DD] rounded-xl overflow-hidden">
          {orders.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6B6A66]">
              No marketplace orders recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-[#E6E4DD] bg-[#F9F9F7] text-xs text-[#6B6A66]">
                    <th className="py-3 px-4 font-medium">Order ID</th>
                    <th className="py-3 px-4 font-medium">Buyer</th>
                    <th className="py-3 px-4 font-medium">Seller</th>
                    <th className="py-3 px-4 font-medium text-right">Total</th>
                    <th className="py-3 px-4 font-medium text-right">Commission</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E4DD] text-sm">
                  {orders.map((o) => (
                    <tr key={o.id} className="hover:bg-[#F9F9F7]/70">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#141413]">
                        #{o.id.slice(-8).toUpperCase()}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#575652]">
                        {o.buyerName} · {o.shippingCity}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#575652]">{o.sellerName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        ${o.total.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#15803D] tabular-nums">
                        ${o.commissionAmount.toFixed(2)}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={o.status}
                          onChange={(e) =>
                            handleAdminOrderStatus(o.id, e.target.value as OrderStatus)
                          }
                          aria-label={`Order status for ${o.id}`}
                          className="text-xs px-2 py-1 bg-[#F9F9F7] border border-[#E6E4DD] rounded-md"
                        >
                          {(['placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'] as const).map(
                            (st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ),
                          )}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: COMMISSION & SETTINGS */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-xl bg-white border border-[#E6E4DD] rounded-xl p-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#3F3E3B] mb-1">
                Commission (%)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="30"
                required
                value={commissionRate}
                onChange={(e) => setCommissionRate(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3F3E3B] mb-1">
                Free Ship ($)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                max="10000"
                required
                value={freeShippingThreshold}
                onChange={(e) => setFreeShippingThreshold(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#3F3E3B] mb-1">
                Flat Ship ($)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="500"
                required
                value={flatShippingFee}
                onChange={(e) => setFlatShippingFee(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#3F3E3B] mb-1">
              Optional Storefront Announcement (max 200 chars)
            </label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.MAINTENANCE_NOTICE_MAX}
              value={maintenanceNotice}
              onChange={(e) => setMaintenanceNotice(e.target.value)}
              placeholder="Leave blank to hide banner"
              className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg"
            />
          </div>

          {settingsMsg && <p className="text-xs text-[#15803D]">{settingsMsg}</p>}

          <button
            type="submit"
            disabled={savingSettings}
            className="px-5 py-2.5 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] disabled:opacity-50"
          >
            {savingSettings ? 'Saving Configuration...' : 'Save Commission & Shipping Settings'}
          </button>
        </form>
      )}
    </section>
  );
}
