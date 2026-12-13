import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { OrderEntity } from '../../core/entity/order.entity';
import { OrderItemEntity } from '../../core/entity/order-item.entity';
import { CartItemEntity } from '../../core/entity/cart-item.entity';
import { DeliveryType, OrderStatus } from '../../common/types';

export interface DailyOrderStats {
  totalOrders: number;
  totalRevenue: number;
  byStatus: Record<string, number>;
}

@Injectable()
export class OrderService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
    @InjectRepository(OrderItemEntity)
    private readonly orderItemRepo: Repository<OrderItemEntity>,
  ) {}

  private generateOrderNumber(): string {
    const now = new Date();
    const hhmm =
      String(now.getHours()).padStart(2, '0') +
      String(now.getMinutes()).padStart(2, '0');
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `PZ-${hhmm}-${rand}`;
  }

  async createOrderFromCart(params: {
    chatId: string;
    userId: string;
    customerName: string | null;
    customerPhone: string | null;
    cartItems: CartItemEntity[];
    deliveryType: DeliveryType;
    deliveryAddress: string | null;
    latitude?: number | null;
    longitude?: number | null;
    branchId?: string | null;
    branchName?: string | null;
  }): Promise<OrderEntity> {
    const totalPrice =
      Math.round(
        params.cartItems.reduce(
          (sum, item) => sum + Number(item.unit_price) * item.quantity,
          0,
        ) * 100,
      ) / 100;

    const order = this.orderRepo.create({
      order_number: this.generateOrderNumber(),
      chat_id: params.chatId,
      user_id: params.userId,
      customer_name: params.customerName,
      customer_phone: params.customerPhone,
      status: 'Pending',
      total_price: totalPrice,
      delivery_type: params.deliveryType,
      delivery_address:
        params.deliveryType === 'delivery' ? params.deliveryAddress : null,
      latitude: params.deliveryType === 'delivery' ? (params.latitude ?? null) : null,
      longitude: params.deliveryType === 'delivery' ? (params.longitude ?? null) : null,
      branch_id: params.deliveryType === 'pickup' ? (params.branchId ?? null) : null,
      branch_name: params.deliveryType === 'pickup' ? (params.branchName ?? null) : null,
      items: params.cartItems.map((ci) =>
        this.orderItemRepo.create({
          product_id: ci.product_id,
          product_name: ci.product_name,
          size: ci.size,
          quantity: ci.quantity,
          unit_price: Number(ci.unit_price),
          customizations: ci.customizations || {},
        }),
      ),
    });

    return this.orderRepo.save(order);
  }

  async getUserOrders(
    chatId: string,
    userId: string,
    limit = 10,
  ): Promise<OrderEntity[]> {
    return this.orderRepo.find({
      where: { chat_id: chatId, user_id: userId },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  async getUserOrderById(
    chatId: string,
    userId: string,
    orderId: string,
  ): Promise<OrderEntity | null> {
    return this.orderRepo.findOne({
      where: { id: orderId, chat_id: chatId, user_id: userId },
    });
  }

  async cancelUserOrder(
    chatId: string,
    userId: string,
    orderId: string,
  ): Promise<{ ok: boolean; order?: OrderEntity }> {
    const order = await this.getUserOrderById(chatId, userId, orderId);
    if (!order) return { ok: false };
    if (order.status !== 'Pending') return { ok: false, order };
    order.status = 'Cancelled';
    const saved = await this.orderRepo.save(order);
    return { ok: true, order: saved };
  }

  // --- Admin-only methods (enforced by TelegramService) ---

  async getRecentOrders(limit = 15): Promise<OrderEntity[]> {
    return this.orderRepo.find({
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  async getOrderByIdAdmin(orderId: string): Promise<OrderEntity | null> {
    return this.orderRepo.findOne({ where: { id: orderId } });
  }

  async updateOrderStatusAdmin(
    orderId: string,
    status: OrderStatus,
  ): Promise<OrderEntity | null> {
    const order = await this.getOrderByIdAdmin(orderId);
    if (!order) return null;
    order.status = status;
    return this.orderRepo.save(order);
  }

  async getTotalOrdersCount(): Promise<number> {
    return this.orderRepo.count();
  }

  async getDailyStats(): Promise<DailyOrderStats> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const orders = await this.orderRepo.find({
      where: { created_at: MoreThanOrEqual(startOfDay) },
    });

    const byStatus: Record<string, number> = {};
    let totalRevenue = 0;

    for (const ord of orders) {
      byStatus[ord.status] = (byStatus[ord.status] || 0) + 1;
      if (ord.status !== 'Cancelled') {
        totalRevenue += Number(ord.total_price);
      }
    }

    return {
      totalOrders: orders.length,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      byStatus,
    };
  }
}

