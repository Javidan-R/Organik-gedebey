-- Drizzle schema snapshot for an empty public schema. Run via npm run db:bootstrap.
CREATE TYPE "public"."account_type" AS ENUM('cash', 'bank', 'pos', 'wallet');
CREATE TYPE "public"."address_type" AS ENUM('HOME', 'WORK', 'OTHER');
CREATE TYPE "public"."basket_type" AS ENUM('gence', 'gedebey', 'sheki', 'lenkaran', 'ramazan', 'custom');
CREATE TYPE "public"."basket_variant" AS ENUM('econom', 'standard', 'premium');
CREATE TYPE "public"."delivery_status" AS ENUM('PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'RETURNED');
CREATE TYPE "public"."discount_type" AS ENUM('PERCENTAGE', 'FIXED');
CREATE TYPE "public"."expense_category" AS ENUM('SUPPLIES', 'DELIVERY', 'RENT', 'UTILITIES', 'SALARIES', 'MARKETING', 'OTHER');
CREATE TYPE "public"."inventory_log_type" AS ENUM('PURCHASE', 'SALE', 'RETURN', 'ADJUSTMENT', 'SPOILAGE', 'TRANSFER');
CREATE TYPE "public"."notification_channel" AS ENUM('APP', 'EMAIL', 'WHATSAPP', 'SMS');
CREATE TYPE "public"."notification_type" AS ENUM('ORDER_CREATED', 'ORDER_PAID', 'ORDER_CONFIRMED', 'ORDER_SHIPPED', 'ORDER_DELIVERED', 'ORDER_CANCELLED', 'ORDER_STATUS_CHANGED', 'NEW_PRODUCT', 'PRODUCT_UPDATED', 'LOW_STOCK', 'OUT_OF_STOCK', 'STOCK_RESTOCKED', 'NEW_MESSAGE', 'SYSTEM', 'PROMOTION', 'CUSTOMER_REGISTERED', 'DELIVERY_STARTED', 'DELIVERY_COMPLETED', 'PAYMENT_RECEIVED', 'COUPON_USED', 'WAREHOUSE_ALERT', 'PRICE_CHANGE');
CREATE TYPE "public"."order_status" AS ENUM('PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REFUNDED');
CREATE TYPE "public"."payment_method" AS ENUM('CASH_ON_DELIVERY', 'CARD', 'BANK_TRANSFER');
CREATE TYPE "public"."payment_status" AS ENUM('UNPAID', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED');
CREATE TYPE "public"."pickup_slot_status" AS ENUM('AVAILABLE', 'BOOKED', 'FULL', 'CLOSED');
CREATE TYPE "public"."pickup_status" AS ENUM('PENDING', 'PREPARING', 'READY', 'COLLECTED', 'EXPIRED', 'CANCELLED');
CREATE TYPE "public"."product_grade" AS ENUM('A', 'B', 'C', 'UNSORTED');
CREATE TYPE "public"."user_role" AS ENUM('CUSTOMER', 'COURIER', 'WAREHOUSE_STAFF', 'MANAGER', 'ADMIN', 'SUPERADMIN', 'SELLER');
CREATE TABLE "cart_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cart_id" uuid NOT NULL,
	"product_id" uuid,
	"variant_id" uuid,
	"custom_name" varchar(255),
	"custom_price" numeric(10, 2),
	"admin_price" numeric(10, 2),
	"quantity" integer DEFAULT 1,
	"note" text,
	"is_custom_item" boolean DEFAULT false,
	"is_available" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "carts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" varchar(20) DEFAULT 'active',
	"is_custom" boolean DEFAULT false,
	"custom_note" text,
	"delivery_date" timestamp,
	"delivery_time_slot" varchar(50),
	"customer_note" text,
	"customer_phone" varchar(20),
	"admin_note" text,
	"total_quoted" numeric(10, 2),
	"quoted_at" timestamp,
	"confirmed_at" timestamp,
	"order_id" uuid,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "addresses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "address_type" NOT NULL,
	"label" varchar(100),
	"full_name" varchar(200) NOT NULL,
	"phone" varchar(20) NOT NULL,
	"city" varchar(100) NOT NULL,
	"district" varchar(100),
	"street" varchar(255) NOT NULL,
	"building" varchar(50),
	"apartment" varchar(50),
	"floor" varchar(20),
	"postal_code" varchar(20),
	"latitude" numeric(10, 8),
	"longitude" numeric(11, 8),
	"notes" text,
	"is_default" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"phone" varchar(20),
	"password_hash" varchar(255) NOT NULL,
	"first_name" varchar(100) NOT NULL,
	"last_name" varchar(100) NOT NULL,
	"role" "user_role" DEFAULT 'CUSTOMER' NOT NULL,
	"avatar_url" text,
	"is_email_verified" boolean DEFAULT false,
	"is_phone_verified" boolean DEFAULT false,
	"default_address_id" uuid,
	"total_orders" integer DEFAULT 0,
	"total_spent" numeric(10, 2) DEFAULT '0',
	"loyalty_points" integer DEFAULT 0,
	"is_active" boolean DEFAULT true,
	"is_blocked" boolean DEFAULT false,
	"blocked_reason" text,
	"last_login_at" timestamp,
	"token_version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_phone_unique" UNIQUE("phone")
);

CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"description" text,
	"image_url" text,
	"image_id" text,
	"image_alt" varchar(255),
	"color" varchar(7),
	"icon" varchar(50),
	"parent_id" uuid,
	"display_order" integer DEFAULT 0,
	"is_featured" boolean DEFAULT false,
	"is_active" boolean DEFAULT true,
	"archived" boolean DEFAULT false,
	"meta_title" varchar(255),
	"meta_description" text,
	"meta_keywords" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);

