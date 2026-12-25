import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  HttpException,
  HttpStatus,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { config } from '../../config';
import { DeliveryType, Language, PizzaSize } from '../../common/types';
import { MenuService } from '../../modules/menu/menu.service';
import { OrderService } from '../../modules/order/order.service';
import { CustomerService } from '../../modules/customer/customer.service';
import { TelegramService } from '../telegram/telegram.service';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  verifyTelegramInitData,
} from './telegram-auth';
import { CartItemEntity } from '../../core/entity/cart-item.entity';
import { CustomerProfileEntity } from '../../core/entity/customer-profile.entity';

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

interface WebAppProfileDto {
  full_name: string;
  phone_number: string | null;
  language: Language;
  delivery_type: DeliveryType;
  delivery_address: string | null;
  branch_name: string | null;
}

interface WebAppMenuItemDto {
  id: string;
  code: string;
  category: string;
  name_en: string;
  name_ru: string;
  name_uz: string;
  description_en: string;
  description_ru: string;
  description_uz: string;
  ingredients_en: string;
  ingredients_ru: string;
  ingredients_uz: string;
  base_price: number;
  price_small: number | null;
  price_medium: number | null;
  price_large: number | null;
  image_url: string | null;
  is_available: boolean;
}

interface SignUpDto {
  fullName: string;
  phone: string;
  password: string;
  lang?: Language;
}

interface LoginDto {
  phone: string;
  password: string;
}

@Controller('api/webapp')
export class WebAppController {
  private readonly loginAttempts = new Map<
    string,
    { count: number; resetAt: number }
  >();

  constructor(
    private readonly menuService: MenuService,
    private readonly orderService: OrderService,
    private readonly customerService: CustomerService,
    private readonly telegramService: TelegramService,
  ) {}

  private normalizePhone(raw: string): string {
    return String(raw || '').replace(/[^\d+]/g, '').slice(0, 20);
  }

  private safeProfile(p: CustomerProfileEntity) {
    return {
      full_name: p.full_name,
      phone_number: p.phone_number,
      language: p.language,
      delivery_type: p.delivery_type,
      delivery_address: p.delivery_address,
    };
  }

