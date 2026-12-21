-- 014_notification_enum_values.sql
-- notification_type / notification_channel enum-ları DB-də köhnə dəyərlərlə
-- yaradılıb; schema (enums.ts) və notificationService-in istifadə etdiyi
-- dəyərlər çatışmır. Hər ADD VALUE ayrıca statement kimi işlədilməlidir
-- (transaction içində işləmir).

ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'ORDER_CREATED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'ORDER_PAID';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'ORDER_CONFIRMED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'ORDER_SHIPPED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'ORDER_DELIVERED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'ORDER_CANCELLED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'ORDER_STATUS_CHANGED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'NEW_PRODUCT';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'PRODUCT_UPDATED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'LOW_STOCK';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'OUT_OF_STOCK';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'STOCK_RESTOCKED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'NEW_MESSAGE';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'SYSTEM';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'PROMOTION';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'CUSTOMER_REGISTERED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'DELIVERY_STARTED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'DELIVERY_COMPLETED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'PAYMENT_RECEIVED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'COUPON_USED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'WAREHOUSE_ALERT';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'PRICE_CHANGE';

ALTER TYPE "notification_channel" ADD VALUE IF NOT EXISTS 'WHATSAPP';
