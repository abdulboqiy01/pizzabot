import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { Context, Input, Markup, Telegraf } from 'telegraf';
import { config } from '../../config';
import {
  BELLISSIMO_KB,
  formatPrice,
  matchBellissimoAction,
  MULTI_LANG_PROMPT,
  sizeLabel,
  statusLabel,
  TEXTS,
} from '../../common/i18n';
import {
  DraftPizzaState,
  Language,
  OrderStatus,
  PizzaSize,
  ProductCategory,
} from '../../common/types';
import { MenuService } from '../../modules/menu/menu.service';
import { CartService } from '../../modules/cart/cart.service';
import { OrderService } from '../../modules/order/order.service';
import { CustomerService } from '../../modules/customer/customer.service';
import { AiService } from '../../modules/ai/ai.service';
import { BranchService } from '../../modules/branch/branch.service';
import { CartItemEntity } from '../../core/entity/cart-item.entity';
import { OrderEntity } from '../../core/entity/order.entity';
import { ProductEntity } from '../../core/entity/product.entity';
import { CustomerProfileEntity } from '../../core/entity/customer-profile.entity';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeMarkdown(text: string): string {
  return text.replace(/([\\_*\[\]`])/g, '\\$1');
}

const PAGE_SIZE = 8;

@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramService.name);
  private bot: Telegraf;
  private readonly confirmingOrders = new Set<string>();

  constructor(
    private readonly menuService: MenuService,
    private readonly cartService: CartService,
    private readonly orderService: OrderService,
    private readonly customerService: CustomerService,
    private readonly aiService: AiService,
    private readonly branchService: BranchService,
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
  }

  onModuleDestroy() {
    this.bot?.stop('server stopped');
  }

  private getIds(ctx: Context): {
    chatId: string;
    userId: string;
    username: string;
    name: string;
  } {
    const chatId = String(ctx.chat?.id ?? ctx.from?.id ?? '');
    const userId = String(ctx.from?.id ?? '');
    const username = ctx.from?.username ? `@${ctx.from.username}` : '';
    const name =
      [ctx.from?.first_name, ctx.from?.last_name].filter(Boolean).join(' ') ||
      ctx.from?.username ||
      'Customer';
    return { chatId, userId, username, name };
  }

  private isAdmin(userId: string): boolean {
    return config.ADMIN_IDS.includes(userId);
  }

  private async safeAnswerCb(ctx: Context, text?: string, alert = false) {
    try {
      await ctx.answerCbQuery(text, { show_alert: alert });
    } catch {
      // Ignore expired callback query errors
    }
  }

  private async safeEditOrReply(ctx: Context, text: string, extra: object = {}) {
    const msg = ctx.callbackQuery?.message;
    if (msg && 'text' in msg) {
      try {
        await ctx.editMessageText(text, extra);
        return;
      } catch (e) {
        const m = (e as Error).message || '';
        if (m.includes('message is not modified')) return;
      }
    } else if (msg && 'photo' in msg) {
      try {
        await ctx.deleteMessage();
      } catch {
        // Ignore
      }
    }
    await ctx.reply(text, extra);
  }

  private async safeEditCaption(
    ctx: Context,
    caption: string,
    extra: object = {},
  ) {
    const msg = ctx.callbackQuery?.message;
    if (msg && 'photo' in msg) {
      try {
        await ctx.editMessageCaption(caption, extra);
        return;
      } catch (e) {
        const m = (e as Error).message || '';
        if (m.includes('message is not modified')) return;
      }
    } else if (msg && 'text' in msg) {
      try {
        await ctx.editMessageText(caption, extra);
        return;
      } catch (e) {
        const m = (e as Error).message || '';
        if (m.includes('message is not modified')) return;
      }
    }
    await ctx.reply(caption, extra);
  }

  // --- Bellissimo Reply Keyboards ---

  private getMainReplyKeyboard(lang: Language) {
    const k = BELLISSIMO_KB[lang];
    return Markup.keyboard([
      [k.menu],
      [k.orders, k.branches],
      [k.feedback, k.settings],
    ])
      .resize()
      .persistent();
  }

  private getCategoriesReplyKeyboard(lang: Language) {
    const k = BELLISSIMO_KB[lang];
    return Markup.keyboard([
      [k.back, k.cart],
      [k.catPizza, k.catDrink],
      [k.catSnack, k.catDessert],
      [k.catPromo],
    ])
      .resize()
      .persistent();
  }

  private async buildCategoryItemsReplyKeyboard(
    category: ProductCategory,
    page: number,
    lang: Language,
  ) {
    const k = BELLISSIMO_KB[lang];
    const items = await this.menuService.getByCategory(category, true);
    const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = items.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

    const rows: string[][] = [[k.back, k.cart]];
    for (let i = 0; i < slice.length; i += 2) {
      const row = [this.menuService.getLocalizedName(slice[i], lang)];
      if (slice[i + 1]) {
        row.push(this.menuService.getLocalizedName(slice[i + 1], lang));
      }
      rows.push(row);
    }

    if (totalPages > 1) {
      const nav: string[] = [];
      if (safePage > 0) nav.push(k.prevPage);
      if (safePage < totalPages - 1) nav.push(k.nextPage);
      if (nav.length > 0) rows.push(nav);
    }

    return {
      items,
      keyboard: Markup.keyboard(rows).resize().persistent(),
      safePage,
    };
  }

  private registerHandlers() {
    // --- Commands ---
    this.bot.start(async (ctx) => {
      const { chatId, userId, username } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
        'ru',
        username,
      );
      await this.continueRegistrationOrShowMain(ctx, profile);
    });

    this.bot.command('menu', async (ctx) => {
      const { chatId, userId, username } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
        'ru',
        username,
      );
      if (!profile.registration_completed) {
        return this.continueRegistrationOrShowMain(ctx, profile);
      }
      await this.openCategoriesMenu(ctx, chatId, userId, profile.language);
    });

    this.bot.command('cart', async (ctx) => {
      const { chatId, userId, username } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
        'ru',
        username,
      );
      if (!profile.registration_completed) {
        return this.continueRegistrationOrShowMain(ctx, profile);
      }
      await this.showCart(ctx, chatId, userId, profile.language, false);
    });

    this.bot.command(['order', 'orders'], async (ctx) => {
      const { chatId, userId, username } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
        'ru',
        username,
      );
      if (!profile.registration_completed) {
        return this.continueRegistrationOrShowMain(ctx, profile);
      }
      await this.showOrders(ctx, chatId, userId, profile.language, false);
    });

    this.bot.command('profile', async (ctx) => {
      const { chatId, userId, username } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
        'ru',
        username,
      );
      if (!profile.registration_completed) {
        return this.continueRegistrationOrShowMain(ctx, profile);
      }
      await this.showProfile(ctx, profile, false);
    });

    this.bot.command('lang', async (ctx) => {
      await this.sendLanguageSelector(ctx);
    });

    this.bot.command('stats', async (ctx) => {
      const { chatId, userId } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
      );
      if (!this.isAdmin(userId)) {
        await ctx.reply(TEXTS[profile.language].adminDenied);
        return;
      }
      await this.showStatsMessage(ctx);
    });

    this.bot.command('admin', async (ctx) => {
      const { chatId, userId } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
      );
      if (!this.isAdmin(userId)) {
        await ctx.reply(TEXTS[profile.language].adminDenied);
        return;
      }
      await this.showAdminHome(ctx, false);
    });

    // --- Contact Handler ---
    this.bot.on('contact', async (ctx) => {
      const { chatId, userId, username } = this.getIds(ctx);
      const contact = ctx.message.contact;
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
        'ru',
        username,
      );
      const lang = profile.language || 'ru';

      if (contact.user_id && String(contact.user_id) !== userId) {
        await ctx.reply(TEXTS[lang].wrongContactOwner);
        return;
      }

      await this.customerService.setPhoneNumber(
        chatId,
        userId,
        contact.phone_number,
      );
      await this.customerService.setAwaitingField(chatId, userId, null);
      await ctx.reply(TEXTS[lang].phoneUpdated, Markup.removeKeyboard());

      const updated = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
      );
      if (!updated.registration_completed) {
        await this.askDeliveryMethodReply(ctx, chatId, userId, lang, false);
      } else {
        await this.showMainMenu(ctx, chatId, userId, lang);
      }
    });

    // --- Location Handler ---
    this.bot.on('location', async (ctx) => {
      const { chatId, userId, username } = this.getIds(ctx);
      const loc = ctx.message.location;
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
        'ru',
        username,
      );
      const lang = profile.language || 'ru';
      const t = TEXTS[lang];
      const k = BELLISSIMO_KB[lang];

      await this.customerService.setLocation(
        chatId,
        userId,
        loc.latitude,
        loc.longitude,
      );
      await this.customerService.setRegistrationCompleted(chatId, userId, true);
      await this.customerService.setAwaitingField(chatId, userId, null);

      await ctx.reply(
        `${t.locationSaved}\n📍 ${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`,
        Markup.keyboard([[k.changeLocation], [k.menu]]).resize().oneTime(),
      );
      await this.showMainMenu(ctx, chatId, userId, lang);
    });

    // --- Photo Handler (Admin product photo upload) ---
    this.bot.on('photo', async (ctx) => {
      const { chatId, userId } = this.getIds(ctx);
      if (!this.isAdmin(userId)) return;

      const session = await this.customerService.getOrCreateSession(
        chatId,
        userId,
      );
      if (!session.awaiting_field?.startsWith('admin_photo:')) return;

      const productId = session.awaiting_field.split(':')[1];
      const photos = ctx.message.photo;
      const best = photos[photos.length - 1];
      if (!best) return;

      const updated = await this.menuService.updateImageFileId(
        productId,
        best.file_id,
      );
      await this.customerService.setAwaitingField(chatId, userId, null);
      if (updated) {
        await ctx.reply(`✅ Фото для "${updated.name_ru}" сохранено!`);
      }
      await this.showAdminHome(ctx, false);
    });

    // --- Callback Queries (Inline actions for language, product cards, cart, orders, profile, admin) ---
    this.bot.on('callback_query', async (ctx) => {
      const data =
        'data' in ctx.callbackQuery ? ctx.callbackQuery.data : undefined;
      if (!data) return;

      const { chatId, userId, username, name } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
        'ru',
        username,
      );
      const lang = profile.language || 'ru';
      const t = TEXTS[lang];

      try {
        if (data === 'noop') {
          await this.safeAnswerCb(ctx);
          return;
        }

        // Language selection
        if (data.startsWith('l:')) {
          const newLang = data.split(':')[1] as Language;
          const updated = await this.customerService.setLanguage(
            chatId,
            userId,
            newLang,
          );
          await this.safeAnswerCb(ctx);
          await this.safeEditOrReply(ctx, TEXTS[newLang].langUpdated);
          await this.continueRegistrationOrShowMain(ctx, updated);
          return;
        }

        // Draft Pizza / Item card controls
        if (data.startsWith('d:sz:')) {
          await this.safeAnswerCb(ctx);
          await this.updateDraftAndRefreshCard(ctx, chatId, userId, lang, {
            size: data.split(':')[2] as PizzaSize,
          });
          return;
        }
        if (data.startsWith('d:cr:')) {
          await this.safeAnswerCb(ctx);
          await this.updateDraftAndRefreshCard(ctx, chatId, userId, lang, {
            crustId: data.split(':')[2],
          });
          return;
        }
        if (data === 'd:ec') {
          await this.safeAnswerCb(ctx);
          const session = await this.customerService.getOrCreateSession(
            chatId,
            userId,
          );
          const draft = session.draft_item || {};
          await this.updateDraftAndRefreshCard(ctx, chatId, userId, lang, {
            extraCheese: !draft.extraCheese,
          });
          return;
        }
        if (data.startsWith('d:tp:')) {
          await this.safeAnswerCb(ctx);
          const topId = data.split(':')[2];
          const session = await this.customerService.getOrCreateSession(
            chatId,
            userId,
          );
          const draft = session.draft_item || {};
          const set = new Set(draft.toppingIds || []);
          if (set.has(topId)) set.delete(topId);
          else set.add(topId);
          await this.updateDraftAndRefreshCard(ctx, chatId, userId, lang, {
            toppingIds: Array.from(set),
          });
          return;
        }
        if (data === 'd:q:+') {
          await this.safeAnswerCb(ctx);
          const session = await this.customerService.getOrCreateSession(
            chatId,
            userId,
          );
          const qty = Math.min(20, (session.draft_item?.quantity || 1) + 1);
          await this.updateDraftAndRefreshCard(ctx, chatId, userId, lang, {
            quantity: qty,
          });
          return;
        }
        if (data === 'd:q:-') {
          await this.safeAnswerCb(ctx);
          const session = await this.customerService.getOrCreateSession(
            chatId,
            userId,
          );
          const qty = Math.max(1, (session.draft_item?.quantity || 1) - 1);
          await this.updateDraftAndRefreshCard(ctx, chatId, userId, lang, {
            quantity: qty,
          });
          return;
        }
        if (data === 'd:add') {
          await this.commitDraftToCart(ctx, chatId, userId, lang);
          return;
        }

        // Cart controls
        if (data.startsWith('k:+:')) {
          await this.cartService.updateQuantity(
            chatId,
            userId,
            data.split(':')[2],
            1,
          );
          await this.safeAnswerCb(ctx);
          await this.showCart(ctx, chatId, userId, lang, true);
          return;
        }
        if (data.startsWith('k:-:')) {
          await this.cartService.updateQuantity(
            chatId,
            userId,
            data.split(':')[2],
            -1,
          );
          await this.safeAnswerCb(ctx);
          await this.showCart(ctx, chatId, userId, lang, true);
          return;
        }
        if (data.startsWith('k:x:')) {
          await this.cartService.removeItem(chatId, userId, data.split(':')[2]);
          await this.safeAnswerCb(ctx);
          await this.showCart(ctx, chatId, userId, lang, true);
          return;
        }
        if (data === 'k:clr') {
          await this.cartService.clearCart(chatId, userId);
          await this.safeAnswerCb(ctx);
          await this.showCart(ctx, chatId, userId, lang, true);
          return;
        }
        if (data === 'm:cats') {
          await this.safeAnswerCb(ctx);
          await this.openCategoriesMenu(ctx, chatId, userId, lang);
          return;
        }

        // Checkout & Orders
        if (data === 'o:rev') {
          await this.safeAnswerCb(ctx);
          await this.showOrderConfirmation(ctx, chatId, userId, lang);
          return;
        }
        if (data === 'o:cfm') {
          await this.safeAnswerCb(ctx);
          await this.confirmOrder(ctx, chatId, userId, name, lang);
          return;
        }
        if (data === 'o:edt') {
          await this.safeAnswerCb(ctx);
          await this.showCart(ctx, chatId, userId, lang, true);
          return;
        }
        if (data === 'o:cnc') {
          await this.safeAnswerCb(ctx);
          await this.safeEditOrReply(ctx, t.orderCancelledAction);
          return;
        }
        if (data.startsWith('o:uc:')) {
          const orderId = data.split(':')[2];
          const res = await this.orderService.cancelUserOrder(
            chatId,
            userId,
            orderId,
          );
          await this.safeAnswerCb(ctx);
          if (res.ok && res.order) {
            await ctx.reply(t.orderCancelledByUser(res.order.order_number));
          } else {
            await ctx.reply(t.cannotCancelOrder);
          }
          return;
        }

        // Profile / Settings actions
        if (data === 'pr:name') {
          await this.safeAnswerCb(ctx);
          await this.customerService.setAwaitingField(
            chatId,
            userId,
            'edit_name',
          );
          await ctx.reply(t.askName);
          return;
        }
        if (data === 'pr:phone') {
          await this.safeAnswerCb(ctx);
          await this.customerService.setAwaitingField(chatId, userId, 'phone');
          await ctx.reply(
            t.askPhone,
            Markup.keyboard([
              [Markup.button.contactRequest(t.shareContactBtn)],
            ])
              .resize()
              .oneTime(),
          );
          return;
        }
        if (data === 'pr:del') {
          await this.safeAnswerCb(ctx);
          await this.askDeliveryMethodReply(ctx, chatId, userId, lang, true);
          return;
        }
        if (data === 'pr:lang') {
          await this.safeAnswerCb(ctx);
          await this.sendLanguageSelector(ctx);
          return;
        }
        if (data === 'pr:clr') {
          await this.safeAnswerCb(ctx);
          await this.customerService.deletePersonalData(chatId, userId);
          await ctx.reply(t.dataDeleted, Markup.removeKeyboard());
          return;
        }

        // Admin callbacks
        if (data.startsWith('a:')) {
          if (!this.isAdmin(userId)) {
            await this.safeAnswerCb(ctx, t.adminDenied, true);
            return;
          }
          await this.safeAnswerCb(ctx);
          await this.handleAdminCallback(ctx, chatId, userId, data);
          return;
        }
      } catch (err) {
        this.logger.error(`Callback error (${data}): ${(err as Error).message}`);
        await this.safeAnswerCb(ctx);
      }
    });

    // --- Text Messages (Bellissimo Reply Keyboard Navigation + Forms + AI) ---
    this.bot.on('text', async (ctx) => {
      const text = ctx.message.text.trim();
      const { chatId, userId, username } = this.getIds(ctx);
      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
        'ru',
        username,
      );
      const lang = profile.language || 'ru';
      const t = TEXTS[lang];

      const session = await this.customerService.getOrCreateSession(
        chatId,
        userId,
      );
      const state = session.awaiting_field || 'main';

      // 1. Admin inputs
      if (this.isAdmin(userId)) {
        if (state.startsWith('admin_price:')) {
          const prodId = state.split(':')[1];
          const num = Number(text.replace(/[^\d.]/g, ''));
          if (!Number.isFinite(num) || num <= 0) {
            await ctx.reply('⚠️ Введите корректную цену в сумах (например: 85000)');
            return;
          }
          const updated = await this.menuService.updateProductPrice(prodId, num);
          await this.customerService.setAwaitingField(chatId, userId, 'main');
          if (updated) {
            await ctx.reply(
              `✅ Цена для "${updated.name_ru}" обновлена: ${formatPrice(num, 'ru')}`,
            );
          }
          await this.showAdminHome(ctx, false);
          return;
        }
        if (state === 'admin_add_branch') {
          await this.branchService.createBranch({
            name_ru: text,
            name_uz: text,
            name_en: text,
          });
          await this.customerService.setAwaitingField(chatId, userId, 'main');
          await ctx.reply(`✅ Филиал "${text}" добавлен!`);
          await this.showAdminHome(ctx, false);
          return;
        }
      }

      // 2. Mandatory Registration Steps
      if (state === 'full_name' || state === 'edit_name') {
        if (text.length < 2 || text.startsWith('/')) {
          await ctx.reply(t.invalidName);
          return;
        }
        const isEdit = state === 'edit_name';
        await this.customerService.setFullName(chatId, userId, text);
        await this.customerService.setAwaitingField(chatId, userId, null);
        if (isEdit) {
          await ctx.reply(t.nameUpdated, this.getMainReplyKeyboard(lang));
          const refreshed = await this.customerService.getOrCreateProfile(
            chatId,
            userId,
          );
          await this.showProfile(ctx, refreshed, false);
          return;
        }
        const refreshed = await this.customerService.getOrCreateProfile(
          chatId,
          userId,
        );
        await this.continueRegistrationOrShowMain(ctx, refreshed);
        return;
      }

      if (state === 'phone') {
        await ctx.reply(
          t.invalidPhone,
          Markup.keyboard([[Markup.button.contactRequest(t.shareContactBtn)]])
            .resize()
            .oneTime(),
        );
        return;
      }

      if (state === 'location') {
        if (matchBellissimoAction(text) === 'back') {
          await this.askDeliveryMethodReply(
            ctx,
            chatId,
            userId,
            lang,
            profile.registration_completed,
          );
          return;
        }
        await ctx.reply(
          t.needLocationMsg,
          Markup.keyboard([[Markup.button.locationRequest(t.sendLocationBtn)]])
            .resize()
            .oneTime(),
        );
        return;
      }

      // 3. Delivery vs Pickup Reply Keyboard flow
      const action = matchBellissimoAction(text);
      if (action === 'delivery') {
        await this.customerService.setAwaitingField(chatId, userId, 'location');
        await ctx.reply(
          t.askLocation,
          Markup.keyboard([[Markup.button.locationRequest(t.sendLocationBtn)]])
            .resize()
            .oneTime(),
        );
        return;
      }

      if (action === 'pickup') {
        await this.customerService.setAwaitingField(
          chatId,
          userId,
          'pickup_choose',
        );
        const k = BELLISSIMO_KB[lang];
        await ctx.reply(
          t.chooseBranch,
          Markup.keyboard([[k.chooseBranch], [k.back]]).resize().persistent(),
        );
        return;
      }

      if (action === 'chooseBranch' || state === 'pickup_branch_list') {
        if (action === 'chooseBranch') {
          const branches = await this.branchService.getActiveBranches();
          const k = BELLISSIMO_KB[lang];
          const rows = branches.map((b) => [
            this.branchService.getLocalizedName(b, lang),
          ]);
          rows.push([k.back]);
          await this.customerService.setAwaitingField(
            chatId,
            userId,
            'pickup_branch_list',
          );
          await ctx.reply(
            t.chooseBranch,
            Markup.keyboard(rows).resize().persistent(),
          );
          return;
        }

        if (action !== 'back') {
          const branches = await this.branchService.getActiveBranches();
          const matched = branches.find(
            (b) =>
              b.name_ru === text || b.name_uz === text || b.name_en === text,
          );
          if (matched) {
            await this.customerService.setBranch(chatId, userId, matched.id);
            await this.customerService.setRegistrationCompleted(
              chatId,
              userId,
              true,
            );
            await this.customerService.setAwaitingField(chatId, userId, 'main');
            await ctx.reply(
              t.branchSelected(this.branchService.getLocalizedName(matched, lang)),
            );
            await this.showMainMenu(ctx, chatId, userId, lang);
            return;
          }
        }
      }

      // Guard: incomplete registration cannot skip
      if (!profile.registration_completed) {
        await this.continueRegistrationOrShowMain(ctx, profile);
        return;
      }

      // 4. Feedback input
      if (state === 'feedback') {
        if (action === 'back') {
          await this.showMainMenu(ctx, chatId, userId, lang);
          return;
        }
        for (const adminId of config.ADMIN_IDS) {
          try {
            await this.bot.telegram.sendMessage(
              adminId,
              `☎️ Отзыв от ${profile.full_name || userId} (${profile.phone_number || '-'}):\n\n${text}`,
            );
          } catch {
            // Ignore
          }
        }
        await ctx.reply('✅ Спасибо за ваш отзыв!');
        await this.showMainMenu(ctx, chatId, userId, lang);
        return;
      }

      // 5. Bellissimo Reply Keyboard Navigation
      if (action === 'changeLocation') {
        await this.customerService.setAwaitingField(chatId, userId, 'location');
        await ctx.reply(
          t.askLocation,
          Markup.keyboard([[Markup.button.locationRequest(t.sendLocationBtn)]])
            .resize()
            .oneTime(),
        );
        return;
      }

      if (action === 'menu') {
        await this.openCategoriesMenu(ctx, chatId, userId, lang);
        return;
      }
      if (action === 'cart') {
        await this.showCart(ctx, chatId, userId, lang, false);
        return;
      }
      if (action === 'orders') {
        await this.showOrders(ctx, chatId, userId, lang, false);
        return;
      }
      if (action === 'branches') {
        const branches = await this.branchService.getActiveBranches();
        const list = branches
          .map((b) => `🏪 *${escapeMarkdown(this.branchService.getLocalizedName(b, lang))}*`)
          .join('\n');
        await ctx.reply(list || '🏪 Главный филиал', {
          parse_mode: 'Markdown',
          ...this.getMainReplyKeyboard(lang),
        });
        return;
      }
      if (action === 'feedback') {
        await this.customerService.setAwaitingField(chatId, userId, 'feedback');
        const k = BELLISSIMO_KB[lang];
        await ctx.reply(
          '☎️ Напишите ваш отзыв или предложение:',
          Markup.keyboard([[k.back]]).resize().persistent(),
        );
        return;
      }
      if (action === 'settings') {
        await this.showProfile(ctx, profile, false);
        return;
      }

      // Category buttons
      const catMap: Partial<Record<NonNullable<typeof action>, ProductCategory>> =
        {
          catPizza: 'pizza',
          catSnack: 'snack',
          catDrink: 'drink',
          catDessert: 'dessert',
          catPromo: 'promo',
        };
      if (action && catMap[action]) {
        await this.openCategoryReply(ctx, chatId, userId, catMap[action], 0, lang);
        return;
      }

      // Pagination in category
      if ((action === 'prevPage' || action === 'nextPage') && state.startsWith('cat:')) {
        const [, cat, pageStr] = state.split(':');
        const curPage = Number(pageStr) || 0;
        const nextPage = action === 'nextPage' ? curPage + 1 : Math.max(0, curPage - 1);
        await this.openCategoryReply(
          ctx,
          chatId,
          userId,
          cat as ProductCategory,
          nextPage,
          lang,
        );
        return;
      }

      // Back button navigation
      if (action === 'back') {
        if (state.startsWith('cat:')) {
          await this.openCategoriesMenu(ctx, chatId, userId, lang);
          return;
        }
        await this.showMainMenu(ctx, chatId, userId, lang);
        return;
      }

      // 6. Product selection by Reply Keyboard button name
      const matchedProduct = await this.menuService.findByLocalizedName(
        text,
        true,
      );
      if (matchedProduct) {
        await this.sendProductCard(ctx, chatId, userId, matchedProduct, lang);
        return;
      }

      // 7. Natural language ordering via Gemini AI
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
      await this.applyAiAction(ctx, chatId, userId, lang, aiResult);
    });
  }

  // --- Registration & Navigation Helpers ---

  private async continueRegistrationOrShowMain(
    ctx: Context,
    profile: CustomerProfileEntity,
  ) {
    const lang = profile.language || 'ru';
    const t = TEXTS[lang];

    if (
      profile.registration_completed &&
      profile.full_name &&
      profile.phone_number &&
      profile.delivery_type
    ) {
      await this.showMainMenu(ctx, profile.chat_id, profile.user_id, lang);
      return;
    }

    if (!profile.language_selected) {
      await this.sendLanguageSelector(ctx);
      return;
    }

    if (!profile.full_name) {
      await this.customerService.setAwaitingField(
        profile.chat_id,
        profile.user_id,
        'full_name',
      );
      await ctx.reply(t.askName, Markup.removeKeyboard());
      return;
    }

    if (!profile.phone_number) {
      await this.customerService.setAwaitingField(
        profile.chat_id,
        profile.user_id,
        'phone',
      );
      await ctx.reply(
        t.askPhone,
        Markup.keyboard([[Markup.button.contactRequest(t.shareContactBtn)]])
          .resize()
          .oneTime(),
      );
      return;
    }

    if (!profile.delivery_type) {
      await this.askDeliveryMethodReply(
        ctx,
        profile.chat_id,
        profile.user_id,
        lang,
        false,
      );
      return;
    }

    await this.customerService.setRegistrationCompleted(
      profile.chat_id,
      profile.user_id,
      true,
    );
    await this.showMainMenu(ctx, profile.chat_id, profile.user_id, lang);
  }

  private async sendLanguageSelector(ctx: Context) {
    await ctx.reply(
      MULTI_LANG_PROMPT,
      Markup.inlineKeyboard([
        [Markup.button.callback("🇺🇿 O'zbekcha", 'l:uz')],
        [Markup.button.callback('🇷🇺 Русский', 'l:ru')],
        [Markup.button.callback('🇬🇧 English', 'l:en')],
      ]),
    );
  }

  private async askDeliveryMethodReply(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
    allowBack: boolean,
  ) {
    const t = TEXTS[lang];
    const k = BELLISSIMO_KB[lang];
    await this.customerService.setAwaitingField(
      chatId,
      userId,
      'delivery_choice',
    );
    const rows: string[][] = [[k.delivery, k.pickup]];
    if (allowBack) rows.push([k.back]);
    await ctx.reply(
      t.askDeliveryMethod,
      Markup.keyboard(rows).resize().persistent(),
    );
  }

  private async showMainMenu(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
  ) {
    await this.customerService.setAwaitingField(chatId, userId, 'main');
    await ctx.reply(TEXTS[lang].mainMenuTitle, this.getMainReplyKeyboard(lang));
  }

  private async openCategoriesMenu(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
  ) {
    await this.customerService.setAwaitingField(
      chatId,
      userId,
      'menu_categories',
    );
    await ctx.reply(
      TEXTS[lang].categoriesTitle,
      {
        parse_mode: 'Markdown',
        ...this.getCategoriesReplyKeyboard(lang),
      },
    );
  }

  private async openCategoryReply(
    ctx: Context,
    chatId: string,
    userId: string,
    category: ProductCategory,
    page: number,
    lang: Language,
  ) {
    const { items, keyboard, safePage } =
      await this.buildCategoryItemsReplyKeyboard(category, page, lang);
    await this.customerService.setAwaitingField(
      chatId,
      userId,
      `cat:${category}:${safePage}`,
    );

    if (items.length === 0) {
      await ctx.reply(TEXTS[lang].noProducts, keyboard);
      return;
    }

    const title =
      category === 'pizza'
        ? TEXTS[lang].choosePizzaTitle
        : TEXTS[lang].chooseItemTitle;
    await ctx.reply(title, keyboard);
  }

  // --- Product Photo Cards ---

  private async buildProductCardContent(
    product: ProductEntity,
    draft: DraftPizzaState,
    lang: Language,
  ) {
    const t = TEXTS[lang];
    const isPizza = product.category === 'pizza';
    const qty = draft.quantity || 1;
    const name = this.menuService.getLocalizedName(product, lang);
    const desc = this.menuService.getLocalizedDescription(product, lang);
    const ing = this.menuService.getLocalizedIngredients(product, lang);

    if (!isPizza) {
      const unit = Number(product.base_price);
      const total = unit * qty;
      const caption =
        `🍽 *${escapeMarkdown(name)}*\n\n` +
        (desc ? `${escapeMarkdown(desc)}\n\n` : '') +
        (ing ? `${t.ingredientsLabel}:\n${escapeMarkdown(ing)}\n\n` : '') +
        `${t.priceLabel}: *${formatPrice(total, lang)}*`;

      const kb = Markup.inlineKeyboard([
        [
          Markup.button.callback('➖', 'd:q:-'),
          Markup.button.callback(`${qty}`, 'noop'),
          Markup.button.callback('➕', 'd:q:+'),
        ],
        [
          Markup.button.callback(
            `${t.addToCartBtn} — ${formatPrice(total, lang)}`,
            'd:add',
          ),
        ],
      ]);
      return { caption, keyboard: kb, crustId: undefined };
    }

    const size: PizzaSize = draft.size || 'small';
    const crusts = await this.menuService.getByCategory('crust', true);
    const activeCrust =
      crusts.find((c) => c.id === draft.crustId) || crusts[0];
    const crustId = activeCrust?.id;

    const { unitPrice } = await this.menuService.calculatePizzaUnitPrice(
      product,
      size,
      crustId,
      Boolean(draft.extraCheese),
      draft.toppingIds || [],
      lang,
    );

    const total = unitPrice * qty;
    const crustName = activeCrust
      ? this.menuService.getLocalizedName(activeCrust, lang)
      : '-';

    const caption =
      `🍕 *${escapeMarkdown(name)} (${sizeLabel(size, lang)})*\n\n` +
      (desc ? `${escapeMarkdown(desc)}\n\n` : '') +
      `${t.doughLabel}: *${escapeMarkdown(crustName)}*\n\n` +
      `${t.ingredientsLabel}:\n${escapeMarkdown(ing)}\n\n` +
      `${t.priceLabel}: *${formatPrice(total, lang)}*`;

    const availableSizes: PizzaSize[] = [];
    if (product.price_small != null) availableSizes.push('small');
    if (product.price_medium != null) availableSizes.push('medium');
    if (product.price_large != null) availableSizes.push('large');

    const sizeBtns = availableSizes.map((sz) => {
      const p = this.menuService.getPizzaSizePrice(product, sz);
      const prefix = sz === size ? '✅ ' : '';
      return Markup.button.callback(
        `${prefix}${sizeLabel(sz, lang)} — ${formatPrice(p, lang)}`,
        `d:sz:${sz}`,
      );
    });

    const rows: ReturnType<typeof Markup.button.callback>[][] = [];
    if (sizeBtns.length > 0) rows.push(sizeBtns);

    if (crusts.length > 0) {
      rows.push([Markup.button.callback(t.doughHeader, 'noop')]);
      for (const c of crusts) {
        const prefix = c.id === crustId ? '✅ ' : '';
        const extra =
          Number(c.base_price) > 0
            ? ` (+${formatPrice(Number(c.base_price), lang)})`
            : '';
        rows.push([
          Markup.button.callback(
            `${prefix}${this.menuService.getLocalizedName(c, lang)}${extra}`,
            `d:cr:${c.id}`,
          ),
        ]);
      }
    }

    const toppings = await this.menuService.getByCategory('topping', true);
    if (toppings.length > 0) {
      rows.push([Markup.button.callback(t.ingredientsHeader, 'noop')]);
      const selected = new Set(draft.toppingIds || []);
      for (const tp of toppings) {
        const isCheese = tp.code === 'extra-cheese';
        const isActive = isCheese
          ? Boolean(draft.extraCheese)
          : selected.has(tp.id);
        const prefix = isActive ? '✅ ' : '';
        const cb = isCheese ? 'd:ec' : `d:tp:${tp.id}`;
        rows.push([
          Markup.button.callback(
            `${prefix}${this.menuService.getLocalizedName(tp, lang)} (+${formatPrice(Number(tp.base_price), lang)})`,
            cb,
          ),
        ]);
      }
    }

    rows.push([
      Markup.button.callback('➖', 'd:q:-'),
      Markup.button.callback(`${qty}`, 'noop'),
      Markup.button.callback('➕', 'd:q:+'),
    ]);
    rows.push([
      Markup.button.callback(
        `${t.addToCartBtn} — ${formatPrice(total, lang)}`,
        'd:add',
      ),
    ]);

    return { caption, keyboard: Markup.inlineKeyboard(rows), crustId };
  }

  private async sendProductCard(
    ctx: Context,
    chatId: string,
    userId: string,
    product: ProductEntity,
    lang: Language,
  ) {
    const initialDraft: DraftPizzaState = {
      productId: product.id,
      size:
        product.category === 'pizza'
          ? product.price_small != null
            ? 'small'
            : 'medium'
          : undefined,
      extraCheese: false,
      toppingIds: [],
      quantity: 1,
    };

    const { caption, keyboard, crustId } = await this.buildProductCardContent(
      product,
      initialDraft,
      lang,
    );
    initialDraft.crustId = crustId;
    await this.customerService.saveDraft(chatId, userId, initialDraft);

    const resolvedLocal =
      product.image_url && !product.image_url.startsWith('http')
        ? fs.existsSync(product.image_url)
          ? product.image_url
          : fs.existsSync(path.resolve(process.cwd(), product.image_url))
            ? path.resolve(process.cwd(), product.image_url)
            : null
        : null;

    const photoSource = product.image_file_id
      ? product.image_file_id
      : resolvedLocal
        ? Input.fromLocalFile(resolvedLocal)
        : product.image_url && product.image_url.startsWith('http')
          ? product.image_url
          : null;

    if (photoSource) {
      try {
        const sent = await ctx.replyWithPhoto(photoSource, {
          caption,
          parse_mode: 'Markdown',
          ...keyboard,
        });
        if (!product.image_file_id && sent.photo?.length) {
          const fileId = sent.photo[sent.photo.length - 1].file_id;
          await this.menuService.updateImageFileId(product.id, fileId);
        }
        return;
      } catch (e) {
        this.logger.warn(
          `Failed to send photo for ${product.code}: ${(e as Error).message}`,
        );
      }
    }

    await ctx.reply(caption, { parse_mode: 'Markdown', ...keyboard });
  }

  private async updateDraftAndRefreshCard(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
    patch: Partial<DraftPizzaState>,
  ) {
    const session = await this.customerService.getOrCreateSession(
      chatId,
      userId,
    );
    const draft: DraftPizzaState = { ...(session.draft_item || {}), ...patch };
    if (!draft.productId) return;

    const product = await this.menuService.findById(draft.productId);
    if (!product) return;

    await this.customerService.saveDraft(chatId, userId, draft);
    const { caption, keyboard } = await this.buildProductCardContent(
      product,
      draft,
      lang,
    );
    await this.safeEditCaption(ctx, caption, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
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
    if (!draft?.productId) {
      await this.safeAnswerCb(ctx);
      return;
    }

    const product = await this.menuService.findById(draft.productId);
    if (!product || !product.is_available) {
      await this.safeAnswerCb(ctx, TEXTS[lang].noProducts, true);
      return;
    }

    if (product.category === 'pizza') {
      const size = draft.size || 'small';
      const { unitPrice, customizations } =
        await this.menuService.calculatePizzaUnitPrice(
          product,
          size,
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
        size,
        quantity: draft.quantity || 1,
        unitPrice,
        customizations,
      });
    } else {
      await this.cartService.addItem({
        chatId,
        userId,
        productId: product.id,
        productName: this.menuService.getLocalizedName(product, lang),
        size: null,
        quantity: draft.quantity || 1,
        unitPrice: Number(product.base_price),
        customizations: {},
      });
    }

    await this.customerService.saveDraft(chatId, userId, null);
    await this.safeAnswerCb(ctx, TEXTS[lang].addedToCart);
    await ctx.reply(TEXTS[lang].addedToCart);
  }

  // --- Cart & Checkout ---

  private formatCartItemLine(item: CartItemEntity, lang: Language): string {
    const t = TEXTS[lang];
    const lineTotal = formatPrice(Number(item.unit_price) * item.quantity, lang);
    const unitStr = formatPrice(Number(item.unit_price), lang);
    const parts: string[] = [];
    if (item.size) parts.push(`${t.sizeWord}: ${sizeLabel(item.size, lang)}`);
    if (item.customizations?.crustName)
      parts.push(`${t.doughLabel}: ${escapeMarkdown(item.customizations.crustName)}`);
    const topNames: string[] = [];
    if (item.customizations?.extraCheese) topNames.push(t.ingredientsLabel);
    if (item.customizations?.toppings?.length) {
      for (const tp of item.customizations.toppings) topNames.push(tp.name);
    }
    if (topNames.length) parts.push(escapeMarkdown(topNames.join(', ')));
    parts.push(`${t.qtyWord}: ${item.quantity} × ${unitStr}`);

    return `🍕 *${escapeMarkdown(item.product_name)}*\n   ${parts.join('\n   ')}\n   ${t.costWord}: *${lineTotal}*`;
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
      const kb = Markup.inlineKeyboard([
        [Markup.button.callback(t.continueShoppingBtn, 'm:cats')],
      ]);
      if (edit) {
        await this.safeEditOrReply(ctx, t.cartEmpty, kb);
      } else {
        await ctx.reply(t.cartEmpty, kb);
      }
      return;
    }

    const total = this.cartService.calculateTotal(items);
    const lines = items.map((i) => this.formatCartItemLine(i, lang));
    const text = `${t.cartTitle}\n\n${lines.join('\n\n')}\n\n💰 *${t.total}: ${formatPrice(total, lang)}*`;

    const itemControls = items.map((i) => [
      Markup.button.callback(`➖`, `k:-:${i.id}`),
      Markup.button.callback(`${i.product_name} (${i.quantity})`, 'noop'),
      Markup.button.callback('➕', `k:+:${i.id}`),
      Markup.button.callback('🗑', `k:x:${i.id}`),
    ]);

    const kb = Markup.inlineKeyboard([
      ...itemControls,
      [Markup.button.callback(t.continueShoppingBtn, 'm:cats')],
      [Markup.button.callback(t.clearCartBtn, 'k:clr')],
      [Markup.button.callback(t.checkoutBtn, 'o:rev')],
    ]);

    if (edit) {
      await this.safeEditOrReply(ctx, text, { parse_mode: 'Markdown', ...kb });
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
      await ctx.reply(t.cartEmpty);
      return;
    }

    const profile = await this.customerService.getOrCreateProfile(
      chatId,
      userId,
    );
    const deliveryType = profile.delivery_type || 'delivery';

    let locationOrBranchLine = '';
    if (deliveryType === 'delivery') {
      const coords =
        profile.latitude != null && profile.longitude != null
          ? `${profile.latitude.toFixed(5)}, ${profile.longitude.toFixed(5)}`
          : profile.delivery_address || t.notSet;
      locationOrBranchLine = `📍 ${t.locationWord}: ${escapeMarkdown(coords)}`;
    } else {
      const branch = profile.branch_id
        ? await this.branchService.findById(profile.branch_id)
        : null;
      const bName = branch
        ? this.branchService.getLocalizedName(branch, lang)
        : 'Главный филиал';
      locationOrBranchLine = `🏪 ${t.branchWord}: ${escapeMarkdown(bName)}`;
    }

    const total = this.cartService.calculateTotal(items);
    const lines = items.map((i) => this.formatCartItemLine(i, lang));
    const methodText =
      deliveryType === 'delivery' ? t.deliveryWord : t.pickupWord;

    const summary =
      `${t.orderSummaryTitle}\n\n` +
      `👤 ${t.nameWord}: ${escapeMarkdown(profile.full_name || t.notSet)}\n` +
      `📱 ${t.phoneWord}: ${escapeMarkdown(profile.phone_number || t.notSet)}\n` +
      `🚙 ${t.methodWord}: ${methodText}\n` +
      `${locationOrBranchLine}\n\n` +
      `${t.itemsWord}:\n${lines.join('\n\n')}\n\n` +
      `------------------------\n` +
      `💰 *${t.total}: ${formatPrice(total, lang)}*`;

    await this.safeEditOrReply(ctx, summary, {
      parse_mode: 'Markdown',
      ...Markup.inlineKeyboard([
        [Markup.button.callback(t.confirmOrderBtn, 'o:cfm')],
        [Markup.button.callback(t.editOrderBtn, 'o:edt')],
        [Markup.button.callback(t.cancelOrderActionBtn, 'o:cnc')],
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
    const lockKey = `${chatId}:${userId}`;
    if (this.confirmingOrders.has(lockKey)) return;
    this.confirmingOrders.add(lockKey);

    try {
      const t = TEXTS[lang];
      const items = await this.cartService.getCart(chatId, userId);
      if (items.length === 0) {
        await ctx.reply(t.cartEmpty);
        return;
      }

      for (const ci of items) {
        const prod = await this.menuService.findById(ci.product_id);
        if (!prod || !prod.is_available) {
          await ctx.reply(`⚠️ ${ci.product_name}: ${t.noProducts}`);
          return;
        }
      }

      const profile = await this.customerService.getOrCreateProfile(
        chatId,
        userId,
      );
      const deliveryType = profile.delivery_type || 'delivery';
      const branch =
        deliveryType === 'pickup' && profile.branch_id
          ? await this.branchService.findById(profile.branch_id)
          : null;

      const order = await this.orderService.createOrderFromCart({
        chatId,
        userId,
        customerName: profile.full_name || customerName,
        customerPhone: profile.phone_number,
        cartItems: items,
        deliveryType,
        deliveryAddress: profile.delivery_address,
        latitude: profile.latitude,
        longitude: profile.longitude,
        branchId: branch?.id || profile.branch_id,
        branchName: branch
          ? this.branchService.getLocalizedName(branch, 'ru')
          : null,
      });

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
      await this.safeEditOrReply(ctx, t.orderConfirmed(order.order_number), {
        parse_mode: 'Markdown',
      });
      await this.showMainMenu(ctx, chatId, userId, lang);

      await this.notifyNewOrder(order);
    } finally {
      this.confirmingOrders.delete(lockKey);
    }
  }

  // --- Orders & Profile ---

  private async showOrders(
    ctx: Context,
    chatId: string,
    userId: string,
    lang: Language,
    edit = false,
  ) {
    const t = TEXTS[lang];
    const orders = await this.orderService.getUserOrders(chatId, userId, 5);
    if (orders.length === 0) {
      if (edit) {
        await this.safeEditOrReply(ctx, t.noOrders);
      } else {
        await ctx.reply(t.noOrders);
      }
      return;
    }

    const blocks = orders.map((ord) => {
      const dateStr = new Date(ord.created_at).toLocaleString('ru-RU');
      const itemsText = ord.items
        .map(
          (i) =>
            `  • ${i.quantity}x ${escapeMarkdown(i.product_name)}${i.size ? ` (${sizeLabel(i.size, lang)})` : ''} — ${formatPrice(Number(i.unit_price) * i.quantity, lang)}`,
        )
        .join('\n');
      const method =
        ord.delivery_type === 'delivery' ? t.deliveryWord : t.pickupWord;
      return (
        `📦 *#${ord.order_number}* (${dateStr})\n` +
        `${statusLabel(ord.status, lang)} | ${method}\n` +
        `${itemsText}\n` +
        `💰 *${t.total}: ${formatPrice(Number(ord.total_price), lang)}*`
      );
    });

    const cancelButtons = orders
      .filter((o) => o.status === 'Pending')
      .map((o) => [
        Markup.button.callback(
          `${t.cancelOrderBtn} #${o.order_number}`,
          `o:uc:${o.id}`,
        ),
      ]);

    const body = `${t.ordersTitle}\n\n${blocks.join('\n\n')}`;
    const kb =
      cancelButtons.length > 0 ? Markup.inlineKeyboard(cancelButtons) : {};

    if (edit) {
      await this.safeEditOrReply(ctx, body, { parse_mode: 'Markdown', ...kb });
    } else {
      await ctx.reply(body, { parse_mode: 'Markdown', ...kb });
    }
  }

  private async showProfile(
    ctx: Context,
    profile: CustomerProfileEntity,
    edit = false,
  ) {
    const lang = profile.language || 'ru';
    const t = TEXTS[lang];

    let locOrBranch = t.notSet;
    if (profile.delivery_type === 'delivery') {
      if (profile.latitude != null && profile.longitude != null) {
        locOrBranch = `${profile.latitude.toFixed(5)}, ${profile.longitude.toFixed(5)}`;
      } else if (profile.delivery_address) {
        locOrBranch = profile.delivery_address;
      }
    } else if (profile.delivery_type === 'pickup') {
      const br = profile.branch_id
        ? await this.branchService.findById(profile.branch_id)
        : null;
      locOrBranch = br
        ? this.branchService.getLocalizedName(br, lang)
        : 'Главный филиал';
    }

    const methodStr =
      profile.delivery_type === 'delivery'
        ? t.deliveryWord
        : profile.delivery_type === 'pickup'
          ? t.pickupWord
          : t.notSet;

    const regDate = new Date(profile.created_at).toLocaleDateString('ru-RU');
    const text =
      `${t.profileTitle}\n\n` +
      `🆔 ${t.telegramIdLabel}: \`${profile.user_id}\`\n` +
      `👤 ${t.nameWord}: ${escapeMarkdown(profile.full_name || t.notSet)}\n` +
      `🔗 ${t.usernameLabel}: ${escapeMarkdown(profile.username || t.notSet)}\n` +
      `📱 ${t.phoneWord}: ${escapeMarkdown(profile.phone_number || t.notSet)}\n` +
      `🌐 ${t.languageLabel}: ${lang.toUpperCase()}\n` +
      `🚙 ${t.methodWord}: ${methodStr}\n` +
      `📍 ${profile.delivery_type === 'pickup' ? t.branchWord : t.locationWord}: ${escapeMarkdown(locOrBranch)}\n` +
      `📅 ${t.regDateLabel}: ${regDate}`;

    const kb = Markup.inlineKeyboard([
      [
        Markup.button.callback(t.editNameBtn, 'pr:name'),
        Markup.button.callback(t.editPhoneBtn, 'pr:phone'),
      ],
      [Markup.button.callback(t.editDeliveryBtn, 'pr:del')],
      [Markup.button.callback(t.changeLangBtn, 'pr:lang')],
      [Markup.button.callback(t.deleteMyDataBtn, 'pr:clr')],
    ]);

    if (edit) {
      await this.safeEditOrReply(ctx, text, { parse_mode: 'Markdown', ...kb });
    } else {
      await ctx.reply(text, { parse_mode: 'Markdown', ...kb });
    }
  }

  // --- AI Action Executor ---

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

    await ctx.reply(aiResult.reply);

    if (aiResult.intent === 'show_menu') {
      await this.openCategoriesMenu(ctx, chatId, userId, lang);
    } else if (aiResult.intent === 'show_cart') {
      await this.showCart(ctx, chatId, userId, lang, false);
    } else if (aiResult.intent === 'review_order') {
      await this.showOrderConfirmation(ctx, chatId, userId, lang);
    } else if (aiResult.intent === 'show_orders') {
      await this.showOrders(ctx, chatId, userId, lang, false);
    }
  }

  // --- Admin Panel & /stats ---

  private async showStatsMessage(ctx: Context, edit = false) {
    const [uStats, totalOrders, daily] = await Promise.all([
      this.customerService.getUserStats(),
      this.orderService.getTotalOrdersCount(),
      this.orderService.getDailyStats(),
    ]);

    const msg =
      `👥 *Статистика PizzaUz*\n\n` +
      `Всего зарегистрированных пользователей: *${uStats.totalUsers}*\n` +
      `Активные пользователи (24ч): *${uStats.activeUsers}*\n` +
      `Новые пользователи за день: *${uStats.todayUsers}*\n` +
      `Новые пользователи за неделю: *${uStats.weekUsers}*\n` +
      `Количество заказов (всего): *${totalOrders}*\n\n` +
      `📅 Заказов сегодня: *${daily.totalOrders}*\n` +
      `💰 Выручка сегодня: *${formatPrice(daily.totalRevenue, 'ru')}*`;

    const kb = Markup.inlineKeyboard([
      [Markup.button.callback('⬅️ Назад', 'a:home')],
    ]);

    if (edit) {
      await this.safeEditOrReply(ctx, msg, { parse_mode: 'Markdown', ...kb });
    } else {
      await ctx.reply(msg, { parse_mode: 'Markdown', ...kb });
    }
  }

  private async showAdminHome(ctx: Context, edit = false) {
    const withoutPhoto = await this.menuService.getProductsWithoutPhoto();
    const photoHint =
      withoutPhoto.length > 0
        ? `\n⚠️ Товаров без фото: *${withoutPhoto.length}*`
        : '\n✅ У всех товаров загружены фото.';

    const text = `🛠 *Панель администратора PizzaUz*${photoHint}\nВыберите раздел:`;
    const buttons: (
      | ReturnType<typeof Markup.button.callback>
      | ReturnType<typeof Markup.button.webApp>
    )[][] = [
      [Markup.button.callback('📋 Заказы', 'a:ords')],
      [Markup.button.callback('👥 Статистика (/stats)', 'a:st')],
      [Markup.button.callback('👤 Клиенты', 'a:cust')],
      [Markup.button.callback('🍕 Товары, фото и цены', 'a:mn')],
      [
        Markup.button.callback(
          `⚠️ Товары без фото (${withoutPhoto.length})`,
          'a:noph',
        ),
      ],
      [Markup.button.callback('🏪 Филиалы', 'a:br')],
    ];
    if (config.WEBAPP_URL.startsWith('https://')) {
      buttons.push([
        Markup.button.webApp(
          '🌐 Открыть Web Admin',
          `${config.WEBAPP_URL}/admin/`,
        ),
      ]);
    }
    const kb = Markup.inlineKeyboard(buttons);
    if (edit) {
      await this.safeEditOrReply(ctx, text, { parse_mode: 'Markdown', ...kb });
    } else {
      await ctx.reply(text, { parse_mode: 'Markdown', ...kb });
    }
  }

  private async handleAdminCallback(
    ctx: Context,
    chatId: string,
    userId: string,
    data: string,
  ) {
    if (data === 'a:home') {
      await this.showAdminHome(ctx, true);
      return;
    }

    if (data === 'a:st') {
      await this.showStatsMessage(ctx, true);
      return;
    }

    if (data === 'a:noph') {
      const missing = await this.menuService.getProductsWithoutPhoto();
      if (missing.length === 0) {
        await this.safeEditOrReply(
          ctx,
          '✅ У всех товаров уже есть фотографии!',
          Markup.inlineKeyboard([[Markup.button.callback('⬅️ Назад', 'a:home')]]),
        );
        return;
      }
      const buttons = missing.map((p) => [
        Markup.button.callback(
          `🖼 Загрузить фото: [${p.category}] ${p.name_ru}`,
          `a:ph:${p.id}`,
        ),
      ]);
      buttons.push([Markup.button.callback('⬅️ Назад', 'a:home')]);
      await this.safeEditOrReply(
        ctx,
        `⚠️ *Товары без фотографий (${missing.length}):*\nНажмите на товар, чтобы загрузить фото:`,
        { parse_mode: 'Markdown', ...Markup.inlineKeyboard(buttons) },
      );
      return;
    }

    if (data === 'a:ords') {
      const orders = await this.orderService.getRecentOrders(12);
      if (orders.length === 0) {
        await this.safeEditOrReply(
          ctx,
          '📋 Заказов пока нет.',
          Markup.inlineKeyboard([[Markup.button.callback('⬅️ Назад', 'a:home')]]),
        );
        return;
      }
      const buttons = orders.map((o) => [
        Markup.button.callback(
          `#${o.order_number} | ${statusLabel(o.status, 'ru')} | ${formatPrice(Number(o.total_price), 'ru')}`,
          `a:o:${o.id}`,
        ),
      ]);
      buttons.push([Markup.button.callback('⬅️ Назад', 'a:home')]);
      await this.safeEditOrReply(ctx, '📋 *Последние заказы:*', {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard(buttons),
      });
      return;
    }

    if (data.startsWith('a:o:')) {
      const orderId = data.split(':')[2];
      const order = await this.orderService.getOrderByIdAdmin(orderId);
      if (!order) return;
      await this.showAdminOrderDetail(ctx, order);
      return;
    }

    if (data.startsWith('a:s:')) {
      const [, , orderId, status] = data.split(':');
      const updated = await this.orderService.updateOrderStatusAdmin(
        orderId,
        status as OrderStatus,
      );
      if (!updated) return;
      await this.notifyCustomerStatusUpdated(updated);
      await this.showAdminOrderDetail(ctx, updated);
      return;
    }

    if (data === 'a:cust') {
      const customers = await this.customerService.getRecentCustomers(15);
      const lines = customers.map(
        (c, idx) =>
          `${idx + 1}. ${escapeMarkdown(c.full_name || c.user_id)} (${escapeMarkdown(c.phone_number || '-')}) [${c.language}]`,
      );
      const msg = `👤 *Последние клиенты (${customers.length}):*\n\n${lines.join('\n') || 'Нет клиентов'}`;
      await this.safeEditOrReply(ctx, msg, {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('⬅️ Назад', 'a:home')],
        ]),
      });
      return;
    }

    if (data === 'a:mn') {
      const products = await this.menuService.getAllProducts();
      const buttons = products.map((p) => [
        Markup.button.callback(
          `${p.is_available ? '✅' : '❌'} [${p.category}] ${p.name_ru}`,
          `a:tp:${p.id}`,
        ),
        Markup.button.callback('🖼 Фото', `a:ph:${p.id}`),
        Markup.button.callback('💰 Цена', `a:pr:${p.id}`),
      ]);
      buttons.push([Markup.button.callback('⬅️ Назад', 'a:home')]);
      await this.safeEditOrReply(
        ctx,
        '🍕 *Управление товарами, фото и ценами:*',
        { parse_mode: 'Markdown', ...Markup.inlineKeyboard(buttons) },
      );
      return;
    }

    if (data.startsWith('a:tp:')) {
      await this.menuService.toggleAvailability(data.split(':')[2]);
      await this.handleAdminCallback(ctx, chatId, userId, 'a:mn');
      return;
    }

    if (data.startsWith('a:ph:')) {
      const prodId = data.split(':')[2];
      await this.customerService.setAwaitingField(
        chatId,
        userId,
        `admin_photo:${prodId}`,
      );
      await ctx.reply('🖼 Отправьте фотографию товара в ответ на это сообщение:');
      return;
    }

    if (data.startsWith('a:pr:')) {
      const prodId = data.split(':')[2];
      await this.customerService.setAwaitingField(
        chatId,
        userId,
        `admin_price:${prodId}`,
      );
      await ctx.reply(
        '💰 Введите новую базовую цену товара в сумах (например: 85000):',
      );
      return;
    }

    if (data === 'a:br') {
      const branches = await this.branchService.getAllBranches();
      const buttons = branches.map((b) => [
        Markup.button.callback(
          `${b.is_active ? '✅' : '❌'} ${b.name_ru}`,
          `a:tb:${b.id}`,
        ),
      ]);
      buttons.push([Markup.button.callback('➕ Добавить филиал', 'a:ab')]);
      buttons.push([Markup.button.callback('⬅️ Назад', 'a:home')]);
      await this.safeEditOrReply(ctx, '🏪 *Управление филиалами:*', {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard(buttons),
      });
      return;
    }

    if (data.startsWith('a:tb:')) {
      await this.branchService.toggleBranch(data.split(':')[2]);
      await this.handleAdminCallback(ctx, chatId, userId, 'a:br');
      return;
    }

    if (data === 'a:ab') {
      await this.customerService.setAwaitingField(
        chatId,
        userId,
        'admin_add_branch',
      );
      await ctx.reply('🏪 Введите название нового филиала:');
    }
  }

  private async showAdminOrderDetail(ctx: Context, order: OrderEntity) {
    const html = this.buildOrderNotificationHtml(order);
    const kb = this.buildOrderActionKeyboard(order.id);
    const msg = ctx.callbackQuery?.message;
    if (msg && 'text' in msg) {
      try {
        await ctx.editMessageText(html, { parse_mode: 'HTML', ...kb });
        return;
      } catch (e) {
        if ((e as Error).message.includes('message is not modified')) return;
      }
    }
    await ctx.reply(html, { parse_mode: 'HTML', ...kb });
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
          customParts.push('Доп. сыр');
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
        return `• <b>${i.quantity}x</b> ${escapeHtml(i.product_name)}${sizeStr}${customStr} — ${formatPrice(Number(i.unit_price) * i.quantity, 'ru')}`;
      })
      .join('\n');

    let methodLine = '';
    if (order.delivery_type === 'delivery') {
      const coords =
        order.latitude != null && order.longitude != null
          ? `${order.latitude.toFixed(5)}, ${order.longitude.toFixed(5)}`
          : order.delivery_address || 'Не указана';
      methodLine = `🚙 Способ получения: Доставка\n📍 Геопозиция: <code>${escapeHtml(coords)}</code>`;
    } else {
      methodLine = `🙋‍♂️ Способ получения: Самовывоз\n🏪 Филиал: ${escapeHtml(order.branch_name || 'Главный филиал')}`;
    }

    return (
      `🔔 <b>НОВЫЙ ЗАКАЗ!</b>\n\n` +
      `Номер заказа: <b>#${escapeHtml(order.order_number)}</b>\n` +
      `📊 Статус: <b>${escapeHtml(statusLabel(order.status, 'ru'))}</b>\n\n` +
      `👤 Клиент: ${escapeHtml(order.customer_name || order.user_id)}\n` +
      `📱 Телефон: <code>${escapeHtml(order.customer_phone || 'Не указан')}</code>\n` +
      `${methodLine}\n\n` +
      `🍕 <b>Состав заказа:</b>\n${itemsList}\n\n` +
      `💰 <b>Общая сумма: ${formatPrice(Number(order.total_price), 'ru')}</b>`
    );
  }

  private buildOrderActionKeyboard(orderId: string) {
    return Markup.inlineKeyboard([
      [
        Markup.button.callback('✅ Принять заказ', `a:s:${orderId}:Confirmed`),
        Markup.button.callback('👨‍🍳 Готовится', `a:s:${orderId}:Preparing`),
      ],
      [
        Markup.button.callback('📦 Заказ готов', `a:s:${orderId}:Ready`),
        Markup.button.callback('✅ Завершён', `a:s:${orderId}:Delivered`),
      ],
      [Markup.button.callback('❌ Отменить', `a:s:${orderId}:Cancelled`)],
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

  private async getUserLang(chatId: string, userId: string): Promise<Language> {
    const profile = await this.customerService.getOrCreateProfile(
      chatId,
      userId,
    );
    return profile.language || 'ru';
  }
}