CREATE TABLE "product_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"url" text NOT NULL,
	"alt_text" varchar(255),
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "product_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"tag" varchar(100) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "product_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"sku" varchar(100),
	"base_price" numeric(10, 2) NOT NULL,
	"cost_price" numeric(10, 2),
	"arrival_cost" numeric(10, 2),
	"stock" integer DEFAULT 0 NOT NULL,
	"min_stock" integer DEFAULT 10,
	"unit" varchar(50) DEFAULT 'ədəd',
	"grade" "product_grade" DEFAULT 'A',
	"batch_date" timestamp,
	"batch_number" varchar(100),
	"expiry_date" timestamp,
	"weight" numeric(10, 3),
	"dimensions" varchar(100),
	"is_default" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "product_variants_sku_unique" UNIQUE("sku")
);

CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"description" text,
	"short_description" varchar(500),
	"category_id" uuid,
	"base_price" numeric(10, 2) DEFAULT '0' NOT NULL,
	"cost_price" numeric(10, 2) DEFAULT '0',
	"discount_type" "discount_type",
	"discount_value" numeric(10, 2),
	"discount_start" timestamp,
	"discount_end" timestamp,
	"unit" varchar(50) DEFAULT 'ədəd' NOT NULL,
	"grade" "product_grade" DEFAULT 'A' NOT NULL,
	"min_stock" integer DEFAULT 10,
	"origin_region" varchar(100),
	"supplier" varchar(255),
	"shelf_life_days" integer,
	"storage_conditions" text,
	"is_organic" boolean DEFAULT false,
	"is_gluten_free" boolean DEFAULT false,
	"is_vegan" boolean DEFAULT false,
	"calories_per_100g" integer,
	"protein_per_100g" numeric(5, 2),
	"carbs_per_100g" numeric(5, 2),
	"fat_per_100g" numeric(5, 2),
	"archived" boolean DEFAULT false,
	"is_featured" boolean DEFAULT false,
	"is_new_arrival" boolean DEFAULT false,
	"meta_title" varchar(255),
	"meta_description" text,
	"meta_keywords" text[],
	"view_count" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "products_slug_unique" UNIQUE("slug")
);

CREATE TABLE "reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"order_id" uuid,
	"rating" integer NOT NULL,
	"title" varchar(255),
	"comment" text,
	"images" text[],
	"is_verified_purchase" boolean DEFAULT false,
	"is_approved" boolean DEFAULT false,
	"helpful_count" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"courier_id" uuid NOT NULL,
	"status" "delivery_status" DEFAULT 'PENDING' NOT NULL,
	"pickup_latitude" numeric(10, 8),
	"pickup_longitude" numeric(11, 8),
	"delivery_latitude" numeric(10, 8),
	"delivery_longitude" numeric(11, 8),
	"scheduled_date" timestamp,
	"scheduled_time_slot" varchar(50),
	"picked_up_at" timestamp,
	"delivered_at" timestamp,
	"estimated_distance_km" numeric(10, 2),
	"actual_distance_km" numeric(10, 2),
	"estimated_duration_minutes" integer,
	"actual_duration_minutes" integer,
	"courier_notes" text,
	"customer_signature_url" text,
	"delivery_photo_url" text,
	"failed_reason" text,
	"failed_at" timestamp,
	"reattempt_count" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "deliveries_order_id_unique" UNIQUE("order_id")
);

CREATE TABLE "delivery_tracking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_id" uuid NOT NULL,
	"status" varchar(50) NOT NULL,
	"latitude" numeric(10, 8),
	"longitude" numeric(11, 8),
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"product_id" uuid,
	"variant_id" uuid,
	"basket_id" uuid,
	"basket_variant_id" uuid,
	"product_name" varchar(255) NOT NULL,
	"variant_name" varchar(255),
	"basket_name" varchar(255),
	"basket_variant_name" varchar(255),
	"qty" integer NOT NULL,
	"unit" varchar(50),
	"price_at_order" numeric(10, 2) NOT NULL,
	"cost_at_order" numeric(10, 2),
	"subtotal" numeric(10, 2) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_number" varchar(50) NOT NULL,
	"user_id" uuid,
	"customer_name" varchar(200) NOT NULL,
	"customer_email" varchar(255),
	"customer_phone" varchar(20) NOT NULL,
	"delivery_address_id" uuid,
	"delivery_address_text" text NOT NULL,
	"address" text,
	"subtotal" numeric(10, 2) NOT NULL,
	"discount_amount" numeric(10, 2) DEFAULT '0',
	"delivery_fee" numeric(10, 2) DEFAULT '0',
	"total" numeric(10, 2) NOT NULL,
	"coupon_code" varchar(50),
	"coupon_discount" numeric(10, 2) DEFAULT '0',
	"status" "order_status" DEFAULT 'PENDING' NOT NULL,
	"payment_status" "payment_status" DEFAULT 'UNPAID' NOT NULL,
	"payment_method" "payment_method" NOT NULL,
	"whatsapp_handoff_at" timestamp,
	"delivery_date" timestamp,
	"delivery_time_slot" varchar(50),
	"courier_id" uuid,
	"tracking_number" varchar(100),
	"estimated_delivery" timestamp,
	"actual_delivery" timestamp,
	"customer_notes" text,
	"admin_notes" text,
	"cancellation_reason" text,
	"confirmed_at" timestamp,
	"preparing_at" timestamp,
	"ready_at" timestamp,
	"out_for_delivery_at" timestamp,
	"delivered_at" timestamp,
	"cancelled_at" timestamp,
	"rating" integer,
	"pickup_date" timestamp,
	"pickup_time" time,
	"pickup_time_slot" varchar(50),
	"pickup_slot_id" uuid,
	"estimated_ready_at" timestamp,
	"pickup_status" "pickup_status" DEFAULT 'PENDING',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "orders_order_number_unique" UNIQUE("order_number")
);

