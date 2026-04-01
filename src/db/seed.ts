import "dotenv/config";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema/index";

const client = createClient({
  url: process.env.TURSO_DATABASE_URL!,
  authToken: process.env.TURSO_AUTH_TOKEN!,
});

const db = drizzle(client, { schema });

async function seed() {
  console.log("🧹 Cleaning database...");

  try {
    // Delete in FK-safe order
    await db.delete(schema.reviews);
    await db.delete(schema.orderItems);
    await db.delete(schema.orders);
    await db.delete(schema.cartItems);
    await db.delete(schema.wishlist);
    await db.delete(schema.addresses);
    await db.delete(schema.affiliateProducts);   // FK → products + affiliates
    await db.delete(schema.products);
    await db.delete(schema.affiliates);
    await db.delete(schema.users);

    console.log("👤 Seeding users...");
    // userId omitted — DB generates it via idDefault = lower(hex(randomblob(8)))
    const seededUsers = await db.insert(schema.users).values([
      {
        // ⚠️ Replace with your actual Clerk user ID from the Clerk dashboard
        clerkId:      "user_2shS4iYVp6vXv2o8qW1B5l",
        email:        "patrick.demo@eternolux.com",
        firstName:    "Patrick",
        lastName:     "Ngueguim",
        authProvider: "oauth_google",
        createdAt:    new Date(),
      },
    ]).returning();

    console.log("🤝 Seeding affiliate partners...");
    // affiliateId omitted — DB generates it via idDefault
    const seededAffiliates = await db.insert(schema.affiliates).values([
      {
        name:                   "Christian Dior",
        slug:                   "dior",
        description:            "Official Dior luxury fragrances & fashion",
        logoUrl:                "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9c/Christian_Dior_S.A._Logo.svg/200px-Christian_Dior_S.A._Logo.svg.png",
        defaultCommissionRate:  8.0,
        defaultCommissionType:  "percentage",
        baseUrl:                "https://www.dior.com",
        requiresDisclosure:     true,
        disclosureText:         "Affiliate link — we may earn a commission at no extra cost to you.",
        isActive:               true,
      },
      {
        name:                   "Omega Watches",
        slug:                   "omega",
        description:            "Swiss luxury watchmaker",
        logoUrl:                "https://upload.wikimedia.org/wikipedia/en/thumb/5/5e/Omega_Logo.svg/200px-Omega_Logo.svg.png",
        defaultCommissionRate:  5.0,
        defaultCommissionType:  "percentage",
        baseUrl:                "https://www.omegawatches.com",
        requiresDisclosure:     true,
        disclosureText:         "Affiliate link — we may earn a commission at no extra cost to you.",
        isActive:               true,
      },
      {
        name:                   "Creed Boutique",
        slug:                   "creed",
        description:            "Artisanal fragrance house since 1760",
        logoUrl:                null,
        defaultCommissionRate:  10.0,
        defaultCommissionType:  "percentage",
        baseUrl:                "https://www.creedperfumes.com",
        requiresDisclosure:     true,
        disclosureText:         "Affiliate link — we may earn a commission at no extra cost to you.",
        isActive:               true,
      },
    ]).returning();

    console.log("🛍️ Seeding products...");

    // ── OWNED by EternoLUX — paid via Stripe ────────────────────────────────────
    // productId omitted — DB generates it via idDefault
    const ownedProducts = await db.insert(schema.products).values([
      {
        name:          "EternoLUX Signature Candle — Oud & Amber",
        sku:           "EL-OWN-001",
        brand:         "EternoLUX",
        category:      "Home & Lifestyle",
        price:         85.0,
        originalPrice: 110.0,
        stock:         40,
        imageUrl:      "https://images.unsplash.com/photo-1603905702007-de0fcd4d4e95?w=600",
        status:        "active",
        isFeatured:    true,
        rating:        4.9,
        reviewCount:   87,
        slug:          "eternolux-signature-candle-oud-amber",
        source:        "owned",
        description:   "Hand-poured with premium oud resin and warm amber accord. Burns for 60+ hours.",
      },
      {
        name:          "EternoLUX Noir Card Holder — Full-Grain Leather",
        sku:           "EL-OWN-002",
        brand:         "EternoLUX",
        category:      "Accessories",
        price:         120.0,
        originalPrice: 150.0,
        stock:         60,
        imageUrl:      "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=600",
        status:        "active",
        isFeatured:    true,
        rating:        4.8,
        reviewCount:   54,
        slug:          "eternolux-noir-card-holder",
        source:        "owned",
        description:   "Crafted in full-grain calfskin. Holds 6 cards + folded bills. Made in Italy.",
      },
      {
        name:          "EternoLUX Midnight Santal Eau de Parfum",
        sku:           "EL-OWN-003",
        brand:         "EternoLUX Private Blend",
        category:      "Fragrance",
        price:         185.0,
        originalPrice: 220.0,
        stock:         50,
        imageUrl:      "https://images.unsplash.com/photo-1541643600914-78b084683702?w=600",
        status:        "active",
        isFeatured:    true,
        rating:        4.8,
        reviewCount:   312,
        slug:          "midnight-santal-edp",
        source:        "owned",
        description:   "Warm sandalwood and creamy musk — our signature private blend.",
      },
    ]).returning();

    // ── AFFILIATE — redirected to partner site at checkout ───────────────────────
    const affiliateProducts = await db.insert(schema.products).values([
      {
        name:          "Dior Sauvage Eau de Parfum 100ml",
        sku:           "EL-FRAG-003",
        brand:         "Christian Dior",
        category:      "Fragrance",
        price:         89.0,
        originalPrice: 115.0,
        stock:         80,
        imageUrl:      "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?w=600",
        status:        "active",
        isFeatured:    true,
        rating:        4.9,
        reviewCount:   2841,
        slug:          "dior-sauvage-edp-100ml",
        source:        "affiliate",
      },
      {
        name:          "Omega Seamaster 300M",
        sku:           "EL-WTCH-004",
        brand:         "Omega",
        category:      "Watches",
        price:         4950.0,
        originalPrice: 5500.0,
        stock:         8,
        imageUrl:      "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600",
        status:        "active",
        isFeatured:    true,
        rating:        4.7,
        reviewCount:   654,
        slug:          "omega-seamaster-300m",
        source:        "affiliate",
      },
      {
        name:          "Cartier Love Bracelet 18k Yellow Gold",
        sku:           "EL-JEWL-005",
        brand:         "Cartier",
        category:      "Jewelry",
        price:         6450.0,
        originalPrice: 7300.0,
        stock:         5,
        imageUrl:      "https://images.unsplash.com/photo-1611591437281-460bfbe1220a?w=600",
        status:        "active",
        isFeatured:    true,
        rating:        4.9,
        reviewCount:   1203,
        slug:          "cartier-love-bracelet-18k",
        source:        "affiliate",
      },
      {
        name:          "Creed Aventus 100ml",
        sku:           "EL-FRAG-006",
        brand:         "Creed",
        category:      "Fragrance",
        price:         339.0,
        originalPrice: 360.0,
        stock:         30,
        imageUrl:      "https://images.unsplash.com/photo-1594035910387-fea47794261f?w=600",
        status:        "active",
        isFeatured:    false,
        rating:        4.8,
        reviewCount:   978,
        slug:          "creed-aventus-100ml",
        source:        "affiliate",
      },
      {
        name:          "Tom Ford Oud Wood EDP 50ml",
        sku:           "EL-FRAG-007",
        brand:         "Tom Ford",
        category:      "Fragrance",
        price:         159.0,
        originalPrice: 210.0,
        stock:         40,
        imageUrl:      "https://images.unsplash.com/photo-1585386959984-a4155224a1ad?w=600",
        status:        "active",
        isFeatured:    false,
        rating:        4.7,
        reviewCount:   743,
        slug:          "tom-ford-oud-wood-edp",
        source:        "affiliate",
      },
      {
        name:          "Tudor Black Bay 41mm",
        sku:           "EL-WTCH-008",
        brand:         "Tudor",
        category:      "Watches",
        price:         3250.0,
        originalPrice: 3900.0,
        stock:         12,
        imageUrl:      "https://images.unsplash.com/photo-1509048191080-d2984bad6ae5?w=600",
        status:        "active",
        isFeatured:    true,
        rating:        4.6,
        reviewCount:   421,
        slug:          "tudor-black-bay-41mm",
        source:        "affiliate",
      },
      {
        name:          "La Mer Moisturizing Cream 60ml",
        sku:           "EL-SKIN-009",
        brand:         "La Mer",
        category:      "Beauty",
        price:         198.0,
        originalPrice: 230.0,
        stock:         25,
        imageUrl:      "https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=600",
        status:        "active",
        isFeatured:    false,
        rating:        4.5,
        reviewCount:   567,
        slug:          "la-mer-moisturizing-cream",
        source:        "affiliate",
      },
      {
        name:          "Chanel Chance EDP 100ml",
        sku:           "EL-FRAG-011",
        brand:         "Chanel",
        category:      "Fragrance",
        price:         140.0,
        originalPrice: 168.0,
        stock:         60,
        imageUrl:      "https://images.unsplash.com/photo-1541643600914-78b084683702?w=600",
        status:        "active",
        isFeatured:    true,
        rating:        4.8,
        reviewCount:   1456,
        slug:          "chanel-chance-edp-100ml",
        source:        "affiliate",
      },
      {
        name:          "YSL Black Opium EDP 90ml",
        sku:           "EL-FRAG-012",
        brand:         "Yves Saint Laurent",
        category:      "Fragrance",
        price:         87.0,
        originalPrice: 130.0,
        stock:         45,
        imageUrl:      "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?w=600",
        status:        "active",
        isFeatured:    false,
        rating:        4.6,
        reviewCount:   2103,
        slug:          "ysl-black-opium-edp-90ml",
        source:        "affiliate",
      },
      {
        name:          "Montblanc Meisterstück Fountain Pen",
        sku:           "EL-PENS-010",
        brand:         "Montblanc",
        category:      "Fine Pens",
        price:         790.0,
        originalPrice: 835.0,
        stock:         18,
        imageUrl:      "https://images.unsplash.com/photo-1585184394271-4c0a47dc59c9?w=600",
        status:        "active",
        isFeatured:    true,
        rating:        4.9,
        reviewCount:   892,
        slug:          "montblanc-meisterstuck-fountain-pen",
        source:        "affiliate",
      },
    ]).returning();

    console.log("🔗 Seeding affiliate product links...");
    // affiliateProductId omitted — DB generates it via idDefault
    await db.insert(schema.affiliateProducts).values([
      // Dior → Dior Sauvage
      {
        productId:      affiliateProducts[0].productId,
        affiliateId:    seededAffiliates[0].affiliateId,
        affiliateLink:  "https://www.dior.com/en_us/beauty/products/sauvage-eau-de-parfum",
        affiliatePrice: 89.0,
        commissionRate: 8.0,
        inStock:        true,
        isActive:       true,
        priority:       10,
      },
      // Omega → Seamaster
      {
        productId:      affiliateProducts[1].productId,
        affiliateId:    seededAffiliates[1].affiliateId,
        affiliateLink:  "https://www.omegawatches.com/en-us/watches/seamaster",
        affiliatePrice: 4950.0,
        commissionRate: 5.0,
        inStock:        true,
        isActive:       true,
        priority:       10,
      },
      // Creed → Aventus
      {
        productId:      affiliateProducts[3].productId,
        affiliateId:    seededAffiliates[2].affiliateId,
        affiliateLink:  "https://www.creedperfumes.com/collections/aventus",
        affiliatePrice: 339.0,
        commissionRate: 10.0,
        inStock:        true,
        isActive:       true,
        priority:       10,
      },
    ]);

    console.log("📦 Seeding sample order...");
    // orderId omitted — DB generates it via idDefault
    const [order] = await db.insert(schema.orders).values({
      userId:            seededUsers[0].userId,
      orderNumber:       `ELX-${Date.now()}`,
      clerkId:           seededUsers[0].clerkId,
      subtotal:          "185.00",
      tax:               "15.26",
      shipping:          "0.00",
      total:             "200.26",
      status:            "delivered",
      paymentStatus:     "paid",
      shippingAddressId: "addr_01",
      shippingFirstName: "Patrick",
      shippingLastName:  "Ngueguim",
      shippingPhone:     "512-555-0199",
      shippingStreet:    "123 Luxury Lane",
      shippingCity:      "San Antonio",
      shippingState:     "TX",
      shippingZipCode:   "78201",
      shippingCountry:   "US",
      billingAddressId:  "addr_01",
      billingFirstName:  "Patrick",
      billingLastName:   "Ngueguim",
      billingPhone:      "512-555-0199",
      billingStreet:     "123 Luxury Lane",
      billingCity:       "San Antonio",
      billingState:      "TX",
      billingZipCode:    "78201",
      billingCountry:    "US",
      createdAt:         new Date().toISOString(),
      deliveredAt:       new Date().toISOString(),
    }).returning();

    // orderItemId + reviewId omitted — DB generates via idDefault
    await db.insert(schema.orderItems).values({
      orderId:     order.orderId,
      productId:   ownedProducts[0].productId,
      productName: ownedProducts[0].name,
      productSku:  ownedProducts[0].sku,
      quantity:    1,
      price:       "85.00",
      subtotal:    "85.00",
    });

    await db.insert(schema.reviews).values({
      productId: ownedProducts[0].productId,
      userId:    seededUsers[0].userId,
      orderId:   order.orderId,
      rating:    5,
      title:     "Best candle I've ever owned",
      comment:   "The oud & amber combination is absolutely stunning. Burns clean for hours.",
      verified:  true,
      helpful:   18,
    });

    console.log(`
✅ Seed complete!
   👤 1 user  (clerkId: ${seededUsers[0].clerkId})
   🏷️  3 owned products  → checkout via Stripe
   🤝  10 affiliate products → redirect to partner
   🔗  3 affiliate links seeded
   📦  1 order + 1 review
    `);
  } catch (error) {
    console.error("❌ Seed failed:", error);
    process.exit(1);
  }
}

seed();
