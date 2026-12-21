// src/lib/services/notificationEvents.ts

import { NotificationService } from './notificationService';

interface EventContext {
  userId: string;
  orderId?: string;
  productId?: string;
  customerId?: string;
  message?: string;
  messageId?: string;
  amount?: number;
  quantity?: number;
  newStatus?: string;
  productName?: string;
  customerName?: string;
  couponCode?: string;
  couponId?: string;
  [key: string]: unknown;
}
 
export class NotificationEvents {
  /**
   * Yeni sifariş yaradıldıqda admin-lərə bildiriş
   */
  static async orderCreated(context: EventContext) {
    await NotificationService.create({
      userId: context.userId,
      type: 'ORDER_CREATED',
      title: 'Yeni sifariş',
      message: `#${context.orderId} nömrəli sifariş yaradıldı`,
      refType: 'ORDER',
      refId: context.orderId,
    });
  }

  /**
   * Yeni sifariş yaradıldıqda bir neçə admin-ə eyni anda bildiriş göndər
   */
  static async orderCreatedBatch(adminUserIds: string[], orderId: string) {
    // Bütün bildirişləri paralel yarada bilərik,
    // lakin çox sayda admin varsa, bir batch insert daha optimal ola bilər.
    // Bu misalda Promise.all istifadə olunur.
    await Promise.all(
      adminUserIds.map(userId =>
        NotificationService.create({
          userId,
          type: 'ORDER_CREATED',
          title: 'Yeni sifariş',
          message: `#${orderId} nömrəli sifariş yaradıldı`,
          refType: 'ORDER',
          refId: orderId,
        })
      )
    );
  }

  static async orderStatusChanged(context: EventContext) {
    await NotificationService.create({
      userId: context.userId,
      type: 'ORDER_STATUS_CHANGED',
      title: 'Sifariş statusu dəyişdi',
      message: `#${context.orderId} sifarişin statusu "${context.newStatus}" olaraq dəyişdi`,
      refType: 'ORDER',
      refId: context.orderId,
    });
  }

  static async lowStock(context: EventContext) {
    await NotificationService.create({
      userId: context.userId,
      type: 'LOW_STOCK',
      title: 'Stok azalıb',
      message: `${context.productName} məhsulunun stoku ${context.quantity} ədədə düşüb`,
      refType: 'PRODUCT',
      refId: context.productId,
    });
  }

  static async outOfStock(context: EventContext) {
    await NotificationService.create({
      userId: context.userId,
      type: 'OUT_OF_STOCK',
      title: 'Stok bitdi',
      message: `${context.productName} məhsulunun stoku tamamilə bitdi`,
      refType: 'PRODUCT',
      refId: context.productId,
    });
  }

  static async newMessage(context: EventContext) {
    await NotificationService.create({
      userId: context.userId,
      type: 'NEW_MESSAGE',
      title: 'Yeni mesaj',
      message: context.message || 'Yeni WhatsApp mesajı gəldi',
      refType: 'MESSAGE',
      refId: context.messageId,
    });
  }

  static async customerRegistered(context: EventContext) {
    await NotificationService.create({
      userId: context.userId,
      type: 'CUSTOMER_REGISTERED',
      title: 'Yeni istifadəçi qeydiyyatı',
      message: `${context.customerName} qeydiyyatdan keçdi`,
      refType: 'USER',
      refId: context.customerId,
    });
  }

  static async paymentReceived(context: EventContext) {
    await NotificationService.create({
      userId: context.userId,
      type: 'PAYMENT_RECEIVED',
      title: 'Ödəniş alındı',
      message: `#${context.orderId} sifarişi üçün ${context.amount} AZN ödəniş alındı`,
      refType: 'ORDER',
      refId: context.orderId,
    });
  }

  static async deliveryStarted(context: EventContext) {
    await NotificationService.create({
      userId: context.userId,
      type: 'DELIVERY_STARTED',
      title: 'Çatdırılma başladı',
      message: `#${context.orderId} sifarişi çatdırılmaya verildi`,
      refType: 'ORDER',
      refId: context.orderId,
    });
  }

  static async deliveryCompleted(context: EventContext) {
    await NotificationService.create({
      userId: context.userId,
      type: 'DELIVERY_COMPLETED',
      title: 'Çatdırılma tamamlandı',
      message: `#${context.orderId} sifarişi müştəriyə çatdırıldı`,
      refType: 'ORDER',
      refId: context.orderId,
    });
  }

  static async couponUsed(context: EventContext) {
    await NotificationService.create({
      userId: context.userId,
      type: 'COUPON_USED',
      title: 'Kupon istifadə edildi',
      message: `${context.couponCode} kuponu istifadə edildi`,
      refType: 'COUPON',
      refId: context.couponId,
    });
  }
}