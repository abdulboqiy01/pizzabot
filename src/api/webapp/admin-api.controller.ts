import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { config } from '../../config';
import { ORDER_STATUSES, type OrderStatus } from '../../common/types';
import { MenuService } from '../../modules/menu/menu.service';
import { OrderService } from '../../modules/order/order.service';
import { CustomerService } from '../../modules/customer/customer.service';
import { TelegramService } from '../telegram/telegram.service';
import { verifyTelegramInitData } from './telegram-auth';
import { ProductEntity } from '../../core/entity/product.entity';

@Controller('api/admin')
export class AdminApiController {
  constructor(
    private readonly orderService: OrderService,
    private readonly menuService: MenuService,
    private readonly customerService: CustomerService,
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
    const [daily, userStats, totalOrders] = await Promise.all([
      this.orderService.getDailyStats(),
      this.customerService.getUserStats(),
      this.orderService.getTotalOrdersCount(),
    ]);
    return { ...daily, userStats, totalOrders };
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

  @Post('menu')
  async createProduct(
    @Body() body: Partial<ProductEntity>,
    @Headers('x-telegram-init-data') initData?: string,
    @Headers('x-admin-secret') adminSecret?: string,
  ) {
    this.authorizeAdmin(initData, adminSecret);
    return this.menuService.createProduct(body);
  }

  @Patch('menu/:id')
  async updateProduct(
    @Param('id') id: string,
    @Body() body: Partial<ProductEntity>,
    @Headers('x-telegram-init-data') initData?: string,
    @Headers('x-admin-secret') adminSecret?: string,
  ) {
    this.authorizeAdmin(initData, adminSecret);
    const updated = await this.menuService.updateProduct(id, body);
    if (!updated) {
      throw new NotFoundException('Product not found');
    }
    return updated;
  }

  @Delete('menu/:id')
  async deleteProduct(
    @Param('id') id: string,
    @Headers('x-telegram-init-data') initData?: string,
    @Headers('x-admin-secret') adminSecret?: string,
  ) {
    this.authorizeAdmin(initData, adminSecret);
    const ok = await this.menuService.deleteProduct(id);
    if (!ok) {
      throw new NotFoundException('Product not found');
    }
    return { deleted: true };
  }
}