CREATE TABLE "basket_analytics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"basket_id" uuid NOT NULL,
	"user_id" uuid,
	"session_id" varchar(255),
	"event_type" varchar(50) NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "basket_contents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"basket_variant_id" uuid NOT NULL,
	"content" text NOT NULL,
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "basket_extras" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"basket_variant_id" uuid NOT NULL,
	"extra" text NOT NULL,
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "basket_favorites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"basket_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "basket_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"basket_id" uuid NOT NULL,
	"type" varchar(20) NOT NULL,
	"url" text NOT NULL,
	"alt_text" varchar(255),
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "basket_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"basket_id" uuid NOT NULL,
	"basket_variant_id" uuid,
	"product_id" uuid NOT NULL,
	"product_variant_id" uuid,
	"quantity" numeric(10, 2) NOT NULL,
	"unit" varchar(50),
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "basket_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"basket_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"order_id" uuid,
	"rating" integer NOT NULL,
	"title" varchar(255),
	"comment" text,
	"images" text[],
	"is_verified_purchase" boolean DEFAULT false,
	"is_approved" boolean DEFAULT false,
	"helpful_count" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "basket_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"description" text,
	"type" "basket_type" NOT NULL,
	"base_price" numeric(10, 2) NOT NULL,
	"suggested_price" numeric(10, 2),
	"margin_percent" integer DEFAULT 30,
	"is_public" boolean DEFAULT true,
	"category_id" uuid,
	"image" text,
	"tags" text[],
	"config" jsonb NOT NULL,
	"display_order" integer DEFAULT 0,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "basket_templates_slug_unique" UNIQUE("slug")
);

CREATE TABLE "basket_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"basket_id" uuid NOT NULL,
	"variant" "basket_variant" NOT NULL,
	"price" numeric(10, 2) NOT NULL,
	"original_price" numeric(10, 2),
	"stock" integer DEFAULT 0,
	"gift" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "baskets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"tagline" varchar(500),
	"description" text NOT NULL,
	"category_id" uuid,
	"type" "basket_type" NOT NULL,
	"servings" varchar(100),
	"unit" varchar(50) DEFAULT 'səbət',
	"origin" varchar(255),
	"freshness" varchar(255),
	"nutrition" text[],
	"bestseller" boolean DEFAULT false,
	"trending" boolean DEFAULT false,
	"new" boolean DEFAULT false,
	"low_stock" boolean DEFAULT false,
	"stock" integer DEFAULT 0,
	"discount" integer DEFAULT 0,
	"highlights" text[],
	"display_order" integer DEFAULT 0,
	"is_active" boolean DEFAULT true,
	"archived" boolean DEFAULT false,
	"meta_title" varchar(255),
	"meta_description" text,
	"view_count" integer DEFAULT 0,
	"sold_count" integer DEFAULT 0,
	"average_rating" numeric(3, 2),
	"review_count" integer DEFAULT 0,
	"favorite_count" integer DEFAULT 0,
	"seasonal_start" timestamp,
	"seasonal_end" timestamp,
	"is_seasonal" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "baskets_slug_unique" UNIQUE("slug")
);

CREATE TABLE "coupon_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coupon_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"discount_applied" numeric(10, 2) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(50) NOT NULL,
	"discount_type" "discount_type" NOT NULL,
	"discount_value" numeric(10, 2) NOT NULL,
	"min_order_amount" numeric(10, 2),
	"max_discount_amount" numeric(10, 2),
	"usage_limit" integer,
	"usage_per_user" integer DEFAULT 1,
	"applicable_to" varchar(50) DEFAULT 'all',
	"category_ids" text[],
	"product_ids" text[],
	"valid_from" timestamp,
	"valid_until" timestamp,
	"is_active" boolean DEFAULT true,
	"total_used" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "coupons_code_unique" UNIQUE("code")
);

CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" varchar(50) NOT NULL,
	"title" varchar(255) NOT NULL,
	"message" text NOT NULL,
	"ref_type" varchar(50),
	"ref_id" uuid,
	"channel" varchar(20) DEFAULT 'APP' NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "whatsapp_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"phone" varchar(20) NOT NULL,
	"direction" varchar(10) NOT NULL,
	"message_type" varchar(50),
	"content" text,
	"media_url" text,
	"media_content_type" varchar(100),
	"status" varchar(50),
	"message_sid" varchar(100),
	"order_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" "expense_category" NOT NULL,
	"description" text NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"date" timestamp NOT NULL,
	"payment_method" varchar(50),
	"receipt_url" text,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "inventory_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"type" "inventory_log_type" NOT NULL,
	"qty_change" integer NOT NULL,
	"qty_before" integer NOT NULL,
	"qty_after" integer NOT NULL,
	"unit" varchar(50),
	"ref_type" varchar(50),
	"ref_id" uuid,
	"cost_per_unit" numeric(10, 2),
	"total_cost" numeric(10, 2),
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "finance_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"type" "account_type" NOT NULL,
	"currency" varchar(10) DEFAULT 'AZN',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "finance_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"date" timestamp NOT NULL,
	"qty" integer NOT NULL,
	"unit_cost" numeric(10, 2) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "finance_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" timestamp NOT NULL,
	"account_id" uuid NOT NULL,
	"type" varchar(10) NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"ref_kind" varchar(50),
	"ref_id" uuid,
	"memo" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "finance_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" timestamp NOT NULL,
	"supplier_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "finance_purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" timestamp NOT NULL,
	"supplier_id" uuid NOT NULL,
	"product_id" uuid,
	"variant_id" uuid,
	"qty" integer NOT NULL,
	"unit_cost" numeric(10, 2) NOT NULL,
	"account_id" uuid,
	"paid" numeric(10, 2) DEFAULT '0',
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "finance_suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"phone" varchar(20),
	"email" varchar(255),
	"address" text,
	"note" text,
	"payment_term_days" integer DEFAULT 7,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "about_us_regions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"image_url" text,
	"featured_products" text[],
	"display_order" integer DEFAULT 0,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "about_us_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(255) NOT NULL,
	"subtitle" varchar(500),
	"description" text NOT NULL,
	"image_url" text,
	"video_url" text,
	"display_order" integer DEFAULT 0,
	"is_active" boolean DEFAULT true,
	"section_type" varchar(50) NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "about_us_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" varchar(100) NOT NULL,
	"value" varchar(100) NOT NULL,
	"description" text,
	"icon" varchar(50),
	"display_order" integer DEFAULT 0,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE "wishlist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "category_daily_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_date" date NOT NULL,
	"category_id" uuid NOT NULL,
	"qty_sold" integer DEFAULT 0 NOT NULL,
	"revenue" numeric(12, 2) DEFAULT '0' NOT NULL,
	"orders_count" integer DEFAULT 0 NOT NULL,
	"computed_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "daily_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_date" date NOT NULL,
	"orders_total" integer DEFAULT 0 NOT NULL,
	"orders_pending" integer DEFAULT 0 NOT NULL,
	"orders_confirmed" integer DEFAULT 0 NOT NULL,
	"orders_preparing" integer DEFAULT 0 NOT NULL,
	"orders_ready_for_delivery" integer DEFAULT 0 NOT NULL,
	"orders_out_for_delivery" integer DEFAULT 0 NOT NULL,
	"orders_delivered" integer DEFAULT 0 NOT NULL,
	"orders_cancelled" integer DEFAULT 0 NOT NULL,
	"orders_refunded" integer DEFAULT 0 NOT NULL,
	"items_sold_total" integer DEFAULT 0 NOT NULL,
	"gross_revenue" numeric(12, 2) DEFAULT '0' NOT NULL,
	"discount_total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"coupon_discount_total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"delivery_fee_total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"net_revenue" numeric(12, 2) DEFAULT '0' NOT NULL,
	"cogs_total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"gross_profit" numeric(12, 2) DEFAULT '0' NOT NULL,
	"expenses_total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"purchases_total" numeric(12, 2) DEFAULT '0' NOT NULL,
	"net_profit" numeric(12, 2) DEFAULT '0' NOT NULL,
	"customer_count_total" integer DEFAULT 0 NOT NULL,
	"new_customer_count" integer DEFAULT 0 NOT NULL,
	"returning_customer_count" integer DEFAULT 0 NOT NULL,
	"avg_order_value" numeric(12, 2) DEFAULT '0' NOT NULL,
	"avg_basket_size" numeric(12, 2) DEFAULT '0' NOT NULL,
	"computed_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "hourly_sales_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_date" date NOT NULL,
	"hour" integer NOT NULL,
	"orders_count" integer DEFAULT 0 NOT NULL,
	"revenue" numeric(12, 2) DEFAULT '0' NOT NULL,
	"computed_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "product_daily_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_date" date NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"qty_sold" integer DEFAULT 0 NOT NULL,
	"revenue" numeric(12, 2) DEFAULT '0' NOT NULL,
	"orders_count" integer DEFAULT 0 NOT NULL,
	"view_count_snapshot" integer DEFAULT 0 NOT NULL,
	"computed_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "web_vitals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"metric_name" varchar(50) NOT NULL,
	"value" numeric(10, 3) NOT NULL,
	"rating" varchar(20) NOT NULL,
	"url" varchar(500) NOT NULL,
	"user_id" uuid,
	"session_id" varchar(255),
	"device_type" varchar(50),
	"connection_type" varchar(50),
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "daily_summaries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"date" date NOT NULL,
	"real_customers" integer DEFAULT 0,
	"real_sales" numeric(12, 2) DEFAULT '0',
	"real_purchases" numeric(12, 2) DEFAULT '0',
	"real_expenses" numeric(12, 2) DEFAULT '0',
	"real_cash_start" numeric(12, 2) DEFAULT '0',
	"real_cash_end" numeric(12, 2) DEFAULT '0',
	"real_pos" numeric(12, 2) DEFAULT '0',
	"real_bank" numeric(12, 2) DEFAULT '0',
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "pickup_slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" timestamp with time zone NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"capacity" integer DEFAULT 5 NOT NULL,
	"booked" integer DEFAULT 0 NOT NULL,
	"status" "pickup_slot_status" DEFAULT 'AVAILABLE' NOT NULL,
	"is_holiday" boolean DEFAULT false,
	"is_lunch_break" boolean DEFAULT false,
	"notes" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "admin_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"action" varchar(100) NOT NULL,
	"entity_type" varchar(100),
	"entity_id" uuid,
	"details" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"user_email" varchar(255) NOT NULL,
	"user_role" varchar(50) NOT NULL,
	"action" varchar(100) NOT NULL,
	"resource" varchar(100) NOT NULL,
	"resource_id" uuid,
	"details" jsonb,
	"ip_address" varchar(45),
	"user_agent" text,
	"success" boolean DEFAULT true,
	"error_message" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "chat_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"session_id" varchar(255) NOT NULL,
	"text" text NOT NULL,
	"is_customer" boolean DEFAULT true NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"status" varchar(20) DEFAULT 'sent' NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "chat_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"session_id" varchar(255) NOT NULL,
	"customer_name" varchar(255),
	"customer_email" varchar(255),
	"customer_phone" varchar(20),
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"assigned_to" uuid,
	"last_message_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"closed_at" timestamp,
	CONSTRAINT "chat_sessions_session_id_unique" UNIQUE("session_id")
);

CREATE TABLE "error_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"level" text NOT NULL,
	"message" text NOT NULL,
	"context" text,
	"path" text,
	"method" text,
	"user_id" text,
	"stack_trace" text,
	"metadata" jsonb,
	"resolved" boolean DEFAULT false NOT NULL,
	"resolved_by" text,
	"resolved_at" timestamp,
	"timestamp" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "storefront_presence" (
	"session_hash" varchar(64) NOT NULL,
	"path" varchar(220) NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "storefront_presence_session_hash_path_pk" PRIMARY KEY("session_hash","path")
);

CREATE TABLE "fresh_campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid NOT NULL,
	"arrival_at" timestamp with time zone NOT NULL,
	"cutoff_at" timestamp with time zone NOT NULL,
	"capacity" integer NOT NULL,
	"max_per_customer" integer DEFAULT 6 NOT NULL,
	"fee_percent" numeric(5, 2) NOT NULL,
	"payment_instructions" text NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "fresh_reservations" (
	"id" uuid PRIMARY KEY NOT NULL,
	"campaign_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price" numeric(10, 2) NOT NULL,
	"fee_percent" numeric(5, 2) NOT NULL,
	"fee_total" numeric(10, 2) NOT NULL,
	"payment_instructions" text NOT NULL,
	"terms_version" varchar(32) DEFAULT 'fresh-percent-v1' NOT NULL,
	"status" varchar(24) DEFAULT 'AWAITING_PAYMENT' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"payment_reference" varchar(120),
	"refund_reference" varchar(120),
	"updated_by" uuid,
	"account_id" uuid,
	"order_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fresh_reservations_payment_reference_unique" UNIQUE("payment_reference"),
	CONSTRAINT "fresh_reservations_refund_reference_unique" UNIQUE("refund_reference")
);