  private checkRateLimit(key: string) {
    const now = Date.now();
    const rec = this.loginAttempts.get(key);
    if (rec && now < rec.resetAt && rec.count >= 10) {
      throw new HttpException(
        'Too many attempts. Please wait 5 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!rec || now >= rec.resetAt) {
      this.loginAttempts.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
    } else {
      rec.count += 1;
    }
  }

  private resolveUser(
    initData?: string,
    authorization?: string,
  ): { userId: string; chatId: string } | null {
    if (authorization?.startsWith('Bearer ')) {
      const token = authorization.slice(7).trim();
      const session = verifySessionToken(token, config.BOT_TOKEN);
      if (session) {
        return { userId: session.userId, chatId: session.chatId };
      }
    }
    const verified = verifyTelegramInitData(initData || '', config.BOT_TOKEN);
    if (verified) {
      const uid = String(verified.user.id);
      return { userId: uid, chatId: uid };
    }
    return null;
  }

  private requireUser(initData?: string, authorization?: string) {
    const user = this.resolveUser(initData, authorization);
    if (!user) {
      throw new UnauthorizedException('Please log in or sign up to continue.');
    }
    return user;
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

  @Post('auth/signup')
  async signUp(
    @Headers('x-telegram-init-data') initData: string | undefined,
    @Body() body: SignUpDto,
  ) {
    const fullName = String(body?.fullName || '').trim().slice(0, 100);
    const phone = this.normalizePhone(body?.phone);
    const password = String(body?.password || '');

    if (fullName.length < 2) {
      throw new BadRequestException('Name must be at least 2 characters.');
    }
    if (phone.length < 7) {
      throw new BadRequestException('Please enter a valid phone number.');
    }
    if (password.length < 6 || password.length > 128) {
      throw new BadRequestException(
        'Password must be between 6 and 128 characters.',
      );
    }

    this.checkRateLimit(`signup:${phone}`);

    const existingByPhone = await this.customerService.findByPhoneNumber(phone);
    if (existingByPhone?.password_hash) {
      throw new ConflictException(
        'An account with this phone number already exists. Please log in.',
      );
    }

    const tgVerified = verifyTelegramInitData(initData || '', config.BOT_TOKEN);
    const lang: Language =
      body.lang === 'uz' || body.lang === 'en' ? body.lang : 'ru';

    let profile: CustomerProfileEntity;
    if (tgVerified) {
      const uid = String(tgVerified.user.id);
      profile = await this.customerService.getOrCreateProfile(uid, uid, lang);
    } else if (existingByPhone) {
      profile = existingByPhone;
    } else {
      const webId = `web_${crypto.randomUUID()}`;
      profile = await this.customerService.getOrCreateProfile(
        webId,
        webId,
        lang,
      );
    }

    profile.full_name = fullName;
    profile.phone_number = phone;
    profile.password_hash = hashPassword(password);
    profile.language = lang;
    await this.customerService.saveProfile(profile);

    const token = signSessionToken(
      { userId: profile.user_id, chatId: profile.chat_id },
      config.BOT_TOKEN,
    );

    return { token, profile: this.safeProfile(profile) };
  }

  @Post('auth/login')
  async login(@Body() body: LoginDto) {
    const phone = this.normalizePhone(body?.phone);
    const password = String(body?.password || '');
    if (!phone || !password) {
      throw new BadRequestException('Phone and password are required.');
    }

    this.checkRateLimit(`login:${phone}`);

    const profile = await this.customerService.findByPhoneNumber(phone);
    if (
      !profile?.password_hash ||
      !verifyPassword(password, profile.password_hash)
    ) {
      throw new UnauthorizedException('Invalid phone number or password.');
    }

    const token = signSessionToken(
      { userId: profile.user_id, chatId: profile.chat_id },
      config.BOT_TOKEN,
    );

    return { token, profile: this.safeProfile(profile) };
  }

  @Post('profile')
  async updateProfile(
    @Headers('x-telegram-init-data') initData: string | undefined,
    @Headers('authorization') authorization: string | undefined,
    @Body() body: WebAppProfileDto,
  ) {
    const user = this.requireUser(initData, authorization);
    const profile = await this.customerService.getOrCreateProfile(
      user.chatId,
      user.userId,
    );

    if (body.full_name !== undefined) {
      await this.customerService.setFullName(user.chatId, user.userId, body.full_name);
    }
    if (body.delivery_type && body.delivery_address) {
      await this.customerService.setDeliveryPreference(
        user.chatId,
        user.userId,
        body.delivery_type,
        body.delivery_address,
      );
    }

    const updated = await this.customerService.getOrCreateProfile(
      user.chatId,
      user.userId,
    );

    return this.safeProfile(updated);
  }

  @Post('auth/telegram')
  async loginWithTelegram(@Headers('x-telegram-init-data') initData?: string) {
    const verified = verifyTelegramInitData(initData || '', config.BOT_TOKEN);
    if (!verified) {
      throw new UnauthorizedException('Invalid Telegram session.');
    }
    const uid = String(verified.user.id);
    const defaultLang: Language =
      verified.user.language_code === 'ru'
        ? 'ru'
        : verified.user.language_code === 'uz'
          ? 'uz'
          : 'en';
    const profile = await this.customerService.getOrCreateProfile(
      uid,
      uid,
      defaultLang,
    );
    if (!profile.full_name) {
      const name = [verified.user.first_name, verified.user.last_name]
        .filter(Boolean)
        .join(' ')
        .trim();
      if (name) {
        profile.full_name = name;
        await this.customerService.saveProfile(profile);
      }
    }

    const token = signSessionToken(
      { userId: profile.user_id, chatId: profile.chat_id },
      config.BOT_TOKEN,
    );

    return { token, profile: this.safeProfile(profile) };
  }

  @Get('profile')
  async getProfile(
    @Headers('x-telegram-init-data') initData?: string,
    @Headers('authorization') authorization?: string,
  ) {
    const resolved = this.resolveUser(initData, authorization);
    if (!resolved) {
      return {
        authenticated: false,
        hasTelegramInitData: Boolean(
          verifyTelegramInitData(initData || '', config.BOT_TOKEN),
        ),
        profile: null,
      };
    }

    const profile = await this.customerService.getOrCreateProfile(
      resolved.chatId,
      resolved.userId,
    );

    return {
      authenticated: true,
      hasTelegramInitData: Boolean(
        verifyTelegramInitData(initData || '', config.BOT_TOKEN),
      ),
      profile: this.safeProfile(profile),
    };
  }

  @Get('menu/full')
  async getFullMenu() {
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

  @Get('orders')
  async getMyOrders(
    @Headers('x-telegram-init-data') initData?: string,
    @Headers('authorization') authorization?: string,
  ) {
    const user = this.requireUser(initData, authorization);
    return this.orderService.getUserOrders(user.chatId, user.userId, 15);
  }

  @Post('favorites/toggle')
  async toggleFavorite(
    @Headers('x-telegram-init-data') initData: string | undefined,
    @Headers('authorization') authorization: string | undefined,
    @Body() body: { productId: string },
  ) {
    const user = this.requireUser(initData, authorization);
    return this.customerService.toggleFavorite(user.chatId, user.userId, body.productId);
  }

  @Post('orders')
  async createOrder(
    @Headers('x-telegram-init-data') initData: string | undefined,
    @Headers('authorization') authorization: string | undefined,
    @Body() body: CreateWebAppOrderDto,
  ) {
    const user = this.requireUser(initData, authorization);

    if (!Array.isArray(body?.items) || body.items.length === 0) {
      throw new BadRequestException('Order must contain at least one item.');
    }

    const deliveryType: DeliveryType =
      body.deliveryType === 'pickup' ? 'pickup' : 'delivery';
    const address = body.deliveryAddress?.trim().slice(0, 300) || null;
    if (deliveryType === 'delivery' && !address) {
      throw new BadRequestException('Delivery address is required.');
    }

    const profile = await this.customerService.getOrCreateProfile(
      user.chatId,
      user.userId,
    );
    const lang: Language =
      body.lang === 'uz' || body.lang === 'en' || body.lang === 'ru'
        ? body.lang
        : profile.language || 'ru';

    const customerName =
      body.customerName?.trim().slice(0, 100) ||
      profile.full_name ||
      'Customer';
    const customerPhone =
      this.normalizePhone(body.customerPhone || '') ||
      profile.phone_number ||
      null;

    if (body.customerName?.trim()) {
      await this.customerService.setFullName(
        user.chatId,
        user.userId,
        customerName,
      );
    }
    if (customerPhone) {
      await this.customerService.setPhoneNumber(
        user.chatId,
        user.userId,
        customerPhone,
      );
    }
    await this.customerService.setDeliveryPreference(
      user.chatId,
      user.userId,
      deliveryType,
      address ?? undefined,
    );

    const cartLikeItems: CartItemEntity[] = [];
    for (const item of body.items.slice(0, 30)) {
      const qty = Math.max(1, Math.min(20, Math.floor(Number(item.quantity) || 1)));
      const product = await this.menuService.findById(String(item.productId || ''));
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
            Array.isArray(item.toppingIds) ? item.toppingIds.slice(0, 15) : [],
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
      chatId: user.chatId,
      userId: user.userId,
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
      user.chatId,
      user.userId,
      order,
      drinkItem?.product_id,
      drinkItem?.product_name,
    );

    if (!user.chatId.startsWith('web_')) {
      await this.telegramService.notifyCustomerOrderCreated(order, lang);
    }
    await this.telegramService.notifyNewOrder(order);

    return { ok: true, order };
  }
}
