export type UaeEmirate =
  | 'Abu Dhabi'
  | 'Dubai'
  | 'Sharjah'
  | 'Ajman'
  | 'Umm Al Quwain'
  | 'Ras Al Khaimah'
  | 'Fujairah';

export type AdminRole = 'OWNER' | 'ADMIN';

export type PaymentMethodCode = 'cod' | 'bank_transfer' | 'card' | 'apple_pay' | 'google_pay';

export type PaymentActivationStatus =
  | 'DISABLED'
  | 'CONFIGURATION_REQUIRED'
  | 'READY_FOR_ACTIVATION'
  | 'ACTIVE'
  | 'SUSPENDED';

export type PaymentStatus =
  | 'UNPAID'
  | 'AWAITING_VERIFICATION'
  | 'VERIFIED'
  | 'REJECTED'
  | 'PAID'
  | 'REFUNDED';

export type OrderStatus =
  | 'Pending Review'
  | 'Awaiting Payment Verification'
  | 'Confirmed'
  | 'Preparing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  image_url: string;
  sort: number;
  created_at: string;
  updated_at: string;
}

export interface ProductImage {
  id: string;
  product_id: string;
  storage_path: string;
  sort: number;
  is_cover: boolean;
  created_at: string;
}

export interface Product {
  id: string;
  category_id: string | null;
  name: string;
  slug: string;
  short_description: string;
  description: string;
  price: number;
  currency: 'AED';
  in_stock: boolean;
  stock_quantity: number;
  published: boolean;
  featured: boolean;
  sort: number;
  created_at: string;
  updated_at: string;
  category?: Category | null;
  product_images?: ProductImage[];
}

export interface CustomerProfile {
  user_id: string;
  full_name: string;
  phone: string;
  created_at: string;
  updated_at: string;
}

export interface CustomerAddress {
  id: string;
  user_id: string;
  address_label: string;
  full_name: string;
  phone: string;
  emirate: UaeEmirate;
  city: string;
  area: string;
  street: string;
  building: string;
  unit_number: string;
  delivery_instructions: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderStatusHistoryItem {
  id: string;
  order_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by: string | null;
  note: string;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  idempotency_key: string;
  customer_id: string | null;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string;
  emirate: UaeEmirate;
  city: string;
  area: string;
  street: string;
  building: string;
  unit_number: string;
  delivery_instructions: string;
  payment_method: PaymentMethodCode;
  payment_status: PaymentStatus;
  payment_reference: string | null;
  transfer_proof_path: string | null;
  subtotal: number;
  shipping_fee: number;
  total: number;
  currency: 'AED';
  status: OrderStatus;
  admin_notes: string;
  created_at: string;
  updated_at: string;
  order_items?: OrderItem[];
  order_status_history?: OrderStatusHistoryItem[];
}

export interface StorePublicSettings {
  id: string;
  store_name: string;
  logo_url: string;
  description: string;
  public_contact_information: {
    country?: string;
    timezone?: string;
    whatsapp_number?: string;
    support_email?: string;
    working_hours?: string;
  };
  currency: 'AED';
  enabled_payment_methods: string[];
  public_content: {
    hero_title?: string;
    hero_subtitle?: string;
    about_body?: string;
    shopping_guide?: string;
    shipping_policy?: string;
    return_policy?: string;
    privacy_policy?: string;
    terms_conditions?: string;
  };
  updated_at: string;
}

export interface ShippingZone {
  id: string;
  emirate: UaeEmirate;
  city: string | null;
  area: string | null;
  shipping_fee: number;
  currency: 'AED';
  estimated_days: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface ActivePaymentMethod {
  method_code: PaymentMethodCode;
  method_name: string;
  public_configuration: Record<string, string>;
}

export interface PaymentMethodConfiguration {
  id: string;
  method_code: PaymentMethodCode;
  method_name: string;
  requires_commercial_verification: boolean;
  activation_status: PaymentActivationStatus;
  public_configuration: Record<string, unknown>;
  private_configuration: Record<string, unknown>;
  owner_verified: boolean;
  configuration_completed: boolean;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentConfigurationAudit {
  id: string;
  administrator_uuid: string;
  payment_method: string;
  previous_status: string | null;
  new_status: string;
  change_description: string;
  created_at: string;
}

export interface NotificationQueueItem {
  id: string;
  order_id: string;
  event_type: string;
  idempotency_key: string;
  channel: string;
  status: 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED';
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminNotificationTarget {
  id: string;
  admin_user_id: string;
  telegram_chat_id: string;
  telegram_username: string | null;
  enabled: boolean;
  created_at: string;
}

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  price: number;
  quantity: number;
  maxStock: number;
  imageUrl: string | null;
}
