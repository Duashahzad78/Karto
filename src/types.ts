export type UserRole = 'customer' | 'seller' | 'owner';
export type SellerStatus = 'pending' | 'approved' | 'suspended';
export type ProductStatus = 'active' | 'draft' | 'archived';
export type PaymentMethod = 'cod' | 'card_demo' | 'wallet_demo';
export type OrderStatus = 'placed' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'cancelled';

export const PRODUCT_CATEGORIES = [
  'Audio',
  'Home & Kitchen',
  'Lighting',
  'Carry & Gear',
  'Workspace',
  'Accessories',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const SCHEMA_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  DISPLAY_NAME_MAX: 80,
  PHOTO_URL_MAX: 500,
  EMAIL_MAX: 160,
  PHONE_MAX: 30,
  ADDRESS_MAX: 240,
  CITY_MAX: 80,
  POSTAL_MAX: 20,
  STORE_NAME_MAX: 80,
  TAGLINE_MAX: 180,
  CATEGORY_MAX: 40,
  LOCATION_MAX: 80,
  TITLE_MAX: 120,
  DESCRIPTION_MAX: 1200,
  BRAND_MAX: 60,
  SKU_MAX: 40,
  IMAGE_URL_MAX: 500,
  WEIGHT_MAX: 40,
  DIMENSIONS_MAX: 60,
  WARRANTY_MAX: 60,
  REVIEW_TITLE_MAX: 100,
  REVIEW_COMMENT_MAX: 800,
  TRACKING_NOTE_MAX: 200,
  MAINTENANCE_NOTICE_MAX: 200,
  MAX_ORDER_ITEMS: 20,
} as const;



export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  updatedAt?: unknown;
}

export interface Seller {
  id: string;
  ownerId: string;
  storeName: string;
  tagline: string;
  category: string;
  location: string;
  status: SellerStatus;
  rating: number;
  totalSales: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  sellerId: string;
  sellerOwnerId: string;
  sellerName: string;
  title: string;
  description: string;
  category: ProductCategory;
  brand: string;
  sku: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  imageUrl: string;
  weight: string;
  dimensions: string;
  warranty: string;
  status: ProductStatus;
  ratingAvg: number;
  reviewCount: number;
  featured: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductReview {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  sellerId: string;
  sellerOwnerId: string;
  sellerName: string;
  title: string;
  price: number;
  quantity: number;
  imageUrl: string;
  addedAt?: unknown;
  updatedAt?: unknown;
}

export interface WishlistItem {
  productId: string;
  title: string;
  category: string;
  price: number;
  imageUrl: string;
  addedAt?: unknown;
}

export interface OrderLineItem {
  productId: string;
  title: string;
  price: number;
  quantity: number;
  imageUrl: string;
}

export interface Order {
  id: string;
  buyerId: string;
  buyerName: string;
  buyerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  postalCode: string;
  sellerId: string;
  sellerOwnerId: string;
  sellerName: string;
  items: OrderLineItem[];
  subtotal: number;
  shippingFee: number;
  commissionRate: number;
  commissionAmount: number;
  total: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  trackingNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MarketplaceSettings {
  commissionRate: number;
  freeShippingThreshold: number;
  flatShippingFee: number;
  maintenanceNotice: string;
  seeded: boolean;
  updatedAt?: unknown;
}

export type ActiveView = 'shop' | 'orders' | 'seller' | 'owner' | 'account';