CREATE TABLE "fresh_wishes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_carts_id_fk" FOREIGN KEY ("cart_id") REFERENCES "public"."carts"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "carts" ADD CONSTRAINT "carts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_categories_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "categories" ADD CONSTRAINT "categories_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "categories" ADD CONSTRAINT "categories_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "product_tags" ADD CONSTRAINT "product_tags_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_courier_id_users_id_fk" FOREIGN KEY ("courier_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "delivery_tracking" ADD CONSTRAINT "delivery_tracking_delivery_id_deliveries_id_fk" FOREIGN KEY ("delivery_id") REFERENCES "public"."deliveries"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "delivery_tracking" ADD CONSTRAINT "delivery_tracking_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_basket_id_baskets_id_fk" FOREIGN KEY ("basket_id") REFERENCES "public"."baskets"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_basket_variant_id_basket_variants_id_fk" FOREIGN KEY ("basket_variant_id") REFERENCES "public"."basket_variants"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "orders" ADD CONSTRAINT "orders_delivery_address_id_addresses_id_fk" FOREIGN KEY ("delivery_address_id") REFERENCES "public"."addresses"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "orders" ADD CONSTRAINT "orders_courier_id_users_id_fk" FOREIGN KEY ("courier_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "orders" ADD CONSTRAINT "orders_pickup_slot_id_pickup_slots_id_fk" FOREIGN KEY ("pickup_slot_id") REFERENCES "public"."pickup_slots"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "basket_analytics" ADD CONSTRAINT "basket_analytics_basket_id_baskets_id_fk" FOREIGN KEY ("basket_id") REFERENCES "public"."baskets"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "basket_analytics" ADD CONSTRAINT "basket_analytics_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "basket_contents" ADD CONSTRAINT "basket_contents_basket_variant_id_basket_variants_id_fk" FOREIGN KEY ("basket_variant_id") REFERENCES "public"."basket_variants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "basket_extras" ADD CONSTRAINT "basket_extras_basket_variant_id_basket_variants_id_fk" FOREIGN KEY ("basket_variant_id") REFERENCES "public"."basket_variants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "basket_favorites" ADD CONSTRAINT "basket_favorites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "basket_favorites" ADD CONSTRAINT "basket_favorites_basket_id_baskets_id_fk" FOREIGN KEY ("basket_id") REFERENCES "public"."baskets"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "basket_media" ADD CONSTRAINT "basket_media_basket_id_baskets_id_fk" FOREIGN KEY ("basket_id") REFERENCES "public"."baskets"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "basket_products" ADD CONSTRAINT "basket_products_basket_id_baskets_id_fk" FOREIGN KEY ("basket_id") REFERENCES "public"."baskets"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "basket_products" ADD CONSTRAINT "basket_products_basket_variant_id_basket_variants_id_fk" FOREIGN KEY ("basket_variant_id") REFERENCES "public"."basket_variants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "basket_products" ADD CONSTRAINT "basket_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "basket_products" ADD CONSTRAINT "basket_products_product_variant_id_product_variants_id_fk" FOREIGN KEY ("product_variant_id") REFERENCES "public"."product_variants"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "basket_reviews" ADD CONSTRAINT "basket_reviews_basket_id_baskets_id_fk" FOREIGN KEY ("basket_id") REFERENCES "public"."baskets"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "basket_reviews" ADD CONSTRAINT "basket_reviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "basket_reviews" ADD CONSTRAINT "basket_reviews_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "basket_templates" ADD CONSTRAINT "basket_templates_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "basket_variants" ADD CONSTRAINT "basket_variants_basket_id_baskets_id_fk" FOREIGN KEY ("basket_id") REFERENCES "public"."baskets"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "baskets" ADD CONSTRAINT "baskets_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "coupon_usage" ADD CONSTRAINT "coupon_usage_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "coupon_usage" ADD CONSTRAINT "coupon_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "coupon_usage" ADD CONSTRAINT "coupon_usage_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "inventory_logs" ADD CONSTRAINT "inventory_logs_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "inventory_logs" ADD CONSTRAINT "inventory_logs_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "inventory_logs" ADD CONSTRAINT "inventory_logs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "finance_batches" ADD CONSTRAINT "finance_batches_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "finance_batches" ADD CONSTRAINT "finance_batches_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "finance_ledger" ADD CONSTRAINT "finance_ledger_account_id_finance_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."finance_accounts"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "finance_payments" ADD CONSTRAINT "finance_payments_supplier_id_finance_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."finance_suppliers"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "finance_payments" ADD CONSTRAINT "finance_payments_account_id_finance_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."finance_accounts"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "finance_purchases" ADD CONSTRAINT "finance_purchases_supplier_id_finance_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."finance_suppliers"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "finance_purchases" ADD CONSTRAINT "finance_purchases_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "finance_purchases" ADD CONSTRAINT "finance_purchases_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "finance_purchases" ADD CONSTRAINT "finance_purchases_account_id_finance_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."finance_accounts"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "wishlist" ADD CONSTRAINT "wishlist_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "wishlist" ADD CONSTRAINT "wishlist_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "wishlist" ADD CONSTRAINT "wishlist_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "category_daily_stats" ADD CONSTRAINT "category_daily_stats_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "product_daily_stats" ADD CONSTRAINT "product_daily_stats_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "product_daily_stats" ADD CONSTRAINT "product_daily_stats_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "daily_summaries" ADD CONSTRAINT "daily_summaries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "admin_logs" ADD CONSTRAINT "admin_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "fresh_campaigns" ADD CONSTRAINT "fresh_campaigns_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "fresh_campaigns" ADD CONSTRAINT "fresh_campaigns_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "fresh_reservations" ADD CONSTRAINT "fresh_reservations_campaign_id_fresh_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."fresh_campaigns"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "fresh_reservations" ADD CONSTRAINT "fresh_reservations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "fresh_reservations" ADD CONSTRAINT "fresh_reservations_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "fresh_reservations" ADD CONSTRAINT "fresh_reservations_account_id_finance_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."finance_accounts"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "fresh_reservations" ADD CONSTRAINT "fresh_reservations_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;
ALTER TABLE "fresh_wishes" ADD CONSTRAINT "fresh_wishes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "fresh_wishes" ADD CONSTRAINT "fresh_wishes_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
CREATE INDEX "cart_items_cart_id_idx" ON "cart_items" USING btree ("cart_id");
CREATE INDEX "cart_items_product_id_idx" ON "cart_items" USING btree ("product_id");
CREATE INDEX "cart_items_variant_id_idx" ON "cart_items" USING btree ("variant_id");
CREATE UNIQUE INDEX "cart_items_unique_cart_product_variant" ON "cart_items" USING btree ("cart_id","product_id","variant_id");
CREATE INDEX "carts_user_id_idx" ON "carts" USING btree ("user_id");
CREATE INDEX "carts_status_idx" ON "carts" USING btree ("status");
CREATE INDEX "carts_order_id_idx" ON "carts" USING btree ("order_id");
CREATE INDEX "carts_created_at_idx" ON "carts" USING btree ("created_at");
CREATE INDEX "addresses_user_idx" ON "addresses" USING btree ("user_id");
CREATE INDEX "addresses_city_idx" ON "addresses" USING btree ("city");
CREATE INDEX "users_email_idx" ON "users" USING btree ("email");
CREATE INDEX "users_phone_idx" ON "users" USING btree ("phone");
CREATE INDEX "users_role_idx" ON "users" USING btree ("role");
CREATE UNIQUE INDEX "categories_slug_idx" ON "categories" USING btree ("slug");
CREATE INDEX "categories_parent_idx" ON "categories" USING btree ("parent_id");
CREATE INDEX "categories_active_idx" ON "categories" USING btree ("is_active");
CREATE INDEX "categories_archived_idx" ON "categories" USING btree ("archived");
CREATE INDEX "categories_featured_idx" ON "categories" USING btree ("is_featured");
CREATE INDEX "categories_display_order_idx" ON "categories" USING btree ("display_order");
CREATE INDEX "categories_created_at_idx" ON "categories" USING btree ("created_at");
CREATE INDEX "categories_active_featured_idx" ON "categories" USING btree ("is_active","is_featured");
CREATE INDEX "categories_parent_active_idx" ON "categories" USING btree ("parent_id","is_active");
CREATE INDEX "product_images_product_idx" ON "product_images" USING btree ("product_id");
CREATE INDEX "product_tags_product_idx" ON "product_tags" USING btree ("product_id");
CREATE INDEX "product_tags_tag_idx" ON "product_tags" USING btree ("tag");
CREATE UNIQUE INDEX "product_tags_unique" ON "product_tags" USING btree ("product_id","tag");
CREATE INDEX "product_variants_product_idx" ON "product_variants" USING btree ("product_id");
CREATE UNIQUE INDEX "product_variants_sku_idx" ON "product_variants" USING btree ("sku");
CREATE UNIQUE INDEX "products_slug_idx" ON "products" USING btree ("slug");
CREATE INDEX "products_category_idx" ON "products" USING btree ("category_id");
CREATE INDEX "products_archived_idx" ON "products" USING btree ("archived");
CREATE INDEX "reviews_product_idx" ON "reviews" USING btree ("product_id");
CREATE INDEX "reviews_user_idx" ON "reviews" USING btree ("user_id");
CREATE INDEX "reviews_order_id_idx" ON "reviews" USING btree ("order_id");
CREATE INDEX "reviews_approved_idx" ON "reviews" USING btree ("is_approved");
CREATE INDEX "reviews_is_verified_purchase_idx" ON "reviews" USING btree ("is_verified_purchase");
CREATE UNIQUE INDEX "reviews_unique_product_user" ON "reviews" USING btree ("product_id","user_id");
CREATE INDEX "deliveries_courier_idx" ON "deliveries" USING btree ("courier_id");
CREATE INDEX "deliveries_status_idx" ON "deliveries" USING btree ("status");
CREATE INDEX "deliveries_scheduled_date_idx" ON "deliveries" USING btree ("scheduled_date");
CREATE INDEX "delivery_tracking_delivery_idx" ON "delivery_tracking" USING btree ("delivery_id");
CREATE INDEX "delivery_tracking_created_at_idx" ON "delivery_tracking" USING btree ("created_at");
CREATE INDEX "order_items_order_idx" ON "order_items" USING btree ("order_id");
CREATE INDEX "order_items_product_idx" ON "order_items" USING btree ("product_id");
CREATE INDEX "order_items_basket_idx" ON "order_items" USING btree ("basket_id");
CREATE INDEX "orders_whatsapp_handoff_idx" ON "orders" USING btree ("whatsapp_handoff_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "orders"."whatsapp_handoff_at" is not null;
CREATE INDEX "orders_user_idx" ON "orders" USING btree ("user_id");
CREATE INDEX "orders_status_idx" ON "orders" USING btree ("status");
CREATE UNIQUE INDEX "orders_number_idx" ON "orders" USING btree ("order_number");
CREATE INDEX "orders_created_at_idx" ON "orders" USING btree ("created_at");
CREATE INDEX "orders_pickup_date_idx" ON "orders" USING btree ("pickup_date");
CREATE INDEX "orders_pickup_status_idx" ON "orders" USING btree ("pickup_status");
CREATE INDEX "orders_pickup_slot_idx" ON "orders" USING btree ("pickup_slot_id");
CREATE INDEX "basket_analytics_basket_idx" ON "basket_analytics" USING btree ("basket_id");
CREATE INDEX "basket_analytics_user_idx" ON "basket_analytics" USING btree ("user_id");
CREATE INDEX "basket_analytics_event_type_idx" ON "basket_analytics" USING btree ("event_type");
CREATE INDEX "basket_analytics_created_at_idx" ON "basket_analytics" USING btree ("created_at");
CREATE INDEX "basket_contents_basket_variant_idx" ON "basket_contents" USING btree ("basket_variant_id");
CREATE INDEX "basket_extras_basket_variant_idx" ON "basket_extras" USING btree ("basket_variant_id");
CREATE INDEX "basket_favorites_user_idx" ON "basket_favorites" USING btree ("user_id");
CREATE INDEX "basket_favorites_basket_idx" ON "basket_favorites" USING btree ("basket_id");
CREATE UNIQUE INDEX "basket_favorites_unique" ON "basket_favorites" USING btree ("user_id","basket_id");
CREATE INDEX "basket_media_basket_idx" ON "basket_media" USING btree ("basket_id");
CREATE INDEX "basket_products_basket_idx" ON "basket_products" USING btree ("basket_id");
CREATE INDEX "basket_products_basket_variant_idx" ON "basket_products" USING btree ("basket_variant_id");
CREATE INDEX "basket_products_product_idx" ON "basket_products" USING btree ("product_id");
CREATE INDEX "basket_reviews_basket_idx" ON "basket_reviews" USING btree ("basket_id");
CREATE INDEX "basket_reviews_user_idx" ON "basket_reviews" USING btree ("user_id");
CREATE INDEX "basket_reviews_order_id_idx" ON "basket_reviews" USING btree ("order_id");
CREATE INDEX "basket_reviews_approved_idx" ON "basket_reviews" USING btree ("is_approved");
CREATE UNIQUE INDEX "basket_reviews_unique_basket_user" ON "basket_reviews" USING btree ("basket_id","user_id");
CREATE UNIQUE INDEX "basket_templates_slug_idx" ON "basket_templates" USING btree ("slug");
CREATE INDEX "basket_templates_type_idx" ON "basket_templates" USING btree ("type");
CREATE INDEX "basket_templates_category_idx" ON "basket_templates" USING btree ("category_id");
CREATE INDEX "basket_templates_is_active_idx" ON "basket_templates" USING btree ("is_active");
CREATE INDEX "basket_templates_display_order_idx" ON "basket_templates" USING btree ("display_order");
CREATE INDEX "basket_variants_basket_idx" ON "basket_variants" USING btree ("basket_id");
CREATE UNIQUE INDEX "basket_variants_unique" ON "basket_variants" USING btree ("basket_id","variant");
CREATE UNIQUE INDEX "baskets_slug_idx" ON "baskets" USING btree ("slug");
CREATE INDEX "baskets_category_idx" ON "baskets" USING btree ("category_id");
CREATE INDEX "baskets_type_idx" ON "baskets" USING btree ("type");
CREATE INDEX "baskets_archived_idx" ON "baskets" USING btree ("archived");
CREATE INDEX "baskets_created_at_idx" ON "baskets" USING btree ("created_at");
CREATE INDEX "coupon_usage_coupon_idx" ON "coupon_usage" USING btree ("coupon_id");
CREATE INDEX "coupon_usage_user_idx" ON "coupon_usage" USING btree ("user_id");
CREATE INDEX "coupon_usage_order_idx" ON "coupon_usage" USING btree ("order_id");
CREATE UNIQUE INDEX "coupon_usage_unique_coupon_order" ON "coupon_usage" USING btree ("coupon_id","order_id");
CREATE UNIQUE INDEX "coupons_code_idx" ON "coupons" USING btree ("code");
CREATE INDEX "coupons_active_idx" ON "coupons" USING btree ("is_active");
CREATE INDEX "notifications_user_id_idx" ON "notifications" USING btree ("user_id");
CREATE INDEX "notifications_type_idx" ON "notifications" USING btree ("type");
CREATE INDEX "notifications_channel_idx" ON "notifications" USING btree ("channel");
CREATE INDEX "notifications_is_read_idx" ON "notifications" USING btree ("is_read");
CREATE INDEX "whatsapp_messages_phone_idx" ON "whatsapp_messages" USING btree ("phone");
CREATE INDEX "whatsapp_messages_user_idx" ON "whatsapp_messages" USING btree ("user_id");
CREATE INDEX "whatsapp_messages_created_at_idx" ON "whatsapp_messages" USING btree ("created_at");
CREATE INDEX "expenses_category_idx" ON "expenses" USING btree ("category");
CREATE INDEX "expenses_date_idx" ON "expenses" USING btree ("date");
CREATE INDEX "inventory_logs_product_idx" ON "inventory_logs" USING btree ("product_id");
CREATE INDEX "inventory_logs_type_idx" ON "inventory_logs" USING btree ("type");
CREATE INDEX "inventory_logs_type_date_idx" ON "inventory_logs" USING btree ("type","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);
CREATE INDEX "inventory_logs_created_at_idx" ON "inventory_logs" USING btree ("created_at");
CREATE INDEX "finance_accounts_type_idx" ON "finance_accounts" USING btree ("type");
CREATE INDEX "finance_batches_product_idx" ON "finance_batches" USING btree ("product_id");
CREATE INDEX "finance_batches_date_idx" ON "finance_batches" USING btree ("date");
CREATE INDEX "finance_ledger_account_idx" ON "finance_ledger" USING btree ("account_id");
CREATE INDEX "finance_ledger_date_idx" ON "finance_ledger" USING btree ("date");
CREATE INDEX "finance_ledger_account_date_idx" ON "finance_ledger" USING btree ("account_id","date");
CREATE INDEX "finance_ledger_ref_idx" ON "finance_ledger" USING btree ("ref_kind","ref_id");
CREATE INDEX "finance_payments_supplier_idx" ON "finance_payments" USING btree ("supplier_id");
CREATE INDEX "finance_payments_account_idx" ON "finance_payments" USING btree ("account_id");
CREATE INDEX "finance_payments_date_idx" ON "finance_payments" USING btree ("date");
CREATE INDEX "finance_purchases_supplier_idx" ON "finance_purchases" USING btree ("supplier_id");
CREATE INDEX "finance_purchases_product_idx" ON "finance_purchases" USING btree ("product_id");
CREATE INDEX "finance_purchases_date_idx" ON "finance_purchases" USING btree ("date");
CREATE INDEX "finance_suppliers_name_idx" ON "finance_suppliers" USING btree ("name");
CREATE INDEX "about_us_regions_display_order_idx" ON "about_us_regions" USING btree ("display_order");
CREATE INDEX "about_us_regions_active_idx" ON "about_us_regions" USING btree ("is_active");
CREATE INDEX "about_us_sections_display_order_idx" ON "about_us_sections" USING btree ("display_order");
CREATE INDEX "about_us_sections_section_type_idx" ON "about_us_sections" USING btree ("section_type");
CREATE INDEX "about_us_sections_active_idx" ON "about_us_sections" USING btree ("is_active");
CREATE INDEX "about_us_stats_display_order_idx" ON "about_us_stats" USING btree ("display_order");
CREATE INDEX "about_us_stats_active_idx" ON "about_us_stats" USING btree ("is_active");
CREATE INDEX "wishlist_user_idx" ON "wishlist" USING btree ("user_id");
CREATE INDEX "wishlist_product_idx" ON "wishlist" USING btree ("product_id");
CREATE UNIQUE INDEX "wishlist_unique_user_product" ON "wishlist" USING btree ("user_id","product_id");
CREATE UNIQUE INDEX "category_daily_stats_date_category_idx" ON "category_daily_stats" USING btree ("snapshot_date","category_id");
CREATE INDEX "category_daily_stats_date_idx" ON "category_daily_stats" USING btree ("snapshot_date");
CREATE UNIQUE INDEX "daily_snapshots_date_idx" ON "daily_snapshots" USING btree ("snapshot_date");
CREATE UNIQUE INDEX "hourly_sales_stats_date_hour_idx" ON "hourly_sales_stats" USING btree ("snapshot_date","hour");
CREATE UNIQUE INDEX "product_daily_stats_date_product_variant_idx" ON "product_daily_stats" USING btree ("snapshot_date","product_id","variant_id");
CREATE INDEX "product_daily_stats_product_idx" ON "product_daily_stats" USING btree ("product_id");
CREATE INDEX "product_daily_stats_date_idx" ON "product_daily_stats" USING btree ("snapshot_date");
CREATE INDEX "web_vitals_metric_name_idx" ON "web_vitals" USING btree ("metric_name");
CREATE INDEX "web_vitals_rating_idx" ON "web_vitals" USING btree ("rating");
CREATE INDEX "web_vitals_created_at_idx" ON "web_vitals" USING btree ("created_at");
CREATE INDEX "web_vitals_url_idx" ON "web_vitals" USING btree ("url");
CREATE UNIQUE INDEX "daily_summaries_date_idx" ON "daily_summaries" USING btree ("date");
CREATE INDEX "pickup_slots_date_idx" ON "pickup_slots" USING btree ("date");
CREATE INDEX "pickup_slots_status_idx" ON "pickup_slots" USING btree ("status");
CREATE INDEX "pickup_slots_date_start_idx" ON "pickup_slots" USING btree ("date","start_time");
CREATE INDEX "admin_logs_user_idx" ON "admin_logs" USING btree ("user_id");
CREATE INDEX "admin_logs_action_idx" ON "admin_logs" USING btree ("action");
CREATE INDEX "admin_logs_entity_idx" ON "admin_logs" USING btree ("entity_type","entity_id");
CREATE INDEX "admin_logs_created_at_idx" ON "admin_logs" USING btree ("created_at");
CREATE INDEX "audit_logs_user_idx" ON "audit_logs" USING btree ("user_id");
CREATE INDEX "audit_logs_action_idx" ON "audit_logs" USING btree ("action");
CREATE INDEX "audit_logs_resource_idx" ON "audit_logs" USING btree ("resource");
CREATE INDEX "audit_logs_resource_id_idx" ON "audit_logs" USING btree ("resource_id");
CREATE INDEX "audit_logs_success_idx" ON "audit_logs" USING btree ("success");
CREATE INDEX "audit_logs_ip_address_idx" ON "audit_logs" USING btree ("ip_address");
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");
CREATE INDEX "chat_messages_user_id_idx" ON "chat_messages" USING btree ("user_id");
CREATE INDEX "chat_messages_session_id_idx" ON "chat_messages" USING btree ("session_id");
CREATE INDEX "chat_messages_created_at_idx" ON "chat_messages" USING btree ("created_at");
CREATE INDEX "chat_messages_is_read_idx" ON "chat_messages" USING btree ("is_read");
CREATE INDEX "chat_sessions_user_id_idx" ON "chat_sessions" USING btree ("user_id");
CREATE INDEX "chat_sessions_status_idx" ON "chat_sessions" USING btree ("status");
CREATE INDEX "chat_sessions_assigned_to_idx" ON "chat_sessions" USING btree ("assigned_to");
CREATE INDEX "chat_sessions_last_message_at_idx" ON "chat_sessions" USING btree ("last_message_at");
CREATE INDEX "storefront_presence_recent_idx" ON "storefront_presence" USING btree ("last_seen_at");
CREATE INDEX "storefront_presence_path_recent_idx" ON "storefront_presence" USING btree ("path","last_seen_at");
CREATE INDEX "fresh_campaign_variant_idx" ON "fresh_campaigns" USING btree ("variant_id");
CREATE INDEX "fresh_reservation_campaign_idx" ON "fresh_reservations" USING btree ("campaign_id");
CREATE INDEX "fresh_reservation_user_idx" ON "fresh_reservations" USING btree ("user_id");
CREATE UNIQUE INDEX "fresh_wish_owner_product_uq" ON "fresh_wishes" USING btree ("user_id","product_id");
