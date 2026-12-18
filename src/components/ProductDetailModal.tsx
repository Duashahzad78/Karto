import { useEffect, useState } from 'react';
import { Check, Heart, Minus, Plus, Scale, Star, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { fetchProductReviews, submitProductReview } from '../lib/marketplaceService';
import { SCHEMA_LIMITS, type Product, type ProductReview } from '../types';
import { ProductImage } from './ProductImage';

interface ProductDetailModalProps {
  product: Product;
  user: User | null;
  isLiveCatalog: boolean;
  isWishlisted: boolean;
  isCompared: boolean;
  hasPurchased: boolean;
  onClose: () => void;
  onAddToCart: (product: Product, qty: number) => void;
  onToggleWishlist: (product: Product) => void;
  onToggleCompare: (product: Product) => void;
  onSignIn: () => void;
  onReviewSubmitted: () => void;
}

export function ProductDetailModal({
  product,
  user,
  isLiveCatalog,
  isWishlisted,
  isCompared,
  hasPurchased,
  onClose,
  onAddToCart,
  onToggleWishlist,
  onToggleCompare,
  onSignIn,
  onReviewSubmitted,
}: ProductDetailModalProps) {
  const [qty, setQty] = useState(1);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!isLiveCatalog) {
      setReviews([]);
      return;
    }
    setLoadingReviews(true);
    fetchProductReviews(product.id)
      .then((list) => {
        if (!active) return;
        setReviews(list);
        const mine = user ? list.find((r) => r.userId === user.uid) : undefined;
        if (mine) {
          setRating(mine.rating);
          setTitle(mine.title);
          setComment(mine.comment);
        }
      })
      .finally(() => {
        if (active) setLoadingReviews(false);
      });
    return () => {
      active = false;
    };
  }, [product.id, isLiveCatalog, user]);

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onSignIn();
      return;
    }
    if (!isLiveCatalog) {
      setFeedback('Initialize the live Firestore catalog in Owner Console before posting reviews.');
      return;
    }
    if (title.trim().length < 2 || comment.trim().length < 5) {
      setFeedback('Please enter a short headline and at least 5 characters for your review.');
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await submitProductReview(
        product,
        user,
        { rating, title, comment, verifiedPurchase: hasPurchased },
        reviews,
      );
      const refreshed = await fetchProductReviews(product.id);
      setReviews(refreshed);
      setFeedback('Your review has been saved.');
      onReviewSubmitted();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save review.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-0 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={product.title}
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-5xl sm:rounded-2xl border border-[#E6E4DD] overflow-hidden max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6E4DD] shrink-0">
          <div className="flex items-center gap-2 text-xs text-[#6B6A66] truncate">
            <span>{product.category}</span>
            <span aria-hidden="true">·</span>
            <span>{product.sellerName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{product.sku}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#575652] hover:text-[#141413] hover:bg-[#F2F1EC] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1">
          {/* Contiguous Purchase Module */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 p-6 sm:p-8 border-b border-[#E6E4DD]">
            <div className="lg:col-span-7">
              <ProductImage
                src={product.imageUrl}
                alt={product.title}
                category={product.category}
                title={product.title}
                aspectClass="aspect-[4/3]"
                className="rounded-xl border border-[#E6E4DD]"
              />
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-[#6B6A66] mb-1.5">
                  {product.brand} · Sold by {product.sellerName}
                </p>
                <h2 className="text-2xl font-semibold text-[#141413] tracking-tight leading-snug mb-3">
                  {product.title}
                </h2>

                <div className="flex items-baseline gap-3 mb-4">
                  <span className="text-2xl font-mono font-semibold text-[#141413] tabular-nums">
                    ${product.price.toFixed(2)}
                  </span>
                  {product.compareAtPrice && product.compareAtPrice > product.price && (
                    <span className="text-sm font-mono text-[#8A8984] line-through tabular-nums">
                      ${product.compareAtPrice.toFixed(2)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs text-[#575652] mb-5">
                  <span className="inline-flex items-center gap-1 font-medium text-[#141413]">
                    <Star className="w-3.5 h-3.5 fill-[#141413] text-[#141413]" />
                    <span className="tabular-nums">
                      {product.ratingAvg > 0 ? product.ratingAvg.toFixed(1) : 'New'}
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{product.reviewCount} reviews</span>
                  <span aria-hidden="true">·</span>
                  <span className={product.stock > 0 ? 'text-[#15803D] font-medium' : 'text-[#DC2626] font-medium'}>
                    {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
                  </span>
                </div>

                <p className="text-sm text-[#4B4A46] leading-relaxed mb-6">{product.description}</p>

                {/* Technical Specs Table */}
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 py-4 border-y border-[#E6E4DD] text-xs mb-6">
                  <div>
                    <dt className="text-[#787772]">Dimensions</dt>
                    <dd className="text-[#141413] font-medium mt-0.5 tabular-nums">{product.dimensions}</dd>
                  </div>
                  <div>
                    <dt className="text-[#787772]">Weight</dt>
                    <dd className="text-[#141413] font-medium mt-0.5 tabular-nums">{product.weight}</dd>
                  </div>
                  <div>
                    <dt className="text-[#787772]">Warranty</dt>
                    <dd className="text-[#141413] font-medium mt-0.5">{product.warranty}</dd>
                  </div>
                  <div>
                    <dt className="text-[#787772]">Fulfillment</dt>
                    <dd className="text-[#141413] font-medium mt-0.5">Cash on Delivery available</dd>
                  </div>
                </dl>
              </div>

              {/* Action Controls */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center border border-[#D8D5CC] rounded-lg bg-[#F9F9F7]">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      disabled={qty <= 1}
                      aria-label="Decrease quantity"
                      className="w-10 h-10 flex items-center justify-center text-[#141413] disabled:opacity-35"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-sm font-mono tabular-nums">{qty}</span>
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}
                      disabled={qty >= product.stock}
                      aria-label="Increase quantity"
                      className="w-10 h-10 flex items-center justify-center text-[#141413] disabled:opacity-35"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={() => {
                      onAddToCart(product, qty);
                      onClose();
                    }}
                    className="flex-1 h-10 px-5 text-sm font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] disabled:bg-[#C9C6BE] transition-colors whitespace-nowrap"
                  >
                    {product.stock > 0
                      ? `Add to Cart · $${(product.price * qty).toFixed(2)}`
                      : 'Out of Stock'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(product)}
                    className={`h-10 px-3 text-xs font-medium rounded-lg border transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap ${
                      isWishlisted
                        ? 'border-[#141413] bg-[#F2F1EC] text-[#141413]'
                        : 'border-[#E6E4DD] text-[#575652] hover:border-[#141413] hover:text-[#141413]'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-[#141413]' : ''}`} />
                    {isWishlisted ? 'Saved in Wishlist' : 'Save to Wishlist'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleCompare(product)}
                    className={`h-10 px-3 text-xs font-medium rounded-lg border transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap ${
                      isCompared
                        ? 'border-[#141413] bg-[#F2F1EC] text-[#141413]'
                        : 'border-[#E6E4DD] text-[#575652] hover:border-[#141413] hover:text-[#141413]'
                    }`}
                  >
                    {isCompared ? <Check className="w-3.5 h-3.5" /> : <Scale className="w-3.5 h-3.5" />}
                    {isCompared ? 'In Comparison' : 'Compare Spec'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Customer Reviews Section */}
          <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 bg-[#F9F9F7]">
            <div className="lg:col-span-5">
              <h3 className="text-base font-semibold text-[#141413] mb-1">Write a Review</h3>
              <p className="text-xs text-[#6B6A66] mb-4">
                Share build quality, delivery speed, and day-to-day performance with other shoppers.
              </p>

              {!user ? (
                <div className="bg-white border border-[#E6E4DD] rounded-xl p-5">
                  <p className="text-sm text-[#4B4A46] mb-3">
                    Sign in with Google to leave a product review.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-4 py-2 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] transition-colors whitespace-nowrap"
                  >
                    Sign In to Review
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleReviewSubmit}
                  className="bg-white border border-[#E6E4DD] rounded-xl p-5 space-y-3.5"
                >
                  <div>
                    <label className="block text-xs font-medium text-[#3F3E3B] mb-1.5">Rating</label>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRating(n)}
                          aria-label={`Rate ${n} stars`}
                          className="p-1.5 rounded hover:bg-[#F2F1EC] transition-colors"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              n <= rating ? 'fill-[#141413] text-[#141413]' : 'text-[#C9C6BE]'
                            }`}
                          />
                        </button>
                      ))}
                      <span className="text-xs font-mono text-[#6B6A66] ml-1 tabular-nums">
                        {rating}.0 / 5
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Headline</label>
                    <input
                      type="text"
                      required
                      maxLength={SCHEMA_LIMITS.REVIEW_TITLE_MAX}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Concise summary of your experience"
                      className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#3F3E3B] mb-1">Review</label>
                    <textarea
                      rows={3}
                      required
                      maxLength={SCHEMA_LIMITS.REVIEW_COMMENT_MAX}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="What stood out about the build quality or seller service?"
                      className="w-full px-3 py-2 text-sm bg-[#F9F9F7] border border-[#E6E4DD] rounded-lg focus:outline-none focus:border-[#141413]"
                    />
                  </div>

                  {feedback && <p className="text-xs text-[#3F3E3B]">{feedback}</p>}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 text-xs font-medium bg-[#141413] text-white rounded-lg hover:bg-[#2C2C2A] disabled:opacity-50 transition-colors"
                  >
                    {submitting ? 'Saving Review...' : 'Submit Review'}
                  </button>
                </form>
              )}
            </div>

            <div className="lg:col-span-7">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-[#141413]">
                  Customer Reviews ({reviews.length})
                </h3>
              </div>

              {loadingReviews ? (
                <div className="space-y-3">
                  <div className="h-24 bg-[#EFECE5] rounded-xl animate-pulse" />
                  <div className="h-24 bg-[#EFECE5] rounded-xl animate-pulse" />
                </div>
              ) : reviews.length === 0 ? (
                <div className="bg-white border border-[#E6E4DD] rounded-xl p-6 text-sm text-[#6B6A66]">
                  No written customer reviews yet for this listing. Be the first verified shopper to
                  share feedback.
                </div>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="bg-white border border-[#E6E4DD] rounded-xl p-5"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 text-xs text-[#6B6A66]">
                          <span className="font-medium text-[#141413]">{rev.authorName}</span>
                          {rev.verifiedPurchase && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#15803D] font-medium">Verified Purchase</span>
                            </>
                          )}
                        </div>
                        <span className="text-xs font-mono text-[#141413] tabular-nums">
                          {rev.rating}.0 / 5
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-[#141413] mb-1">{rev.title}</h4>
                      <p className="text-sm text-[#4B4A46] leading-relaxed">{rev.comment}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
