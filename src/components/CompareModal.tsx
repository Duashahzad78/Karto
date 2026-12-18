import { X } from 'lucide-react';
import type { Product } from '../types';
import { ProductImage } from './ProductImage';

interface CompareModalProps {
  products: Product[];
  onClose: () => void;
  onRemove: (productId: string) => void;
  onAddToCart: (product: Product, qty: number) => void;
}

export function CompareModal({ products, onClose, onRemove, onAddToCart }: CompareModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Product Comparison"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-5xl rounded-2xl border border-[#E6E4DD] overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E4DD]">
          <div>
            <h2 className="text-lg font-semibold text-[#141413]">Product Comparison</h2>
            <p className="text-xs text-[#6B6A66]">
              Comparing {products.length} of 3 maximum items side by side
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#575652] hover:bg-[#F2F1EC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-x-auto overflow-y-auto flex-1 p-6">
          {products.length === 0 ? (
            <p className="text-sm text-[#6B6A66] py-12 text-center">
              Select up to 3 products from the catalog to compare pricing, specs, and sellers.
            </p>
          ) : (
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#E6E4DD]">
                  <th className="py-3 pr-4 text-xs font-medium text-[#6B6A66] w-36 align-top">
                    Specification
                  </th>
                  {products.map((p) => (
                    <th key={p.id} className="pb-5 px-3 align-top">
                      <div className="space-y-2.5">
                        <ProductImage
                          src={p.imageUrl}
                          alt={p.title}
                          category={p.category}
                          title={p.title}
                          aspectClass="aspect-[4/3]"
                          className="rounded-lg border border-[#E6E4DD]"
                        />
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs text-[#6B6A66] font-normal">{p.sellerName}</p>
                            <p className="text-sm font-semibold text-[#141413] leading-snug">
                              {p.title}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemove(p.id)}
                            aria-label={`Remove ${p.title} from comparison`}
                            className="p-1 text-[#787772] hover:text-[#141413]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E4DD] text-sm">
                <tr>
                  <td className="py-3 pr-4 text-xs text-[#6B6A66]">Price</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 font-mono font-semibold text-[#141413] tabular-nums">
                      ${p.price.toFixed(2)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs text-[#6B6A66]">Category</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 text-[#3F3E3B]">
                      {p.category}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs text-[#6B6A66]">Brand</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 text-[#3F3E3B]">
                      {p.brand}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs text-[#6B6A66]">Rating</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 font-mono text-[#141413] tabular-nums">
                      {p.ratingAvg > 0 ? `${p.ratingAvg.toFixed(1)} (${p.reviewCount})` : 'New'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs text-[#6B6A66]">Availability</td>
                  {products.map((p) => (
                    <td
                      key={p.id}
                      className={`py-3 px-3 font-medium tabular-nums ${
                        p.stock > 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                      }`}
                    >
                      {p.stock > 0 ? `${p.stock} units` : 'Out of stock'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs text-[#6B6A66]">Dimensions</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 text-[#3F3E3B] tabular-nums">
                      {p.dimensions}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs text-[#6B6A66]">Weight</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 text-[#3F3E3B] tabular-nums">
                      {p.weight}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-xs text-[#6B6A66]">Warranty</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-3 px-3 text-[#3F3E3B]">
                      {p.warranty}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-4 pr-4 text-xs text-[#6B6A66]">Action</td>
                  {products.map((p) => (
                    <td key={p.id} className="py-4 px-3">
                      <button
                        type="button"
                        disabled={p.stock <= 0}
                        onClick={() => onAddToCart(p, 1)}
                        className="w-full py-2 px-3 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] disabled:bg-[#C9C6BE] transition-colors whitespace-nowrap"
                      >
                        {p.stock > 0 ? 'Add to Cart' : 'Sold Out'}
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
