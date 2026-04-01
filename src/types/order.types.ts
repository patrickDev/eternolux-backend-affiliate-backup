// src/types/order.types.ts

export type AddressInput = {
  addressId: string;

  firstName: string;
  lastName: string;
  phone: string;

  street: string;
  street2?: string | null;
  city: string;
  state: string;
  zipCode: string;
  country: string;
};

export type OrderItemInput = {
  productId: string;

  // snapshot fields required by schema
  productName: string;
  productSku: string;
  productImage?: string | null;

  // pricing fields (schema uses TEXT for price/subtotal)
  quantity: number;
  price: string;     // "19.99"
  subtotal: string;  // "39.98"
};

export type OrderPricingInput = {
  subtotal: string;
  tax: string;
  shipping: string;
  discount?: string | null;
  total: string;
};

export type CreateOrderRequest = {
  userId: string;
  orderNumber?: string;

  pricing: OrderPricingInput;
  shippingAddress: AddressInput;
  billingAddress: AddressInput;

  items: OrderItemInput[];
};

export type CreateOrderResponse =
  | { success: true; orderId: string; orderNumber: string }
  | { success: false; error: string };

export type UpdatePaymentStatusRequest = {
  orderId: string;
  paymentStatus: "pending" | "paid" | "failed" | "refunded";
};

export type UpdatePaymentStatusResponse =
  | { success: true }
  | { success: false; error: string };