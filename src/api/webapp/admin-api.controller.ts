import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  UnauthorizedException,
} from '@nestjs/common';
import { config } from '../../config';
import { ORDER_STATUSES, type OrderStatus } from '../../common/types';
import { MenuService } from '../../modules/menu/menu.service';
import { OrderService } from '../../modules/order/order.service';
import { TelegramService } from '../telegram/telegram.service';
import { verifyTelegramInitData } from './telegram-auth';

@Controller('api/admin')
export class AdminApiController {
  constructor(
    private readonly orderService: OrderService,
    private readonly menuService: MenuService,
    private readonly telegramService: TelegramService,
  ) {}

  private authorizeAdmin(initData?: string, adminSecret?: string) {
    if (initData) {
      const verified = verifyTelegramInitData(initData, config.BOT_TOKEN);
      if (verified && config.ADMIN_IDS.includes(String(verified.user.id))) {
        return;
      }
    }
    if (
      config.ADMIN_SECRET &&
      adminSecret &&
      adminSecret === config.ADMIN_SECRET
    ) {
      return;
    }
    throw new UnauthorizedException('Admin access denied.');
  }

  @Get('orders')
  async getOrders(
    @Headers('x-telegram-init-data') initData?: string,
    @Headers('x-admin-secret') adminSecret?: string,
  ) {
    this.authorizeAdmin(initData, adminSecret);
    return this.orderService.getRecentOrders(50);
  }

  @Get('stats')
  async getStats(
    @Headers('x-telegram-init-data') initData?: string,
    @Headers('x-admin-secret') adminSecret?: string,
  ) {
    this.authorizeAdmin(initData, adminSecret);
    return this.orderService.getDailyStats();
  }

  @Patch('orders/:id/status')
  async updateOrderStatus(
    @Param('id') id: string,
    @Body('status') status: OrderStatus,
    @Headers('x-telegram-init-data') initData?: string,
    @Headers('x-admin-secret') adminSecret?: string,
  ) {
    this.authorizeAdmin(initData, adminSecret);
    if (!ORDER_STATUSES.includes(status)) {
      throw new BadRequestException(`Invalid status: ${status}`);
    }
    const updated = await this.orderService.updateOrderStatusAdmin(id, status);
    if (!updated) {
      throw new NotFoundException('Order not found');
    }
    await this.telegramService.notifyCustomerStatusUpdated(updated);
    return updated;
  }

  @Get('menu')
  async getMenu(
    @Headers('x-telegram-init-data') initData?: string,
    @Headers('x-admin-secret') adminSecret?: string,
  ) {
    this.authorizeAdmin(initData, adminSecret);
    return this.menuService.getAllProducts();
  }

  @Patch('menu/:id/toggle')
  async toggleProduct(
    @Param('id') id: string,
    @Headers('x-telegram-init-data') initData?: string,
    @Headers('x-admin-secret') adminSecret?: string,
  ) {
    this.authorizeAdmin(initData, adminSecret);
    const updated = await this.menuService.toggleAvailability(id);
    if (!updated) {
      throw new NotFoundException('Product not found');
    }
    return updated;
  }
}
