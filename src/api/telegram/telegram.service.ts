import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Context, Markup, Telegraf } from 'telegraf';
import { config } from '../../config';
import {
  KEYBOARD_LABELS,
  matchKeyboardAction,
  sizeLabel,
  statusLabel,
  TEXTS,
} from '../../common/i18n';
import {
  DraftPizzaState,
  Language,
  ORDER_STATUSES,
  OrderStatus,
  PizzaSize,
  ProductCategory,
} from '../../common/types';
import { MenuService } from '../../modules/menu/menu.service';
import { CartService } from '../../modules/cart/cart.service';
import { OrderService } from '../../modules/order/order.service';
import { CustomerService } from '../../modules/customer/customer.service';
import { AiService } from '../../modules/ai/ai.service';
import { CartItemEntity } from '../../core/entity/cart-item.entity';
import { OrderEntity } from '../../core/entity/order.entity';

function escapeMarkdown(text: string): string {
  return text.replace(/([\\_*\[\]`])/g, '\\$1');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramService.name);
  private bot: Telegraf;

  constructor(
    private readonly menuService: MenuService,
    private readonly cartService: CartService,
    private readonly orderService: OrderService,
    private readonly customerService: CustomerService,
    private readonly aiService: AiService,
  ) {}

  async onModuleInit() {
    if (!config.BOT_TOKEN) {
      throw new Error(
        'BOT_TOKEN not found. Please set BOT_TOKEN in your .env file.',
      );
    }

    this.bot = new Telegraf(config.BOT_TOKEN);
    this.registerHandlers();

    this.bot
      .launch(() => this.logger.log('Telegram bot connected'))
      .catch((e: Error) =>
        this.logger.error(`Telegram connection failed: ${e.message}`),
      );

    if (config.WEBAPP_URL.startsWith('https://')) {
      try {
        await this.bot.telegram.setChatMenuButton({
          menuButton: {
            type: 'web_app',
            text: '🍕 Меню',
            web_app: { url: `${config.WEBAPP_URL}/webapp/` },
          },
        });
      } catch (e) {
        this.logger.warn(
          `Failed to set chat menu button: ${(e as Error).message}`,
        );
      }
    }
  }

  onModuleDestroy() {
    this.bot?.stop('server stopped');
  }

  private getIds(ctx: Context): {
    chatId: string;
    userId: string;
    name: string;
  } {
    const chatId = String(ctx.chat?.id ?? ctx.from?.id ?? '');
    const userId = String(ctx.from?.id ?? '');
    const name =
      [ctx.from?.first_name, ctx.from?.last_name].filter(Boolean).join(' ') ||
      ctx.from?.username ||
      'Customer';
    return { chatId, userId, name };
  }

  private isAdmin(userId: string): boolean {
    return config.ADMIN_IDS.includes(userId);
  }

  private getMainKeyboard(lang: Language) {
    const k = KEYBOARD_LABELS[lang];
    const webAppLabel =
      lang === 'ru'
        ? '🌐 Открыть сайт (Web App)'
        : lang === 'uz'
          ? '🌐 Saytni ochish (Web App)'
          : '🌐 Open Web App';
    const rows: any[][] = [
      [k.menu, k.cart],
      [k.orders, k.favorites],
      [k.delivery, k.help],
    ];
    if (config.WEBAPP_URL.startsWith('https://')) {
      rows.unshift([
        Markup.button.webApp(webAppLabel, `${config.WEBAPP_URL}/webapp/`),
      ]);
    }
    return Markup.keyboard(rows).resize();
  }

  private getAddressRequestKeyboard(lang: Language) {
    return Markup.keyboard([
      [Markup.button.locationRequest(TEXTS[lang].sendLocationBtn)],
    ])
      .resize()
      .oneTime();
  }

  private async getUserLang(chatId: string, userId: string): Promise<Language> {
    const profile = await this.customerService.getOrCreateProfile(
      chatId,
      userId,
    );
    return profile.language || 'en';
  }

  private registerHandlers() {
    this.bot.start(async (ctx) => {
      const { chatId, userId } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
      );
      const lang = profile.language || 'en';
      await ctx.reply(TEXTS[lang].welcome, this.getMainKeyboard(lang));
      await this.sendLanguageSelector(ctx, lang);

      if (!profile.full_name) {
        await this.customerService.setAwaitingField(
          chatId,
          userId,
          'full_name',
        );
        await ctx.reply(TEXTS[lang].askFullName, { parse_mode: 'Markdown' });
      } else if (!profile.phone_number) {
        await this.customerService.setAwaitingField(chatId, userId, 'phone');
        await this.askPhoneWithContactButton(ctx, lang);
      }
    });

    this.bot.command('lang', async (ctx) => {
      const { chatId, userId } = this.getIds(ctx);
      const lang = await this.getUserLang(chatId, userId);
      await this.sendLanguageSelector(ctx, lang);
    });

    this.bot.command('menu', async (ctx) => {
      const { chatId, userId } = this.getIds(ctx);
      const lang = await this.getUserLang(chatId, userId);
      await this.showMenu(ctx, lang, 'pizza');
    });

    this.bot.command('cart', async (ctx) => {
      const { chatId, userId } = this.getIds(ctx);
      const lang = await this.getUserLang(chatId, userId);
      await this.showCart(ctx, chatId, userId, lang);
    });

    this.bot.command(['order', 'orders'], async (ctx) => {
      const { chatId, userId } = this.getIds(ctx);
      const lang = await this.getUserLang(chatId, userId);
      await this.showOrders(ctx, chatId, userId, lang);
    });

    this.bot.command('help', async (ctx) => {
      const { chatId, userId } = this.getIds(ctx);
      const lang = await this.getUserLang(chatId, userId);
      await ctx.reply(TEXTS[lang].help, {
        parse_mode: 'Markdown',
        ...this.getMainKeyboard(lang),
      });
    });

    this.bot.command('admin', async (ctx) => {
      const { chatId, userId } = this.getIds(ctx);
      const lang = await this.getUserLang(chatId, userId);
      if (!this.isAdmin(userId)) {
        await ctx.reply(TEXTS[lang].adminDenied);
        return;
      }
      await this.showAdminHome(ctx);
    });

    this.bot.command('webapp', async (ctx) => {
      if (config.WEBAPP_URL.startsWith('https://')) {
        await ctx.reply(
          '🌐 Нажмите кнопку ниже, чтобы открыть сайт прямо в Telegram:',
          Markup.inlineKeyboard([
            [
              Markup.button.webApp(
                '🍕 Открыть Web App',
                `${config.WEBAPP_URL}/webapp/`,
              ),
            ],
          ]),
        );
      } else {
        await ctx.reply(
          '⚠️ WEBAPP_URL не настроен (нужен HTTPS-адрес, например через ngrok или хостинг). Укажите WEBAPP_URL=https://... в .env файле.',
        );
      }
    });

    // --- Callback Queries ---
    this.bot.on('callback_query', async (ctx) => {
      const data =
        'data' in ctx.callbackQuery ? ctx.callbackQuery.data : undefined;
      if (!data) return;

      const { chatId, userId, name } = this.getIds(ctx);
      const lang = await this.getUserLang(chatId, userId);

      try {
        // Language selection
        if (data.startsWith('lang:')) {
          const newLang = data.split(':')[1] as Language;
          const updatedProfile = await this.customerService.setLanguage(
            chatId,
            userId,
            newLang,
          );
          await ctx.answerCbQuery();
          if (!updatedProfile.full_name) {
            await ctx.reply(TEXTS[newLang].langUpdated);
            await this.customerService.setAwaitingField(
              chatId,
              userId,
              'full_name',
            );
            await ctx.reply(TEXTS[newLang].askFullName, {
              parse_mode: 'Markdown',
            });
          } else if (!updatedProfile.phone_number) {
            await ctx.reply(TEXTS[newLang].langUpdated);
            await this.customerService.setAwaitingField(
              chatId,
              userId,
              'phone',
            );
            await this.askPhoneWithContactButton(ctx, newLang);
          } else {
            await ctx.reply(
              TEXTS[newLang].langUpdated,
              this.getMainKeyboard(newLang),
            );
          }
          return;
        }

        // Menu category tabs
        if (data.startsWith('menu:cat:')) {
          const cat = data.split(':')[2] as ProductCategory;
          await ctx.answerCbQuery();
          await this.showMenu(ctx, lang, cat, true);
          return;
        }

        // Select pizza -> show details + sizes
        if (data.startsWith('pizza:select:')) {
          const productId = data.split(':')[2];
          await ctx.answerCbQuery();
          await this.showPizzaSizes(ctx, chatId, userId, productId, lang);
          return;
        }

        // Select size -> show crust
        if (data.startsWith('pizza:size:')) {
          const size = data.split(':')[2] as PizzaSize;
          await ctx.answerCbQuery();
          await this.handleSelectSize(ctx, chatId, userId, size, lang);
          return;
        }

        // Select crust -> show toppings
        if (data.startsWith('pizza:crust:')) {
          const crustId = data.split(':')[2];
          await ctx.answerCbQuery();
          await this.handleSelectCrust(ctx, chatId, userId, crustId, lang);
          return;
        }

        // Toggle extra cheese
        if (data === 'pizza:toggle_cheese') {
          await ctx.answerCbQuery();
          const session = await this.customerService.getOrCreateSession(
            chatId,
            userId,
          );
          const draft: DraftPizzaState = session.draft_item || {};
          draft.extraCheese = !draft.extraCheese;
          await this.customerService.saveDraft(chatId, userId, draft);
          await this.showToppingsSelector(ctx, draft, lang, true);
          return;
        }

        // Toggle topping
        if (data.startsWith('pizza:toggle_top:')) {
          const topId = data.split(':')[2];
          await ctx.answerCbQuery();
          const session = await this.customerService.getOrCreateSession(
            chatId,
            userId,
          );
          const draft: DraftPizzaState = session.draft_item || {};
          const list = new Set(draft.toppingIds || []);
          if (list.has(topId)) list.delete(topId);
          else list.add(topId);
          draft.toppingIds = Array.from(list);
          await this.customerService.saveDraft(chatId, userId, draft);
          await this.showToppingsSelector(ctx, draft, lang, true);
          return;
        }

        // Next from toppings -> quantity
        if (data === 'pizza:toppings_done') {
          await ctx.answerCbQuery();
          const session = await this.customerService.getOrCreateSession(
            chatId,
            userId,
          );
          const draft: DraftPizzaState = session.draft_item || {};
          if (!draft.quantity) draft.quantity = 1;
          await this.customerService.saveDraft(chatId, userId, draft);
          await this.showQuantitySelector(ctx, draft, lang, true);
          return;
        }

        // Adjust draft quantity
        if (data.startsWith('pizza:qty:')) {
          const qtyVal = Number(data.split(':')[2]);
          await ctx.answerCbQuery();
          const session = await this.customerService.getOrCreateSession(
            chatId,
            userId,
          );
          const draft: DraftPizzaState = session.draft_item || {};
          draft.quantity = Math.max(1, Math.min(20, qtyVal));
          await this.customerService.saveDraft(chatId, userId, draft);
          await this.showQuantitySelector(ctx, draft, lang, true);
          return;
        }

        // Confirm add pizza draft to cart
        if (data === 'pizza:add_cart') {
          await ctx.answerCbQuery();
          await this.commitDraftToCart(ctx, chatId, userId, lang);
          return;
        }

        // Add drink or side directly
        if (data.startsWith('item:add:')) {
          const productId = data.split(':')[2];
          await ctx.answerCbQuery();
          const product = await this.menuService.findById(productId);
          if (!product || !product.is_available) return;
          await this.cartService.addItem({
            chatId,
            userId,
            productId: product.id,
            productName: this.menuService.getLocalizedName(product, lang),
            size: null,
            quantity: 1,
            unitPrice: Number(product.base_price),
            customizations: {},
          });
          await ctx.reply(
            `${TEXTS[lang].addedToCart} (${this.menuService.getLocalizedName(product, lang)})`,
          );
          return;
        }

        // Cart operations
        if (data.startsWith('cart:inc:')) {
          const itemId = data.split(':')[2];
          await ctx.answerCbQuery();
          await this.cartService.updateQuantity(chatId, userId, itemId, 1);
          await this.showCart(ctx, chatId, userId, lang, true);
          return;
        }
        if (data.startsWith('cart:dec:')) {
          const itemId = data.split(':')[2];
          await ctx.answerCbQuery();
          await this.cartService.updateQuantity(chatId, userId, itemId, -1);
          await this.showCart(ctx, chatId, userId, lang, true);
          return;
        }
        if (data.startsWith('cart:del:')) {
          const itemId = data.split(':')[2];
          await ctx.answerCbQuery();
          await this.cartService.removeItem(chatId, userId, itemId);
          await this.showCart(ctx, chatId, userId, lang, true);
          return;
        }
        if (data === 'cart:clear') {
          await ctx.answerCbQuery();
          await this.cartService.clearCart(chatId, userId);
          await this.showCart(ctx, chatId, userId, lang, true);
          return;
        }
        if (data === 'cart:show') {
          await ctx.answerCbQuery();
          await this.showCart(ctx, chatId, userId, lang);
          return;
        }

        // Order Confirmation flow
        if (data === 'order:review') {
          await ctx.answerCbQuery();
          await this.showOrderConfirmation(ctx, chatId, userId, lang);
          return;
        }
        if (data === 'order:confirm') {
          await ctx.answerCbQuery();
          await this.confirmOrder(ctx, chatId, userId, name, lang);
          return;
        }
        if (data === 'order:edit') {
          await ctx.answerCbQuery();
          await this.showCart(ctx, chatId, userId, lang);
          return;
        }
        if (data === 'order:cancel_confirm') {
          await ctx.answerCbQuery();
          await ctx.reply(TEXTS[lang].orderCancelledAction);
          return;
        }
        if (data.startsWith('order:user_cancel:')) {
          const orderId = data.split(':')[2];
          await ctx.answerCbQuery();
          const res = await this.orderService.cancelUserOrder(
            chatId,
            userId,
            orderId,
          );
          if (res.ok && res.order) {
            await ctx.reply(
              TEXTS[lang].orderCancelledByUser(res.order.order_number),
            );
          } else {
            await ctx.reply(TEXTS[lang].cannotCancelOrder);
          }
          return;
        }

        // Delivery preferences
        if (data === 'delivery:type:delivery') {
          await ctx.answerCbQuery();
          await this.customerService.setDeliveryPreference(
            chatId,
            userId,
            'delivery',
          );
          await this.customerService.setAwaitingField(
            chatId,
            userId,
            'address',
          );
          await ctx.reply(
  TEXTS[lang].askAddress,
  this.getAddressRequestKeyboard(lang),
);
          return;
        }
        if (data === 'delivery:type:pickup') {
          await ctx.answerCbQuery();
          await this.customerService.setDeliveryPreference(
            chatId,
            userId,
            'pickup',
          );
          await ctx.reply(TEXTS[lang].pickupSaved);
          return;
        }
        if (data === 'delivery:set_address') {
          await ctx.answerCbQuery();
          await this.customerService.setAwaitingField(
            chatId,
            userId,
            'address',
          );
          await ctx.reply(
  TEXTS[lang].askAddress,
  this.getAddressRequestKeyboard(lang),
);
          return;
        }

        // Favorites & Delete Data
        if (data === 'fav:order_usual') {
          await ctx.answerCbQuery();
          await this.handleOrderUsual(ctx, chatId, userId, lang);
          return;
        }
        if (data === 'fav:delete_data') {
          await ctx.answerCbQuery();
          await this.customerService.deletePersonalData(chatId, userId);
          await ctx.reply(TEXTS[lang].dataDeleted);
          return;
        }

        // --- Admin Callbacks (strictly guarded) ---
        if (data.startsWith('admin:')) {
          if (!this.isAdmin(userId)) {
            await ctx.answerCbQuery(TEXTS[lang].adminDenied, {
              show_alert: true,
            });
            return;
          }
          await ctx.answerCbQuery();
          await this.handleAdminCallback(ctx, data);
          return;
        }
      } catch (err) {
        this.logger.error(`Callback error (${data}): ${(err as Error).message}`);
      }
    });

    // --- Contact Sharing (Telegram Phone Number) ---
    this.bot.on('contact', async (ctx) => {
      const { chatId, userId, name } = this.getIds(ctx);
      const contact = ctx.message.contact;
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
      );
      const lang = profile.language || 'en';

      let fullName = profile.full_name;
      if (!fullName) {
        const fromContact = [contact.first_name, contact.last_name]
          .filter(Boolean)
          .join(' ')
          .trim();
        fullName = fromContact || name;
        await this.customerService.setFullName(chatId, userId, fullName);
      }

      await this.customerService.setPhoneNumber(
        chatId,
        userId,
        contact.phone_number,
      );
      await this.customerService.setAwaitingField(chatId, userId, null);

      await ctx.reply(
        TEXTS[lang].profileSaved(fullName, contact.phone_number),
        {
          parse_mode: 'Markdown',
          ...this.getMainKeyboard(lang),
        },
      );
    });

    // --- Geolocation -> Delivery Address ---
    this.bot.on('location', async (ctx) => {
      const { chatId, userId } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
      );
      const lang = profile.language || 'en';
      const t = TEXTS[lang];
      const location = ctx.message.location;
      const session = await this.customerService.getOrCreateSession(
        chatId,
        userId,
      );

      await ctx.sendChatAction('typing');

      const address = await this.reverseGeocode(
        location.latitude,
        location.longitude,
        lang,
      );

      if (!address) {
        await ctx.reply(
          t.locationNotRecognized,
          this.getAddressRequestKeyboard(lang),
        );
        return;
      }

      await this.customerService.setDeliveryPreference(
        chatId,
        userId,
        'delivery',
        address,
      );
      if (session.awaiting_field === 'address') {
        await this.customerService.setAwaitingField(chatId, userId, null);
      }
      await ctx.reply(t.addressSaved(address), this.getMainKeyboard(lang));
    });

    // --- Text Messages (Reply Keyboard + Natural Language AI) ---
    this.bot.on('text', async (ctx) => {
      const text = ctx.message.text.trim();
      const { chatId, userId, name } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
      );
      const lang = profile.language || 'en';

      // Check reply keyboard action first
      const kbAction = matchKeyboardAction(text);
      if (kbAction) {
        await this.customerService.setAwaitingField(chatId, userId, null);
        if (kbAction === 'menu') return this.showMenu(ctx, lang, 'pizza');
        if (kbAction === 'cart')
          return this.showCart(ctx, chatId, userId, lang);
        if (kbAction === 'orders')
          return this.showOrders(ctx, chatId, userId, lang);
        if (kbAction === 'favorites')
          return this.showFavorites(ctx, chatId, userId, lang);
        if (kbAction === 'delivery')
          return this.showDelivery(ctx, chatId, userId, lang);
        if (kbAction === 'help') {
          await ctx.reply(TEXTS[lang].help, {
            parse_mode: 'Markdown',
            ...this.getMainKeyboard(lang),
          });
          return this.sendLanguageSelector(ctx, lang);
        }
      }

      const session = await this.customerService.getOrCreateSession(
        chatId,
        userId,
      );

      // Check if awaiting full name
      if (session.awaiting_field === 'full_name') {
        await this.customerService.setFullName(chatId, userId, text);
        await this.customerService.setAwaitingField(chatId, userId, 'phone');
        await this.askPhoneWithContactButton(ctx, lang);
        return;
      }

      // Check if awaiting phone number
      if (session.awaiting_field === 'phone') {
        const digits = text.replace(/\D/g, '');
        if (digits.length < 7) {
          await ctx.reply(TEXTS[lang].invalidPhone);
          return;
        }
        await this.customerService.setPhoneNumber(chatId, userId, text);
        await this.customerService.setAwaitingField(chatId, userId, null);
        await ctx.reply(
          TEXTS[lang].profileSaved(profile.full_name || name, text),
          {
            parse_mode: 'Markdown',
            ...this.getMainKeyboard(lang),
          },
        );
        return;
      }

      // Check if awaiting delivery address
      if (session.awaiting_field === 'address') {
        await this.customerService.setDeliveryPreference(
          chatId,
          userId,
          'delivery',
          text,
        );
        await this.customerService.setAwaitingField(chatId, userId, null);
        await ctx.reply(
          TEXTS[lang].addressSaved(text),
          this.getMainKeyboard(lang),
        );
        return;
      }

      // Natural language ordering via Gemini
      await ctx.sendChatAction('typing');
      const [products, cart] = await Promise.all([
        this.menuService.getAllProducts(),
        this.cartService.getCart(chatId, userId),
      ]);

      const aiResult = await this.aiService.processMessage({
        userMessage: text,
        language: lang,
        products,
        draft: session.draft_item,
        cart,
        profile,
        history: session.history || [],
      });

      await this.customerService.appendHistory(
        chatId,
        userId,
        text,
        aiResult.reply,
      );

      // Execute backend-validated actions based on AI intent
      await this.applyAiAction(ctx, chatId, userId, lang, aiResult);
    });
  }

  private async askPhoneWithContactButton(ctx: Context, lang: Language) {
    await ctx.reply(TEXTS[lang].askPhone, {
      parse_mode: 'Markdown',
      ...Markup.keyboard([
        [Markup.button.contactRequest(TEXTS[lang].shareContactBtn)],
      ])
        .resize()
        .oneTime(),
    });
  }

  private async sendLanguageSelector(ctx: Context, lang: Language) {
    await ctx.reply(
      TEXTS[lang].chooseLang,
      Markup.inlineKeyboard([
        [
          Markup.button.callback('🇬🇧 English', 'lang:en'),
          Markup.button.callback('🇷🇺 Русский', 'lang:ru'),
          Markup.button.callback('🇺🇿 O‘zbekcha', 'lang:uz'),
        ],
      ]),
    );
  }

  private async showMenu(
    ctx: Context,
    lang: Language,
    category: ProductCategory,
    edit = false,
  ) {
    const t = TEXTS[lang];
    const items = await this.menuService.getByCategory(category, true);

    const tabs = [
      Markup.button.callback(
        category === 'pizza' ? `[${t.tabPizzas}]` : t.tabPizzas,
        'menu:cat:pizza',
      ),
      Markup.button.callback(
        category === 'drink' ? `[${t.tabDrinks}]` : t.tabDrinks,
        'menu:cat:drink',
      ),
      Markup.button.callback(
        category === 'side' ? `[${t.tabSides}]` : t.tabSides,
        'menu:cat:side',
      ),
    ];

    const itemRows = items.map((item) => {
      const name = this.menuService.getLocalizedName(item, lang);
      const priceText =
        item.category === 'pizza'
          ? `$${Number(item.price_small).toFixed(0)}–$${Number(item.price_large).toFixed(0)}`
          : `$${Number(item.base_price).toFixed(2)}`;
      const cb =
        item.category === 'pizza'
          ? `pizza:select:${item.id}`
          : `item:add:${item.id}`;
      return [Markup.button.callback(`${name} — ${priceText}`, cb)];
    });

    const lines = items.map((item) => {
      const name = this.menuService.getLocalizedName(item, lang);
      const desc = this.menuService.getLocalizedDescription(item, lang);
      const ing = this.menuService.getLocalizedIngredients(item, lang);
      if (item.category === 'pizza') {
        return `🍕 *${name}* (S: $${item.price_small} | M: $${item.price_medium} | L: $${item.price_large})\n_${desc}_\n${t.ingredientsLabel}: ${ing}`;
      }
      return `• *${name}* — $${Number(item.base_price).toFixed(2)}\n_${desc}_`;
    });

    const body =
      items.length === 0
        ? t.noProducts
        : `${t.menuTitle}\n\n${lines.join('\n\n')}`;

    const keyboard = Markup.inlineKeyboard([
      tabs,
      ...itemRows,
      [Markup.button.callback(KEYBOARD_LABELS[lang].cart, 'cart:show')],
    ]);

    if (edit && ctx.callbackQuery?.message) {
      await ctx.editMessageText(body, { parse_mode: 'Markdown', ...keyboard });
    } else {
      await ctx.reply(body, { parse_mode: 'Markdown', ...keyboard });
    }
  }

  private async showPizzaSizes(
    ctx: Context,
    chatId: string,
    userId: string,
    productId: string,
    lang: Language,
  ) {
    const product = await this.menuService.findById(productId);
    if (!product || !product.is_available) return;

    await this.customerService.saveDraft(chatId, userId, {
      productId: product.id,
      quantity: 1,
      extraCheese: false,
      toppingIds: [],
    });

    const name = this.menuService.getLocalizedName(product, lang);
    const desc = this.menuService.getLocalizedDescription(product, lang);
    const ing = this.menuService.getLocalizedIngredients(product, lang);
    const t = TEXTS[lang];

    const text = `🍕 *${name}*\n_${desc}_\n${t.ingredientsLabel}: ${ing}\n\n${t.chooseSize}`;
    await ctx.reply(
      text,
      {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [
            Markup.button.callback(
              `${sizeLabel('small', lang)} — $${product.price_small}`,
              'pizza:size:small',
            ),
            Markup.button.callback(
              `${sizeLabel('medium', lang)} — $${product.price_medium}`,
              'pizza:size:medium',
            ),
            Markup.button.callback(
              `${sizeLabel('large', lang)} — $${product.price_large}`,
              'pizza:size:large',
            ),
          ],
        ]),
      },
    );
  }

  private async handleSelectSize(
    ctx: Context,
    chatId: string,
    userId: string,
    size: PizzaSize,
    lang: Language,
  ) {
    const session = await this.customerService.getOrCreateSession(
      chatId,
      userId,
    );
    const draft: DraftPizzaState = session.draft_item || {};
    draft.size = size;
    await this.customerService.saveDraft(chatId, userId, draft);

    const crusts = await this.menuService.getByCategory('crust', true);
    const buttons = crusts.map((c) => [
      Markup.button.callback(
        `${this.menuService.getLocalizedName(c, lang)}${Number(c.base_price) > 0 ? ` (+$${Number(c.base_price).toFixed(2)})` : ''}`,
        `pizza:crust:${c.id}`,
      ),
    ]);

    await ctx.editMessageText(TEXTS[lang].chooseCrust, Markup.inlineKeyboard(buttons));
  }

  private async handleSelectCrust(
    ctx: Context,
    chatId: string,
    userId: string,
    crustId: string,
    lang: Language,
  ) {
    const session = await this.customerService.getOrCreateSession(
      chatId,
      userId,
    );
    const draft: DraftPizzaState = session.draft_item || {};
    draft.crustId = crustId;
    await this.customerService.saveDraft(chatId, userId, draft);
    await this.showToppingsSelector(ctx, draft, lang, true);
  }

  private async showToppingsSelector(
    ctx: Context,
    draft: DraftPizzaState,
    lang: Language,
    edit = false,
  ) {
    const t = TEXTS[lang];
    const allToppings = await this.menuService.getByCategory('topping', true);
    const extraCheese = allToppings.find((x) => x.code === 'extra-cheese');
    const others = allToppings.filter((x) => x.code !== 'extra-cheese');
    const selected = new Set(draft.toppingIds || []);

    const rows: ReturnType<typeof Markup.button.callback>[][] = [];
    if (extraCheese) {
      rows.push([
        Markup.button.callback(
          t.extraCheeseBtn(
            Boolean(draft.extraCheese),
            Number(extraCheese.base_price),
          ),
          'pizza:toggle_cheese',
        ),
      ]);
    }
    for (const top of others) {
      const mark = selected.has(top.id) ? '✅' : '➕';
      rows.push([
        Markup.button.callback(
          `${mark} ${this.menuService.getLocalizedName(top, lang)} (+$${Number(top.base_price).toFixed(2)})`,
          `pizza:toggle_top:${top.id}`,
        ),
      ]);
    }
    rows.push([Markup.button.callback(t.nextBtn, 'pizza:toppings_done')]);

    const kb = Markup.inlineKeyboard(rows);
    if (edit && ctx.callbackQuery?.message) {
      await ctx.editMessageText(t.chooseToppings, kb);
    } else {
      await ctx.reply(t.chooseToppings, kb);
    }
  }

  private async showQuantitySelector(
    ctx: Context,
    draft: DraftPizzaState,
    lang: Language,
    edit = false,
  ) {
    const qty = draft.quantity || 1;
    const t = TEXTS[lang];
    const kb = Markup.inlineKeyboard([
      [
        Markup.button.callback('➖', `pizza:qty:${Math.max(1, qty - 1)}`),
        Markup.button.callback(`${qty}`, `pizza:qty:${qty}`),
        Markup.button.callback('➕', `pizza:qty:${Math.min(20, qty + 1)}`),
      ],
      [Markup.button.callback(t.addToCartBtn, 'pizza:add_cart')],
    ]);

    if (edit && ctx.callbackQuery?.message) {
      await ctx.editMessageText(`${t.chooseQty} *${qty}*`, {
        parse_mode: 'Markdown',
        ...kb,
      });
    } else {
      await ctx.reply(`${t.chooseQty} *${qty}*`, {
        parse_mode: 'Markdown',
        ...kb,
      });
    }
  }

  private async commitDraftToCart(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
  ) {
    const session = await this.customerService.getOrCreateSession(
      chatId,
      userId,
    );
    const draft = session.draft_item;
    if (!draft?.productId || !draft.size) return;

    const product = await this.menuService.findById(draft.productId);
    if (!product || !product.is_available) return;

    const { unitPrice, customizations } =
      await this.menuService.calculatePizzaUnitPrice(
        product,
        draft.size,
        draft.crustId,
        Boolean(draft.extraCheese),
        draft.toppingIds || [],
        lang,
      );

    await this.cartService.addItem({
      chatId,
      userId,
      productId: product.id,
      productName: this.menuService.getLocalizedName(product, lang),
      size: draft.size,
      quantity: draft.quantity || 1,
      unitPrice,
      customizations,
    });

    await this.customerService.saveDraft(chatId, userId, null);
    await ctx.reply(TEXTS[lang].addedToCart);
    await this.showCart(ctx, chatId, userId, lang);
  }

  private formatCartItemLine(item: CartItemEntity, lang: Language): string {
    const sizeTxt = item.size ? `${sizeLabel(item.size, lang)} ` : '';
    const lineTotal = (Number(item.unit_price) * item.quantity).toFixed(2);
    const extras: string[] = [];
    if (item.customizations?.crustName) {
      extras.push(item.customizations.crustName);
    }
    if (item.customizations?.extraCheese) {
      extras.push(TEXTS[lang].extraCheeseLabel);
    }
    if (item.customizations?.toppings?.length) {
      extras.push(item.customizations.toppings.map((t) => t.name).join(', '));
    }
    const extraStr = extras.length > 0 ? `\n   _${extras.join(' • ')}_` : '';
    return `• ${item.quantity}x ${sizeTxt}*${item.product_name}* — $${lineTotal}${extraStr}`;
  }

  private async showCart(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
    edit = false,
  ) {
    const t = TEXTS[lang];
    const items = await this.cartService.getCart(chatId, userId);

    if (items.length === 0) {
      if (edit && ctx.callbackQuery?.message) {
        await ctx.editMessageText(t.cartEmpty, { parse_mode: 'Markdown' });
      } else {
        await ctx.reply(t.cartEmpty, { parse_mode: 'Markdown' });
      }
      return;
    }

    const total = this.cartService.calculateTotal(items);
    const lines = items.map((i) => this.formatCartItemLine(i, lang));
    const text = `${t.cartTitle}\n\n${lines.join('\n')}\n\n*${t.total}: $${total.toFixed(2)}*`;

    const itemControls = items.map((i) => [
      Markup.button.callback(`➖ ${i.product_name}`, `cart:dec:${i.id}`),
      Markup.button.callback(`${i.quantity}`, `cart:inc:${i.id}`),
      Markup.button.callback('➕', `cart:inc:${i.id}`),
      Markup.button.callback('🗑', `cart:del:${i.id}`),
    ]);

    const kb = Markup.inlineKeyboard([
      ...itemControls,
      [Markup.button.callback(t.checkoutBtn, 'order:review')],
      [
        Markup.button.callback(t.addMoreBtn, 'menu:cat:pizza'),
        Markup.button.callback(t.clearCartBtn, 'cart:clear'),
      ],
    ]);

    if (edit && ctx.callbackQuery?.message) {
      await ctx.editMessageText(text, { parse_mode: 'Markdown', ...kb });
    } else {
      await ctx.reply(text, { parse_mode: 'Markdown', ...kb });
    }
  }

  private async showOrderConfirmation(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
  ) {
    const t = TEXTS[lang];
    const items = await this.cartService.getCart(chatId, userId);
    if (items.length === 0) {
      await ctx.reply(t.cartEmpty, { parse_mode: 'Markdown' });
      return;
    }

    const profile = await this.customerService.getOrCreateProfile(
      chatId,
      userId,
    );
    const deliveryType = profile.delivery_type || 'delivery';

    if (deliveryType === 'delivery' && !profile.delivery_address) {
      await this.customerService.setAwaitingField(chatId, userId, 'address');
      await ctx.reply(t.askAddress, this.getAddressRequestKeyboard(lang));
      return;
    }

    const total = this.cartService.calculateTotal(items);
    const lines = items.map((i) => this.formatCartItemLine(i, lang));
    const methodText =
      deliveryType === 'delivery' ? t.deliveryWord : t.pickupWord;
    const addrLine =
      deliveryType === 'delivery'
        ? `\n${t.deliveryAddressLabel}: ${escapeMarkdown(profile.delivery_address || '')}`
        : '';

    const summary =
      `${t.orderSummaryTitle}\n\n` +
      `${lines.join('\n')}\n\n` +
      `${t.deliveryTypeLabel}: *${methodText}*${addrLine}\n\n` +
      `*${t.total}: $${total.toFixed(2)}*`;

    await ctx.reply(summary, {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback(t.confirmOrderBtn, 'order:confirm')],
        [
          Markup.button.callback(t.editOrderBtn, 'order:edit'),
          Markup.button.callback(t.cancelBtn, 'order:cancel_confirm'),
        ],
      ]),
    });
  }

  private async confirmOrder(
    ctx: Context,
    chatId: string,
    userId: string,
    customerName: string,
    lang: Language,
  ) {
    const t = TEXTS[lang];
    const items = await this.cartService.getCart(chatId, userId);
    if (items.length === 0) {
      await ctx.reply(t.cartEmpty, { parse_mode: 'Markdown' });
      return;
    }

    const profile = await this.customerService.getOrCreateProfile(
      chatId,
      userId,
    );
    const deliveryType = profile.delivery_type || 'delivery';

    const order = await this.orderService.createOrderFromCart({
      chatId,
      userId,
      customerName: profile.full_name || customerName,
      customerPhone: profile.phone_number,
      cartItems: items,
      deliveryType,
      deliveryAddress: profile.delivery_address,
    });

    // Save preferences from order (Customer Memory)
    const allProducts = await this.menuService.getAllProducts();
    const drinkItem = items.find((i) => {
      const p = allProducts.find((prod) => prod.id === i.product_id);
      return p?.category === 'drink';
    });

    await this.customerService.learnPreferencesFromOrder(
      chatId,
      userId,
      order,
      drinkItem?.product_id,
      drinkItem?.product_name,
    );

    await this.cartService.clearCart(chatId, userId);
    await ctx.reply(t.orderConfirmed(order.order_number), {
      parse_mode: 'Markdown',
    });

    await this.notifyNewOrder(order);
  }

  private async showOrders(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
  ) {
    const t = TEXTS[lang];
    const orders = await this.orderService.getUserOrders(chatId, userId, 5);
    if (orders.length === 0) {
      await ctx.reply(t.noOrders);
      return;
    }

    for (const ord of orders) {
      const itemsText = ord.items
        .map(
          (i) =>
            `  • ${i.quantity}x ${i.size ? sizeLabel(i.size, lang) + ' ' : ''}${i.product_name} ($${(Number(i.unit_price) * i.quantity).toFixed(2)})`,
        )
        .join('\n');
      const msg =
        `*${ord.order_number}* — ${statusLabel(ord.status, lang)}\n` +
        `${itemsText}\n` +
        `*${t.total}: $${Number(ord.total_price).toFixed(2)}*`;

      if (ord.status === 'Pending') {
        await ctx.reply(msg, {
          parse_mode: 'Markdown',
          ...Markup.inlineKeyboard([
            [
              Markup.button.callback(
                t.cancelOrderBtn,
                `order:user_cancel:${ord.id}`,
              ),
            ],
          ]),
        });
      } else {
        await ctx.reply(msg, { parse_mode: 'Markdown' });
      }
    }
  }

  private async showDelivery(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
  ) {
    const t = TEXTS[lang];
    const profile = await this.customerService.getOrCreateProfile(
      chatId,
      userId,
    );
    const method =
      profile.delivery_type === 'pickup' ? t.pickupWord : t.deliveryWord;
    const addr = escapeMarkdown(profile.delivery_address || t.notSet);

    const msg =
      `${t.deliveryTitle}\n\n` +
      `${t.deliveryTypeLabel}: *${method}*\n` +
      `${t.deliveryAddressLabel}: ${addr}`;

    await ctx.reply(msg, {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [
          Markup.button.callback(t.deliveryDeliveryBtn, 'delivery:type:delivery'),
          Markup.button.callback(t.deliveryPickupBtn, 'delivery:type:pickup'),
        ],
        [Markup.button.callback(t.setAddressBtn, 'delivery:set_address')],
      ]),
    });
  }

  private async showFavorites(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
  ) {
    const t = TEXTS[lang];
    const profile = await this.customerService.getOrCreateProfile(
      chatId,
      userId,
    );

    if (!profile.favorite_pizza_id) {
      await ctx.reply(
        `${t.favoritesTitle}\n\n${t.noFavorites}`,
        {
          parse_mode: 'Markdown',
          ...Markup.inlineKeyboard([
            [Markup.button.callback(t.deleteMyDataBtn, 'fav:delete_data')],
          ]),
        },
      );
      return;
    }

    const sizeStr = profile.preferred_size
      ? sizeLabel(profile.preferred_size, lang)
      : t.notSet;
    const toppingsStr =
      profile.favorite_toppings?.length > 0
        ? profile.favorite_toppings.join(', ')
        : t.notSet;
    const drinkStr = profile.preferred_drink_name || t.notSet;

    const msg =
      `${t.favoritesTitle}\n\n` +
      `🍕 *${profile.favorite_pizza_name}* (${sizeStr})\n` +
      `🧀 ${t.toppingsLabel}: ${toppingsStr}\n` +
      `🥤 ${drinkStr}`;

    await ctx.reply(msg, {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback(t.orderUsualBtn, 'fav:order_usual')],
        [Markup.button.callback(t.deleteMyDataBtn, 'fav:delete_data')],
      ]),
    });
  }

  private async handleOrderUsual(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
  ) {
    const t = TEXTS[lang];
    const profile = await this.customerService.getOrCreateProfile(
      chatId,
      userId,
    );
    if (!profile.favorite_pizza_id) {
      await ctx.reply(t.noFavorites);
      return;
    }

    const pizza = await this.menuService.findById(profile.favorite_pizza_id);
    if (!pizza || !pizza.is_available) {
      await ctx.reply(t.noProducts);
      return;
    }

    const size: PizzaSize = profile.preferred_size || 'medium';
    const extraCheese = (profile.favorite_toppings || []).includes(
      'extra-cheese',
    );
    const toppingIds: string[] = [];
    for (const code of profile.favorite_toppings || []) {
      if (code === 'extra-cheese') continue;
      const top = await this.menuService.findByCode(code);
      if (top && top.is_available) toppingIds.push(top.id);
    }

    const { unitPrice, customizations } =
      await this.menuService.calculatePizzaUnitPrice(
        pizza,
        size,
        undefined,
        extraCheese,
        toppingIds,
        lang,
      );

    await this.cartService.addItem({
      chatId,
      userId,
      productId: pizza.id,
      productName: this.menuService.getLocalizedName(pizza, lang),
      size,
      quantity: 1,
      unitPrice,
      customizations,
    });

    if (profile.preferred_drink_id) {
      const drink = await this.menuService.findById(profile.preferred_drink_id);
      if (drink && drink.is_available) {
        await this.cartService.addItem({
          chatId,
          userId,
          productId: drink.id,
          productName: this.menuService.getLocalizedName(drink, lang),
          size: null,
          quantity: 1,
          unitPrice: Number(drink.base_price),
          customizations: {},
        });
      }
    }

    await this.showOrderConfirmation(ctx, chatId, userId, lang);
  }

  private async reverseGeocode(
    latitude: number,
    longitude: number,
    lang: Language,
  ): Promise<string | null> {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

    try {
      const query = new URLSearchParams({
        format: 'jsonv2',
        addressdetails: '1',
        lat: String(latitude),
        lon: String(longitude),
        accept_language: lang,
        zoom: '18',
      });

      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?${query.toString()}`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'TelegramBotNest/1.0 pizza-ordering-bot',
          },
          signal: AbortSignal.timeout(8000),
        },
      );

      if (!response.ok) return null;

      const data = (await response.json()) as {
        display_name?: string;
        address?: Record<string, string | undefined>;
      };
      const address = data.address ?? {};

      const road =
        address.road ||
        address.pedestrian ||
        address.footway ||
        address.residential ||
        address.street ||
        address.neighbourhood ||
        address.suburb ||
        '';
      const street = [address.house_number, road].filter(Boolean).join(' ');
      const locality =
        address.city ||
        address.town ||
        address.village ||
        address.municipality ||
        address.city_district ||
        address.county ||
        '';
      const region = address.state || address.region || '';

      const formatted = [
        street,
        locality,
        region,
        address.postcode,
        address.country,
      ]
        .map((part) => part?.trim())
        .filter(Boolean)
        .join(', ');

      return formatted || data.display_name?.trim() || null;
    } catch (err) {
      this.logger.warn(
        `Reverse geocoding failed: ${(err as Error).message}`,
      );
      return null;
    }
  }

  private async applyAiAction(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
    aiResult: Awaited<ReturnType<AiService['processMessage']>>,
  ) {
    const session = await this.customerService.getOrCreateSession(
      chatId,
      userId,
    );

    if (
      aiResult.intent === 'update_draft' ||
      aiResult.intent === 'add_pizza_to_cart'
    ) {
      const draft: DraftPizzaState = session.draft_item || {};

      if (aiResult.pizzaCode) {
        const pizza = await this.menuService.findByCode(aiResult.pizzaCode);
        if (pizza && pizza.category === 'pizza' && pizza.is_available) {
          draft.productId = pizza.id;
        }
      }
      if (aiResult.size) draft.size = aiResult.size;
      if (aiResult.crustCode) {
        const crust = await this.menuService.findByCode(aiResult.crustCode);
        if (crust && crust.category === 'crust' && crust.is_available) {
          draft.crustId = crust.id;
        }
      }
      if (aiResult.extraCheese !== undefined) {
        draft.extraCheese = aiResult.extraCheese;
      }
      if (aiResult.toppingCodes?.length) {
        const ids: string[] = [];
        for (const code of aiResult.toppingCodes) {
          if (code === 'extra-cheese') {
            draft.extraCheese = true;
            continue;
          }
          const top = await this.menuService.findByCode(code);
          if (top && top.category === 'topping' && top.is_available) {
            ids.push(top.id);
          }
        }
        draft.toppingIds = ids;
      }
      if (aiResult.quantity) {
        draft.quantity = Math.max(1, Math.min(20, aiResult.quantity));
      }

      if (
        aiResult.intent === 'add_pizza_to_cart' &&
        draft.productId &&
        draft.size
      ) {
        const pizza = await this.menuService.findById(draft.productId);
        if (pizza && pizza.is_available) {
          const { unitPrice, customizations } =
            await this.menuService.calculatePizzaUnitPrice(
              pizza,
              draft.size,
              draft.crustId,
              Boolean(draft.extraCheese),
              draft.toppingIds || [],
              lang,
            );
          await this.cartService.addItem({
            chatId,
            userId,
            productId: pizza.id,
            productName: this.menuService.getLocalizedName(pizza, lang),
            size: draft.size,
            quantity: draft.quantity || 1,
            unitPrice,
            customizations,
          });
          await this.customerService.saveDraft(chatId, userId, null);
        }
      } else {
        await this.customerService.saveDraft(chatId, userId, draft);
      }
    }

    if (aiResult.intent === 'add_product_to_cart' && aiResult.productCode) {
      const product = await this.menuService.findByCode(aiResult.productCode);
      if (product && product.is_available) {
        await this.cartService.addItem({
          chatId,
          userId,
          productId: product.id,
          productName: this.menuService.getLocalizedName(product, lang),
          size: null,
          quantity: Math.max(1, Math.min(20, aiResult.quantity || 1)),
          unitPrice: Number(product.base_price),
          customizations: {},
        });
      }
    }

    if (aiResult.intent === 'set_delivery' && aiResult.deliveryType) {
      await this.customerService.setDeliveryPreference(
        chatId,
        userId,
        aiResult.deliveryType,
        aiResult.deliveryAddress,
      );
    }

    await ctx.reply(aiResult.reply);

    if (aiResult.intent === 'show_menu') {
      await this.showMenu(ctx, lang, 'pizza');
    } else if (aiResult.intent === 'show_cart') {
      await this.showCart(ctx, chatId, userId, lang);
    } else if (aiResult.intent === 'review_order') {
      await this.showOrderConfirmation(ctx, chatId, userId, lang);
    } else if (aiResult.intent === 'show_orders') {
      await this.showOrders(ctx, chatId, userId, lang);
    } else if (aiResult.intent === 'order_usual') {
      await this.handleOrderUsual(ctx, chatId, userId, lang);
    }
  }

  // --- Admin Panel ---

  private async showAdminHome(ctx: Context, edit = false) {
    const text = '🛠 *Restaurant Admin Panel*\nSelect an action:';
    const buttons: any[][] = [
      [Markup.button.callback('📋 Incoming Orders', 'admin:orders')],
      [Markup.button.callback('📊 Daily Statistics', 'admin:stats')],
      [Markup.button.callback('🍕 Manage Menu Availability', 'admin:menu')],
    ];
    if (config.WEBAPP_URL.startsWith('https://')) {
      buttons.push([
        Markup.button.webApp(
          '🌐 Open Web Admin Panel',
          `${config.WEBAPP_URL}/admin/`,
        ),
      ]);
    }
    const kb = Markup.inlineKeyboard(buttons);

    if (edit && ctx.callbackQuery?.message) {
      await ctx.editMessageText(text, { parse_mode: 'Markdown', ...kb });
    } else {
      await ctx.reply(text, { parse_mode: 'Markdown', ...kb });
    }
  }

  private async handleAdminCallback(ctx: Context, data: string) {
    if (data === 'admin:home') {
      await this.showAdminHome(ctx, true);
      return;
    }

    if (data === 'admin:orders') {
      const orders = await this.orderService.getRecentOrders(12);
      if (orders.length === 0) {
        await ctx.editMessageText(
          '📋 No orders yet.',
          Markup.inlineKeyboard([
            [Markup.button.callback('⬅️ Back', 'admin:home')],
          ]),
        );
        return;
      }

      const buttons = orders.map((o) => [
        Markup.button.callback(
          `${o.order_number} | ${o.status} | $${Number(o.total_price).toFixed(2)}`,
          `admin:order:${o.id}`,
        ),
      ]);
      buttons.push([Markup.button.callback('⬅️ Back', 'admin:home')]);

      await ctx.editMessageText(
        '📋 *Recent Orders* (tap to view/update):',
        { parse_mode: 'Markdown', ...Markup.inlineKeyboard(buttons) },
      );
      return;
    }

    if (data.startsWith('admin:order:')) {
      const orderId = data.split(':')[2];
      const order = await this.orderService.getOrderByIdAdmin(orderId);
      if (!order) return;
      await this.showAdminOrderDetail(ctx, order);
      return;
    }

    if (data.startsWith('admin:status:')) {
      const [, , orderId, status] = data.split(':');
      const updated = await this.orderService.updateOrderStatusAdmin(
        orderId,
        status as OrderStatus,
      );
      if (!updated) return;

      // Notify customer in their preferred language
      await this.notifyCustomerStatusUpdated(updated);

      await this.showAdminOrderDetail(ctx, updated);
      return;
    }

    if (data === 'admin:stats') {
      const stats = await this.orderService.getDailyStats();
      const breakdown = Object.entries(stats.byStatus)
        .map(([st, count]) => `• ${st}: ${count}`)
        .join('\n');
      const msg =
        `📊 *Today's Statistics*\n\n` +
        `Total Orders: *${stats.totalOrders}*\n` +
        `Total Revenue (excl. cancelled): *$${stats.totalRevenue.toFixed(2)}*\n\n` +
        (breakdown || 'No orders today.');

      await ctx.editMessageText(msg, {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('⬅️ Back', 'admin:home')],
        ]),
      });
      return;
    }

    if (data === 'admin:menu') {
      const products = await this.menuService.getAllProducts();
      const buttons = products.map((p) => [
        Markup.button.callback(
          `${p.is_available ? '✅' : '❌'} [${p.category}] ${p.name_en}`,
          `admin:toggle_prod:${p.id}`,
        ),
      ]);
      buttons.push([Markup.button.callback('⬅️ Back', 'admin:home')]);
      await ctx.editMessageText(
        '🍕 *Menu Availability* (tap to toggle):',
        { parse_mode: 'Markdown', ...Markup.inlineKeyboard(buttons) },
      );
      return;
    }

    if (data.startsWith('admin:toggle_prod:')) {
      const prodId = data.split(':')[2];
      await this.menuService.toggleAvailability(prodId);
      const products = await this.menuService.getAllProducts();
      const buttons = products.map((p) => [
        Markup.button.callback(
          `${p.is_available ? '✅' : '❌'} [${p.category}] ${p.name_en}`,
          `admin:toggle_prod:${p.id}`,
        ),
      ]);
      buttons.push([Markup.button.callback('⬅️ Back', 'admin:home')]);
      await ctx.editMessageText(
        '🍕 *Menu Availability* (tap to toggle):',
        { parse_mode: 'Markdown', ...Markup.inlineKeyboard(buttons) },
      );
    }
  }

  private async showAdminOrderDetail(ctx: Context, order: OrderEntity) {
    const itemsList = order.items
      .map(
        (i) =>
          `• ${i.quantity}x ${i.size ? i.size + ' ' : ''}${i.product_name} ($${Number(i.unit_price).toFixed(2)})`,
      )
      .join('\n');

    const text =
      `📦 *Order ${order.order_number}*\n` +
      `Customer: ${order.customer_name || order.user_id}\n` +
      `Phone: ${order.customer_phone || 'N/A'}\n` +
      `Status: *${order.status}*\n` +
      `Method: ${order.delivery_type}${order.delivery_address ? ` (${order.delivery_address})` : ''}\n\n` +
      `${itemsList}\n\n` +
      `*Total: $${Number(order.total_price).toFixed(2)}*`;

    const statusRows = [
      ORDER_STATUSES.slice(0, 3).map((s) =>
        Markup.button.callback(s, `admin:status:${order.id}:${s}`),
      ),
      ORDER_STATUSES.slice(3, 6).map((s) =>
        Markup.button.callback(s, `admin:status:${order.id}:${s}`),
      ),
      [
        Markup.button.callback(
          'Cancelled',
          `admin:status:${order.id}:Cancelled`,
        ),
        Markup.button.callback('⬅️ Orders', 'admin:orders'),
      ],
    ];

    await ctx.editMessageText(text, {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard(statusRows),
    });
  }

  // --- Channel & Admin Notifications ---

  private buildOrderNotificationHtml(order: OrderEntity): string {
    const itemsList = (order.items || [])
      .map((i) => {
        const sizeStr = i.size ? ` (${escapeHtml(i.size)})` : '';
        const customParts: string[] = [];
        if (i.customizations?.crustName) {
          customParts.push(escapeHtml(i.customizations.crustName));
        }
        if (i.customizations?.extraCheese) {
          customParts.push('Extra Cheese');
        }
        if (i.customizations?.toppings?.length) {
          customParts.push(
            i.customizations.toppings
              .map((tp) => `+${escapeHtml(tp.name)}`)
              .join(', '),
          );
        }
        const customStr = customParts.length
          ? ` <i>[${customParts.join(', ')}]</i>`
          : '';
        return `• <b>${i.quantity}x</b> ${escapeHtml(i.product_name)}${sizeStr}${customStr} — $${(Number(i.unit_price) * i.quantity).toFixed(2)}`;
      })
      .join('\n');

    const method =
      order.delivery_type === 'delivery'
        ? `🚚 Delivery${order.delivery_address ? `: ${escapeHtml(order.delivery_address)}` : ''}`
        : '🏪 Pickup';

    return (
      `🆕 <b>New Order #${escapeHtml(order.order_number)}</b>\n` +
      `📊 Status: <b>${escapeHtml(order.status)}</b>\n\n` +
      `👤 Customer: ${escapeHtml(order.customer_name || order.user_id)}\n` +
      `📞 Phone: <code>${escapeHtml(order.customer_phone || 'N/A')}</code>\n` +
      `${method}\n\n` +
      `<b>Items:</b>\n${itemsList}\n\n` +
      `💰 <b>Total: $${Number(order.total_price).toFixed(2)}</b>`
    );
  }

  private buildOrderActionKeyboard(orderId: string) {
    return Markup.inlineKeyboard([
      [
        Markup.button.callback('✅ Confirmed', `admin:status:${orderId}:Confirmed`),
        Markup.button.callback('👨‍🍳 Preparing', `admin:status:${orderId}:Preparing`),
        Markup.button.callback('🍕 Ready', `admin:status:${orderId}:Ready`),
      ],
      [
        Markup.button.callback(
          '🚗 Out for Delivery',
          `admin:status:${orderId}:Out for Delivery`,
        ),
        Markup.button.callback('📦 Delivered', `admin:status:${orderId}:Delivered`),
        Markup.button.callback('❌ Cancel', `admin:status:${orderId}:Cancelled`),
      ],
    ]);
  }

  async notifyNewOrder(order: OrderEntity): Promise<void> {
    if (!this.bot) return;
    const html = this.buildOrderNotificationHtml(order);
    const kb = this.buildOrderActionKeyboard(order.id);

    if (config.ORDERS_CHANNEL_ID) {
      try {
        await this.bot.telegram.sendMessage(config.ORDERS_CHANNEL_ID, html, {
          parse_mode: 'HTML',
          ...kb,
        });
      } catch (e) {
        this.logger.warn(
          `Failed to send order ${order.order_number} to channel ${config.ORDERS_CHANNEL_ID}: ${(e as Error).message}`,
        );
      }
    }

    for (const adminId of config.ADMIN_IDS) {
      try {
        await this.bot.telegram.sendMessage(adminId, html, {
          parse_mode: 'HTML',
          ...kb,
        });
      } catch (e) {
        this.logger.warn(
          `Failed to notify admin ${adminId}: ${(e as Error).message}`,
        );
      }
    }
  }

  async notifyCustomerOrderCreated(
    order: OrderEntity,
    lang: Language,
  ): Promise<void> {
    if (!this.bot) return;
    try {
      await this.bot.telegram.sendMessage(
        order.chat_id,
        TEXTS[lang].orderConfirmed(order.order_number),
        { parse_mode: 'Markdown' },
      );
    } catch (e) {
      this.logger.warn(
        `Failed to notify customer ${order.chat_id} of new order: ${(e as Error).message}`,
      );
    }
  }

  async notifyCustomerStatusUpdated(order: OrderEntity): Promise<void> {
    if (!this.bot) return;
    try {
      const custLang = await this.getUserLang(order.chat_id, order.user_id);
      await this.bot.telegram.sendMessage(
        order.chat_id,
        TEXTS[custLang].statusUpdatedNotify(
          order.order_number,
          statusLabel(order.status, custLang),
        ),
        { parse_mode: 'Markdown' },
      );
    } catch (e) {
      this.logger.warn(`Failed to notify customer: ${(e as Error).message}`);
    }
  }
}
