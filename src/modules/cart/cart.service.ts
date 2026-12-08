import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CartItemEntity } from '../../core/entity/cart-item.entity';
import { ItemCustomizations, PizzaSize } from '../../common/types';

export interface AddCartItemInput {
  chatId: string;
  userId: string;
  productId: string;
  productName: string;
  size: PizzaSize | null;
  quantity: number;
  unitPrice: number;
  customizations: ItemCustomizations;
}

@Injectable()
export class CartService {
  constructor(
    @InjectRepository(CartItemEntity)
    private readonly cartRepo: Repository<CartItemEntity>,
  ) {}

  async getCart(chatId: string, userId: string): Promise<CartItemEntity[]> {
    return this.cartRepo.find({
      where: { chat_id: chatId, user_id: userId },
      order: { created_at: 'ASC' },
    });
  }

  async addItem(input: AddCartItemInput): Promise<CartItemEntity> {
    const qty = Math.max(1, Math.min(20, Math.floor(input.quantity || 1)));
    const existing = await this.getCart(input.chatId, input.userId);
    const customJson = JSON.stringify(input.customizations || {});

    const match = existing.find(
      (item) =>
        item.product_id === input.productId &&
        (item.size ?? null) === (input.size ?? null) &&
        JSON.stringify(item.customizations || {}) === customJson,
    );

    if (match) {
      match.quantity = Math.min(20, match.quantity + qty);
      match.unit_price = input.unitPrice;
      return this.cartRepo.save(match);
    }

    const entity = this.cartRepo.create({
      chat_id: input.chatId,
      user_id: input.userId,
      product_id: input.productId,
      product_name: input.productName,
      size: input.size,
      quantity: qty,
      unit_price: input.unitPrice,
      customizations: input.customizations || {},
    });
    return this.cartRepo.save(entity);
  }

  async updateQuantity(
    chatId: string,
    userId: string,
    itemId: string,
    delta: number,
  ): Promise<void> {
    const item = await this.cartRepo.findOne({
      where: { id: itemId, chat_id: chatId, user_id: userId },
    });
    if (!item) return;

    const nextQty = item.quantity + delta;
    if (nextQty <= 0) {
      await this.cartRepo.delete({ id: itemId, chat_id: chatId, user_id: userId });
      return;
    }
    item.quantity = Math.min(20, nextQty);
    await this.cartRepo.save(item);
  }

  async removeItem(
    chatId: string,
    userId: string,
    itemId: string,
  ): Promise<void> {
    await this.cartRepo.delete({ id: itemId, chat_id: chatId, user_id: userId });
  }

  async clearCart(chatId: string, userId: string): Promise<void> {
    await this.cartRepo.delete({ chat_id: chatId, user_id: userId });
  }

  calculateTotal(items: CartItemEntity[]): number {
    const sum = items.reduce(
      (acc, item) => acc + Number(item.unit_price) * item.quantity,
      0,
    );
    return Math.round(sum * 100) / 100;
  }
}

