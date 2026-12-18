import { getFunctions, httpsCallable } from 'firebase/functions';
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { DEFAULT_MARKETPLACE_SETTINGS, SEED_PRODUCTS, SEED_SELLERS } from '../data/seedCatalog';
import {
  PRODUCT_CATEGORIES,
  SCHEMA_LIMITS,
  type CartItem,
  type MarketplaceSettings,
  type Order,
  type OrderStatus,
  type PaymentMethod,
  type Product,
  type ProductCategory,
  type ProductReview,
  type ProductStatus,
  type Seller,
  type SellerStatus,
  type UserPrivateInfo,
  type UserProfile,
  type WishlistItem,
} from '../types';

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function isOwnerUser(user: User | null): Promise<boolean> {
  return Boolean(user?.emailVerified && (await getDoc(doc(db, 'admins', user.uid))).exists());
}
export async function uploadProductImage(user: User, file: File): Promise<string> {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5*1024*1024) throw new Error('Choose a JPEG, PNG or WebP image under 5 MB.');
  const ref = storageRef(getStorage(), `products/${user.uid}/${crypto.randomUUID()}`);
  await uploadBytes(ref, file, {contentType:file.type});
  return getDownloadURL(ref);
}

// ==================== USER & PRIVATE INFO ====================

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const role = (await isOwnerUser(user)) ? 'owner' : 'customer';
    const displayName = clampString(user.displayName || user.email?.split('@')[0] || 'Karto Member', SCHEMA_LIMITS.DISPLAY_NAME_MAX);
    const payload: Record<string, unknown> = {
      uid: user.uid,
      displayName,
      role,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL) {
      payload.photoURL = clampString(user.photoURL, SCHEMA_LIMITS.PHOTO_URL_MAX);
    }
    await setDoc(ref, payload);

    // Initialize isolated private PII record
    const privateRef = doc(db, 'users', user.uid, 'private', 'info');
    await setDoc(privateRef, {
      uid: user.uid,
      email: clampString(user.email || 'member@karto.app', SCHEMA_LIMITS.EMAIL_MAX),
      phone: '',
      address: '',
      city: '',
      postalCode: '',
      updatedAt: serverTimestamp(),
    });

    return { uid: user.uid, displayName, photoURL: user.photoURL || undefined, role };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getUserPrivateInfo(uid: string): Promise<UserPrivateInfo | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    return snap.exists() ? (snap.data() as UserPrivateInfo) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPrivateInfo(
  uid: string,
  info: { email: string; phone: string; address: string; city: string; postalCode: string },
): Promise<void> {
  const path = `users/${uid}/private/info`;
  try {
    const ref = doc(db, 'users', uid, 'private', 'info');
    const existing = await getDoc(ref);
    const payload = {
      uid,
      email: clampString(info.email, SCHEMA_LIMITS.EMAIL_MAX),
      phone: clampString(info.phone, SCHEMA_LIMITS.PHONE_MAX),
      address: clampString(info.address, SCHEMA_LIMITS.ADDRESS_MAX),
      city: clampString(info.city, SCHEMA_LIMITS.CITY_MAX),
      postalCode: clampString(info.postalCode, SCHEMA_LIMITS.POSTAL_MAX),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==================== MARKETPLACE SETTINGS & SEEDING ====================

export async function fetchMarketplaceSettings(): Promise<MarketplaceSettings> {
  const path = 'settings/marketplace';
  try {
    const snap = await getDoc(doc(db, 'settings', 'marketplace'));
    if (snap.exists()) {
      return snap.data() as MarketplaceSettings;
    }
    return DEFAULT_MARKETPLACE_SETTINGS;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateMarketplaceSettings(
  settings: Omit<MarketplaceSettings, 'updatedAt'>,
): Promise<void> {
  const path = 'settings/marketplace';
  try {
    const ref = doc(db, 'settings', 'marketplace');
    const payload = {
      commissionRate: Math.max(0, Math.min(30, Number(settings.commissionRate))),
      freeShippingThreshold: Math.max(0, Math.min(10000, Number(settings.freeShippingThreshold))),
      flatShippingFee: Math.max(0, Math.min(500, Number(settings.flatShippingFee))),
      maintenanceNotice: clampString(settings.maintenanceNotice, SCHEMA_LIMITS.MAINTENANCE_NOTICE_MAX),
      seeded: Boolean(settings.seeded),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedMarketplaceData(adminUid: string): Promise<void> {
  const path = 'settings/marketplace';
  try {
    const settingsSnap = await getDoc(doc(db, 'settings', 'marketplace'));
    if (settingsSnap.exists() && (settingsSnap.data() as MarketplaceSettings).seeded) {
      return;
    }
    const batch = writeBatch(db);
    // Assign the first demo storefront to the adminUid so the owner can also test Seller fulfillment immediately
    for (let i = 0; i < SEED_SELLERS.length; i++) {
      const s = SEED_SELLERS[i];
      const ownerId = i === 0 ? adminUid : s.ownerId;
      batch.set(doc(db, 'sellers', s.id), {
        ...s,
        ownerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const p of SEED_PRODUCTS) {
      const sellerOwnerId = p.sellerId === SEED_SELLERS[0].id ? adminUid : p.sellerOwnerId;
      const productPayload: Record<string, unknown> = {
        ...p,
        sellerOwnerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (productPayload.compareAtPrice === undefined) {
        delete productPayload.compareAtPrice;
      }
      batch.set(doc(db, 'products', p.id), productPayload);
    }
    batch.set(doc(db, 'settings', 'marketplace'), {
      ...DEFAULT_MARKETPLACE_SETTINGS,
      seeded: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==================== PUBLIC CATALOG & SELLERS ====================

export async function fetchActiveProducts(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), where('status', '==', 'active'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Product);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Product);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchApprovedSellers(): Promise<Seller[]> {
  const path = 'sellers';
  try {
    const q = query(collection(db, path), where('status', '==', 'approved'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Seller);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllSellersAdmin(): Promise<Seller[]> {
  const path = 'sellers';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Seller);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSellerByOwner(ownerId: string): Promise<Seller | null> {
  const path = 'sellers';
  try {
    const q = query(collection(db, path), where('ownerId', '==', ownerId), limit(5));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs[0].data() as Seller;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ==================== CART & WISHLIST ====================

export async function fetchUserCart(uid: string): Promise<CartItem[]> {
  const path = `users/${uid}/cart`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'cart'), limit(30)));
    return snap.docs.map((d) => d.data() as CartItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertUserCartItem(uid: string, product: Product, quantity: number): Promise<void> {
  const path = `users/${uid}/cart/${product.id}`;
  try {
    const ref = doc(db, 'users', uid, 'cart', product.id);
    const clampedQty = Math.max(1, Math.min(99, Math.floor(quantity)));
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        quantity: clampedQty,
        price: Number(product.price),
        title: clampString(product.title, SCHEMA_LIMITS.TITLE_MAX),
        imageUrl: clampString(product.imageUrl || '', SCHEMA_LIMITS.IMAGE_URL_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        productId: product.id,
        sellerId: product.sellerId,
        sellerOwnerId: product.sellerOwnerId,
        sellerName: clampString(product.sellerName, SCHEMA_LIMITS.STORE_NAME_MAX),
        title: clampString(product.title, SCHEMA_LIMITS.TITLE_MAX),
        price: Number(product.price),
        quantity: clampedQty,
        imageUrl: clampString(product.imageUrl || '', SCHEMA_LIMITS.IMAGE_URL_MAX),
        addedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeUserCartItem(uid: string, productId: string): Promise<void> {
  const path = `users/${uid}/cart/${productId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cart', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserWishlist(uid: string): Promise<WishlistItem[]> {
  const path = `users/${uid}/wishlist`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'wishlist'), limit(50)));
    return snap.docs.map((d) => d.data() as WishlistItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleUserWishlist(
  uid: string,
  product: Product,
  currentlyWishlisted: boolean,
): Promise<void> {
  const path = `users/${uid}/wishlist/${product.id}`;
  try {
    const ref = doc(db, 'users', uid, 'wishlist', product.id);
    if (currentlyWishlisted) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        productId: product.id,
        title: clampString(product.title, SCHEMA_LIMITS.TITLE_MAX),
        category: clampString(product.category, SCHEMA_LIMITS.CATEGORY_MAX),
        price: Number(product.price),
        imageUrl: clampString(product.imageUrl || '', SCHEMA_LIMITS.IMAGE_URL_MAX),
        addedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==================== REVIEWS ====================

export async function fetchProductReviews(productId: string): Promise<ProductReview[]> {
  const path = `products/${productId}/reviews`;
  try {
    const snap = await getDocs(query(collection(db, 'products', productId, 'reviews'), limit(50)));
    return snap.docs.map((d) => d.data() as ProductReview);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitProductReview(
  product: Product,
  user: User,
  input: { rating: number; title: string; comment: string; verifiedPurchase: boolean },
  existingReviews: ProductReview[],
): Promise<void> {
  const reviewPath = `products/${product.id}/reviews/${user.uid}`;
  try {
    const batch = writeBatch(db);
    const reviewRef = doc(db, 'products', product.id, 'reviews', user.uid);
    const alreadyReviewed = existingReviews.some((r) => r.userId === user.uid);
    const ratingInt = Math.max(1, Math.min(5, Math.round(input.rating)));

    if (alreadyReviewed) {
      batch.update(reviewRef, {
        rating: ratingInt,
        title: clampString(input.title, SCHEMA_LIMITS.REVIEW_TITLE_MAX),
        comment: clampString(input.comment, SCHEMA_LIMITS.REVIEW_COMMENT_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(reviewRef, {
        id: user.uid,
        productId: product.id,
        userId: user.uid,
        authorName: clampString(user.displayName || 'Karto Buyer', SCHEMA_LIMITS.DISPLAY_NAME_MAX),
        rating: ratingInt,
        title: clampString(input.title, SCHEMA_LIMITS.REVIEW_TITLE_MAX),
        comment: clampString(input.comment, SCHEMA_LIMITS.REVIEW_COMMENT_MAX),
        verifiedPurchase: Boolean(input.verifiedPurchase),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Recompute aggregate product rating atomically in the same batch (Pillar 7)
    const otherReviews = existingReviews.filter((r) => r.userId !== user.uid);
    const nextCount = otherReviews.length + 1;
    const sum = otherReviews.reduce((acc, r) => acc + r.rating, 0) + ratingInt;
    const nextAvg = Math.round((sum / nextCount) * 10) / 10;

    batch.update(doc(db, 'products', product.id), {
      ratingAvg: nextAvg,
      reviewCount: nextCount,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, reviewPath);
  }
}

// ==================== CHECKOUT & ORDERS ====================

export async function placeMarketplaceOrder(params: {
  buyer: User;
  cartItems: CartItem[];
  productsMap: Map<string, Product>;
  settings: MarketplaceSettings;
  shipping: {
    buyerName: string;
    buyerPhone: string;
    shippingAddress: string;
    shippingCity: string;
    postalCode: string;
    paymentMethod: PaymentMethod;
  };
}): Promise<Order[]> {
  const call = httpsCallable<unknown, Order[]>(getFunctions(), 'checkout');
  const items = params.cartItems.map(({productId, quantity}) => ({productId, quantity}));
  const key = `karto_checkout_${params.buyer.uid}`;
  const fingerprint = JSON.stringify({items, shipping:params.shipping});
  let pending: {fingerprint:string; requestId:string} | null = null;
  try { pending = JSON.parse(sessionStorage.getItem(key) || 'null'); } catch {}
  const requestId = pending?.fingerprint === fingerprint ? pending.requestId : crypto.randomUUID();
  sessionStorage.setItem(key, JSON.stringify({fingerprint, requestId}));
  const result = await call({items, shipping:params.shipping, requestId});
  sessionStorage.removeItem(key);
  return result.data;
}

export async function fetchBuyerOrders(uid: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), where('buyerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSellerOrders(sellerOwnerId: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), where('sellerOwnerId', '==', sellerOwnerId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllOrdersAdmin(): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderFulfillment(
  orderId: string,
  status: OrderStatus,
  trackingNote: string,
): Promise<void> {
  await httpsCallable(getFunctions(), 'fulfillOrder')({orderId,status,trackingNote});
}

// ==================== SELLER WORKFLOWS ====================

export async function registerSellerStorefront(
  user: User,
  input: { storeName: string; tagline: string; category: string; location: string },
  autoApproveAdmin = false,
): Promise<Seller> {
  const sellerId = user.uid;
  const path = `sellers/${sellerId}`;
  try {
    const payload: Seller = {
      id: sellerId,
      ownerId: user.uid,
      storeName: clampString(input.storeName, SCHEMA_LIMITS.STORE_NAME_MAX),
      tagline: clampString(input.tagline, SCHEMA_LIMITS.TAGLINE_MAX),
      category: clampString(input.category, SCHEMA_LIMITS.CATEGORY_MAX),
      location: clampString(input.location, SCHEMA_LIMITS.LOCATION_MAX),
      status: autoApproveAdmin ? 'approved' : 'pending',
      rating: 5.0,
      totalSales: 0,
    };
    await setDoc(doc(db, 'sellers', sellerId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSellerProfile(
  sellerId: string,
  input: { storeName: string; tagline: string; category: string; location: string },
): Promise<void> {
  const path = `sellers/${sellerId}`;
  try {
    await updateDoc(doc(db, 'sellers', sellerId), {
      storeName: clampString(input.storeName, SCHEMA_LIMITS.STORE_NAME_MAX),
      tagline: clampString(input.tagline, SCHEMA_LIMITS.TAGLINE_MAX),
      category: clampString(input.category, SCHEMA_LIMITS.CATEGORY_MAX),
      location: clampString(input.location, SCHEMA_LIMITS.LOCATION_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchSellerProducts(sellerOwnerId: string): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), where('sellerOwnerId', '==', sellerOwnerId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Product);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface ProductFormInput {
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
}

export async function createSellerProduct(seller: Seller, input: ProductFormInput): Promise<Product> {
  const id = makeSafeId('prod');
  const path = `products/${id}`;
  try {
    const validCategory = PRODUCT_CATEGORIES.includes(input.category) ? input.category : 'Accessories';
    const base: Record<string, unknown> = {
      id,
      sellerId: seller.id,
      sellerOwnerId: seller.ownerId,
      sellerName: clampString(seller.storeName, SCHEMA_LIMITS.STORE_NAME_MAX),
      title: clampString(input.title, SCHEMA_LIMITS.TITLE_MAX),
      description: clampString(input.description, SCHEMA_LIMITS.DESCRIPTION_MAX),
      category: validCategory,
      brand: clampString(input.brand || seller.storeName, SCHEMA_LIMITS.BRAND_MAX),
      sku: clampString(input.sku || id.toUpperCase(), SCHEMA_LIMITS.SKU_MAX),
      price: Math.max(0.5, Number(input.price)),
      stock: Math.max(0, Math.floor(Number(input.stock))),
      imageUrl: clampString(input.imageUrl || '', SCHEMA_LIMITS.IMAGE_URL_MAX),
      weight: clampString(input.weight || '500 g', SCHEMA_LIMITS.WEIGHT_MAX),
      dimensions: clampString(input.dimensions || 'Standard', SCHEMA_LIMITS.DIMENSIONS_MAX),
      warranty: clampString(input.warranty || '1-year warranty', SCHEMA_LIMITS.WARRANTY_MAX),
      status: input.status,
      ratingAvg: 0,
      reviewCount: 0,
      featured: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.compareAtPrice && Number(input.compareAtPrice) > 0) {
      base.compareAtPrice = Number(input.compareAtPrice);
    }
    await setDoc(doc(db, 'products', id), base);
    return base as unknown as Product;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSellerProduct(productId: string, input: ProductFormInput): Promise<void> {
  const path = `products/${productId}`;
  try {
    const validCategory = PRODUCT_CATEGORIES.includes(input.category) ? input.category : 'Accessories';
    const payload: Record<string, unknown> = {
      title: clampString(input.title, SCHEMA_LIMITS.TITLE_MAX),
      description: clampString(input.description, SCHEMA_LIMITS.DESCRIPTION_MAX),
      category: validCategory,
      brand: clampString(input.brand, SCHEMA_LIMITS.BRAND_MAX),
      sku: clampString(input.sku, SCHEMA_LIMITS.SKU_MAX),
      price: Math.max(0.5, Number(input.price)),
      stock: Math.max(0, Math.floor(Number(input.stock))),
      imageUrl: clampString(input.imageUrl || '', SCHEMA_LIMITS.IMAGE_URL_MAX),
      weight: clampString(input.weight, SCHEMA_LIMITS.WEIGHT_MAX),
      dimensions: clampString(input.dimensions, SCHEMA_LIMITS.DIMENSIONS_MAX),
      warranty: clampString(input.warranty, SCHEMA_LIMITS.WARRANTY_MAX),
      status: input.status,
      updatedAt: serverTimestamp(),
    };
    if (input.compareAtPrice !== undefined && Number(input.compareAtPrice) > 0) {
      payload.compareAtPrice = Number(input.compareAtPrice);
    }
    await updateDoc(doc(db, 'products', productId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSellerProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {status:'archived', updatedAt:serverTimestamp()});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==================== OWNER / ADMIN ACTIONS ====================

export async function updateSellerStatusAdmin(sellerId: string, status: SellerStatus): Promise<void> {
  const path = `sellers/${sellerId}`;
  try {
    await updateDoc(doc(db, 'sellers', sellerId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProductAdminFlags(
  productId: string,
  changes: { status?: ProductStatus; featured?: boolean },
): Promise<void> {
  const path = `products/${productId}`;
  try {
    await updateDoc(doc(db, 'products', productId), {
      ...changes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
