import { useState } from 'react';
import type { User } from 'firebase/auth';
import { updateOrderFulfillment } from '../lib/marketplaceService';
import type { Order, OrderStatus } from '../types';

interface OrdersViewProps {
  user: User | null;
  orders: Order[];
  loading: boolean;
  onSignIn: () => void;
  onRefresh: () => void;
  onBrowseShop: () => void;
}

const TIMELINE_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'placed', label: 'Placed' },
  { status: 'confirmed', label: 'Confirmed' },
  { status: 'packed', label: 'Packed' },
  { status: 'shipped', label: 'Shipped' },
  { status: 'delivered', label: 'Delivered' },
];

const STATUS_INDEX: Record<OrderStatus, number> = {
  placed: 0,
  confirmed: 1,
  packed: 2,
  shipped: 3,
  delivered: 4,
  cancelled: -1,
};

export function OrdersView({
  user,
  orders,
  loading,
  onSignIn,
  onRefresh,
  onBrowseShop,
}: OrdersViewProps) {
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');

  if (!user) {
    return (
      <section className="max-w-3xl mx-auto py-16 px-6 text-center">
        <h1 className="text-2xl font-semibold text-[#141413] mb-2">Order History & Tracking</h1>
        <p className="text-sm text-[#575652] mb-6">
          Sign in with your Google account to view past purchases and live seller fulfillment status.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A]"
        >
          Sign In with Google
        </button>
      </section>
    );
  }

  const filtered = orders.filter((o) => {
    if (filter === 'active') return !['delivered', 'cancelled'].includes(o.status);
    if (filter === 'completed') return ['delivered', 'cancelled'].includes(o.status);
    return true;
  });

  async function handleCancel(order: Order) {
    setCancellingId(order.id);
    try {
      await updateOrderFulfillment(order.id, 'cancelled', 'Cancelled by buyer before seller confirmation.');
      onRefresh();
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <section className="max-w-6xl mx-auto px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E4DD]">
        <div>
          <h1 className="text-2xl font-semibold text-[#141413] tracking-tight">Your Orders</h1>
          <p className="text-sm text-[#6B6A66] mt-1">
            Track shipment progress and review receipts across independent Karto sellers.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#EFECE5] rounded-lg self-start">
          {(
            [
              { id: 'all', label: `All (${orders.length})` },
              { id: 'active', label: 'In Progress' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-[#141413] shadow-xs'
                  : 'text-[#575652] hover:text-[#141413]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-10 space-y-4">
          <div className="h-36 bg-[#EFECE5] rounded-xl animate-pulse" />
          <div className="h-36 bg-[#EFECE5] rounded-xl animate-pulse" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center bg-white border border-[#E6E4DD] rounded-xl mt-6 p-8">
          <p className="text-base font-semibold text-[#141413] mb-1">No orders found</p>
          <p className="text-sm text-[#6B6A66] mb-5">
            Once you complete checkout, your seller-level fulfillment timeline will appear here.
          </p>
          <button
            type="button"
            onClick={onBrowseShop}
            className="px-4 py-2 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A]"
          >
            Browse Marketplace
          </button>
        </div>
      ) : (
        <div className="space-y-5 mt-6">
          {filtered.map((order) => {
            const currentIdx = STATUS_INDEX[order.status];
            return (
              <article
                key={order.id}
                className="bg-white border border-[#E6E4DD] rounded-xl p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E6E4DD]">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B6A66]">
                    <span className="font-mono font-semibold text-[#141413]">
                      Order #{order.id.slice(-8).toUpperCase()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Sold by {order.sellerName}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {order.paymentMethod === 'cod'
                        ? 'Cash on Delivery'
                        : order.paymentMethod === 'card_demo'
                          ? 'Card (Demo)'
                          : 'Wallet (Demo)'}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <span
                      className={`text-xs font-semibold capitalize ${
                        order.status === 'cancelled'
                          ? 'text-[#DC2626]'
                          : order.status === 'delivered'
                            ? 'text-[#15803D]'
                            : 'text-[#1D4ED8]'
                      }`}
                    >
                      Status: {order.status}
                    </span>
                    <span className="text-sm font-mono font-semibold text-[#141413] tabular-nums">
                      ${order.total.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Progress Stepper */}
                {order.status !== 'cancelled' ? (
                  <div>
                    <div className="grid grid-cols-5 gap-2">
                      {TIMELINE_STEPS.map((step, idx) => {
                        const reached = idx <= currentIdx;
                        return (
                          <div key={step.status} className="space-y-1.5">
                            <div
                              className={`h-1.5 rounded-full transition-colors ${
                                reached ? 'bg-[#141413]' : 'bg-[#E6E4DD]'
                              }`}
                            />
                            <p
                              className={`text-[11px] ${
                                reached ? 'text-[#141413] font-medium' : 'text-[#8A8984]'
                              }`}
                            >
                              {step.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                    {order.trackingNote && (
                      <p className="text-xs text-[#575652] mt-3">{order.trackingNote}</p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#DC2626]">
                    {order.trackingNote || 'This order was cancelled.'}
                  </p>
                )}

                {/* Items & Shipping */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2">
                  <div className="md:col-span-8 space-y-2">
                    {order.items.map((item) => (
                      <div
                        key={item.productId}
                        className="flex items-center justify-between text-sm py-1.5 border-b border-[#F2F1EC] last:border-0"
                      >
                        <span className="text-[#141413]">
                          {item.title}{' '}
                          <span className="text-xs font-mono text-[#6B6A66]">×{item.quantity}</span>
                        </span>
                        <span className="font-mono text-xs text-[#3F3E3B] tabular-nums">
                          ${(item.price * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="md:col-span-4 text-xs text-[#575652] space-y-1 md:border-l md:border-[#E6E4DD] md:pl-5">
                    <p className="font-semibold text-[#141413] mb-1">Delivery Address</p>
                    <p>{order.buyerName}</p>
                    <p>{order.shippingAddress}</p>
                    <p>
                      {order.shippingCity}, {order.postalCode}
                    </p>
                    <p className="font-mono">{order.buyerPhone}</p>
                    {order.status === 'placed' && (
                      <button
                        type="button"
                        disabled={cancellingId === order.id}
                        onClick={() => handleCancel(order)}
                        className="mt-3 text-xs font-medium text-[#DC2626] hover:underline disabled:opacity-50"
                      >
                        {cancellingId === order.id ? 'Cancelling...' : 'Cancel Order'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
