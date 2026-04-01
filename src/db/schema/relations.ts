// db/schema/relations.ts
import { relations } from "drizzle-orm";
import { users }              from "./users";
import { addresses }          from "./addresses";
import { products }           from "./products";
import { cartItems }          from "./cartItems";
import { orders, orderItems } from "./orders";
import { reviews }            from "./reviews";
import { wishlist }           from "./wishlists";
import { sessions }           from "./sessions";
import { savedCarts }         from "./savedCarts";
import { affiliates }         from "./affiliates";
import { affiliateProducts }  from "./affiliateProducts";
import { blogCategories, blogPosts } from "./blog";

// ── Users ─────────────────────────────────────────────────────────────────────
export const usersRelations = relations(users, ({ one, many }) => ({
  savedCart:        one(savedCarts, {
    fields:     [users.userId],
    references: [savedCarts.userId],
  }),
  addresses:        many(addresses),
  cartItems:        many(cartItems),
  orders:           many(orders),
  reviews:          many(reviews),
  wishlistItems:    many(wishlist),
  productsAsSeller: many(products, { relationName: "seller" }),
}));

// ── Addresses ─────────────────────────────────────────────────────────────────
export const addressesRelations = relations(addresses, ({ one }) => ({
  user: one(users, {
    fields:     [addresses.userId],
    references: [users.userId],
  }),
}));

// ── Products ──────────────────────────────────────────────────────────────────
export const productsRelations = relations(products, ({ one, many }) => ({
  seller: one(users, {
    fields:       [products.sellerId],
    references:   [users.userId],
    relationName: "seller",
  }),
  cartItems:        many(cartItems),
  orderItems:       many(orderItems),
  reviews:          many(reviews),
  wishlistItems:    many(wishlist),
  affiliateProducts: many(affiliateProducts), // ← NEW
}));

// ── Cart Items ────────────────────────────────────────────────────────────────
export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  user: one(users, {
    fields:     [cartItems.userId],
    references: [users.userId],
  }),
  product: one(products, {
    fields:     [cartItems.productId],
    references: [products.productId],
  }),
}));

// ── Saved Carts ───────────────────────────────────────────────────────────────
export const savedCartsRelations = relations(savedCarts, ({ one }) => ({
  user: one(users, {
    fields:     [savedCarts.userId],
    references: [users.userId],
  }),
}));

// ── Orders ────────────────────────────────────────────────────────────────────
export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, {
    fields:     [orders.userId],
    references: [users.userId],
  }),
  orderItems: many(orderItems),
  reviews:    many(reviews),
}));

// ── Order Items ───────────────────────────────────────────────────────────────
export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields:     [orderItems.orderId],
    references: [orders.orderId],
  }),
  product: one(products, {
    fields:     [orderItems.productId],
    references: [products.productId],
  }),
}));

// ── Reviews ───────────────────────────────────────────────────────────────────
export const reviewsRelations = relations(reviews, ({ one }) => ({
  product: one(products, {
    fields:     [reviews.productId],
    references: [products.productId],
  }),
  user: one(users, {
    fields:     [reviews.userId],
    references: [users.userId],
  }),
  order: one(orders, {
    fields:     [reviews.orderId],
    references: [orders.orderId],
  }),
}));

// ── Wishlist ──────────────────────────────────────────────────────────────────
export const wishlistRelations = relations(wishlist, ({ one }) => ({
  user: one(users, {
    fields:     [wishlist.userId],
    references: [users.userId],
  }),
  product: one(products, {
    fields:     [wishlist.productId],
    references: [products.productId],
  }),
}));

// ── Sessions ──────────────────────────────────────────────────────────────────
export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields:     [sessions.userId],
    references: [users.userId],
  }),
}));

// ── Affiliates ────────────────────────────────────────────────────────────────
export const affiliatesRelations = relations(affiliates, ({ many }) => ({
  affiliateProducts: many(affiliateProducts),
}));

// ── Affiliate Products ────────────────────────────────────────────────────────
export const affiliateProductsRelations = relations(affiliateProducts, ({ one }) => ({
  product: one(products, {
    fields:     [affiliateProducts.productId],
    references: [products.productId],
  }),
  affiliate: one(affiliates, {
    fields:     [affiliateProducts.affiliateId],
    references: [affiliates.affiliateId],
  }),
}));

// ── Blog Categories ───────────────────────────────────────────────────────────
export const blogCategoriesRelations = relations(blogCategories, ({ many }) => ({
  posts: many(blogPosts),
}));

// ── Blog Posts ────────────────────────────────────────────────────────────────
export const blogPostsRelations = relations(blogPosts, ({ one }) => ({
  blogCategory: one(blogCategories, {
    fields:     [blogPosts.category],
    references: [blogCategories.slug],
  }),
}));