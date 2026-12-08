import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { config } from '../../config';
import { DeliveryType, Language, PizzaSize } from '../../common/types';
import { MenuService } from '../../modules/menu/menu.service';
import { OrderService } from '../../modules/order/order.service';
import { CustomerService } from '../../modules/customer/customer.service';
import { TelegramService } from '../telegram/telegram.service';
import { verifyTelegramInitData } from './telegram-auth';
import { CartItemEntity } from '../../core/entity/cart-item.entity';

interface WebAppOrderItemDto {
  productId: string;
  size?: PizzaSize;
  crustId?: string;
  extraCheese?: boolean;
  toppingIds?: string[];
  quantity: number;
}

interface CreateWebAppOrderDto {
  items: WebAppOrderItemDto[];
  deliveryType: DeliveryType;
  deliveryAddress?: string;
  customerName?: string;
  customerPhone?: string;
  lang?: Language;
}

@Controller('api/webapp')
export class WebAppController {
  constructor(
    private readonly menuService: MenuService,
    private readonly orderService: OrderService,
    private readonly customerService: CustomerService,
    private readonly telegramService: TelegramService,
  ) {}

  private requireTelegramUser(initData?: string) {
    const verified = verifyTelegramInitData(initData || '', config.BOT_TOKEN);
    if (!verified) {
      throw new UnauthorizedException(
        'Invalid or missing Telegram WebApp initData. Open this app inside Telegram.',
      );
    }
    return verified.user;
  }

  @Get('menu')
  async getMenu() {
    const all = await this.menuService.getAllProducts();
    const available = all.filter((p) => p.is_available);
    return {
      pizzas: available.filter((p) => p.category === 'pizza'),
      crusts: available.filter((p) => p.category === 'crust'),
      toppings: available.filter((p) => p.category === 'topping'),
      drinks: available.filter((p) => p.category === 'drink'),
      sides: available.filter((p) => p.category === 'side'),
    };
  }

  @Get('profile')
  async getProfile(@Headers('x-telegram-init-data') initData?: string) {
    const verified = verifyTelegramInitData(initData || '', config.BOT_TOKEN);
    if (!verified) {
      return {
        authenticated: false,
        isAdmin: false,
        profile: null,
      };
    }

    const userId = String(verified.user.id);
    const defaultLang: Language =
      verified.user.language_code === 'ru'
        ? 'ru'
        : verified.user.language_code === 'uz'
          ? 'uz'
          : 'en';

    const profile = await this.customerService.getOrCreateProfile(
      userId,
      userId,
      defaultLang,
    );

    return {
      authenticated: true,
      isAdmin: config.ADMIN_IDS.includes(userId),
      telegramUser: verified.user,
      profile,
    };
  }

  @Get('orders')
  async getMyOrders(@Headers('x-telegram-init-data') initData?: string) {
    const user = this.requireTelegramUser(initData);
    const userId = String(user.id);
    return this.orderService.getUserOrders(userId, userId, 15);
  }

  @Post('orders')
  async createOrder(
    @Headers('x-telegram-init-data') initData: string | undefined,
    @Body() body: CreateWebAppOrderDto,
  ) {
    const user = this.requireTelegramUser(initData);
    const userId = String(user.id);

    if (!Array.isArray(body?.items) || body.items.length === 0) {
      throw new BadRequestException('Order must contain at least one item.');
    }

    const deliveryType: DeliveryType =
      body.deliveryType === 'pickup' ? 'pickup' : 'delivery';
    const address = body.deliveryAddress?.trim() || null;
    if (deliveryType === 'delivery' && !address) {
      throw new BadRequestException('Delivery address is required.');
    }

    const profile = await this.customerService.getOrCreateProfile(
      userId,
      userId,
    );
    const lang: Language = body.lang || profile.language || 'ru';

    const customerName =
      body.customerName?.trim() ||
      profile.full_name ||
      [user.first_name, user.last_name].filter(Boolean).join(' ') ||
      user.username ||
      'Customer';
    const customerPhone =
      body.customerPhone?.trim() || profile.phone_number || null;

    if (body.customerName?.trim()) {
      await this.customerService.setFullName(userId, userId, customerName);
    }
    if (body.customerPhone?.trim()) {
      await this.customerService.setPhoneNumber(
        userId,
        userId,
        body.customerPhone.trim(),
      );
    }
    await this.customerService.setDeliveryPreference(
      userId,
      userId,
      deliveryType,
      address ?? undefined,
    );

    const cartLikeItems: CartItemEntity[] = [];
    for (const item of body.items) {
      const qty = Math.max(1, Math.min(20, Number(item.quantity) || 1));
      const product = await this.menuService.findById(item.productId);
      if (!product || !product.is_available) {
        throw new BadRequestException(
          `Product is unavailable: ${item.productId}`,
        );
      }

      if (product.category === 'pizza') {
        const size: PizzaSize =
          item.size === 'small' || item.size === 'large'
            ? item.size
            : 'medium';
        const { unitPrice, customizations } =
          await this.menuService.calculatePizzaUnitPrice(
            product,
            size,
            item.crustId,
            Boolean(item.extraCheese),
            Array.isArray(item.toppingIds) ? item.toppingIds : [],
            lang,
          );
        cartLikeItems.push({
          product_id: product.id,
          product_name: this.menuService.getLocalizedName(product, lang),
          size,
          quantity: qty,
          unit_price: unitPrice,
          customizations,
        } as CartItemEntity);
      } else {
        cartLikeItems.push({
          product_id: product.id,
          product_name: this.menuService.getLocalizedName(product, lang),
          size: null,
          quantity: qty,
          unit_price: Number(product.base_price),
          customizations: {},
        } as CartItemEntity);
      }
    }

    const order = await this.orderService.createOrderFromCart({
      chatId: userId,
      userId,
      customerName,
      customerPhone,
      cartItems: cartLikeItems,
      deliveryType,
      deliveryAddress: address,
    });

    const allProducts = await this.menuService.getAllProducts();
    const drinkItem = cartLikeItems.find((i) => {
      const p = allProducts.find((prod) => prod.id === i.product_id);
      return p?.category === 'drink';
    });
    await this.customerService.learnPreferencesFromOrder(
      userId,
      userId,
      order,
      drinkItem?.product_id,
      drinkItem?.product_name,
    );

    await this.telegramService.notifyCustomerOrderCreated(order, lang);
    await this.telegramService.notifyNewOrder(order);

    return { ok: true, order };
  }
}
