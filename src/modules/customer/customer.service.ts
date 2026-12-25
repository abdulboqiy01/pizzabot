import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { CustomerProfileEntity } from '../../core/entity/customer-profile.entity';
import { ConversationSessionEntity } from '../../core/entity/conversation-session.entity';
import {
  ConversationTurn,
  DeliveryType,
  DraftPizzaState,
  Language,
  PizzaSize,
} from '../../common/types';
import { OrderEntity } from '../../core/entity/order.entity';

@Injectable()
export class CustomerService {
  constructor(
    @InjectRepository(CustomerProfileEntity)
    private readonly profileRepo: Repository<CustomerProfileEntity>,
    @InjectRepository(ConversationSessionEntity)
    private readonly sessionRepo: Repository<ConversationSessionEntity>,
  ) {}

  async getOrCreateProfile(
    chatId: string,
    userId: string,
    defaultLang: Language = 'en',
    username?: string,
  ): Promise<CustomerProfileEntity> {
    let profile = await this.profileRepo.findOne({
      where: { chat_id: chatId, user_id: userId },
    });
    if (!profile) {
      profile = this.profileRepo.create({
        chat_id: chatId,
        user_id: userId,
        language: defaultLang,
        language_selected: false,
        username: username || null,
        registration_completed: false,
        last_activity: new Date(),
        favorite_toppings: [],
      });
      profile = await this.profileRepo.save(profile);
    } else {
      let dirty = false;
      if (username && profile.username !== username) {
        profile.username = username;
        dirty = true;
      }
      const now = new Date();
      if (
        !profile.last_activity ||
        now.getTime() - new Date(profile.last_activity).getTime() > 60_000
      ) {
        profile.last_activity = now;
        dirty = true;
      }
      if (dirty) {
        profile = await this.profileRepo.save(profile);
      }
    }
    return profile;
  }

  async setLanguage(
    chatId: string,
    userId: string,
    language: Language,
  ): Promise<CustomerProfileEntity> {
    const profile = await this.getOrCreateProfile(chatId, userId, language);
    profile.language = language;
    profile.language_selected = true;
    return this.profileRepo.save(profile);
  }

  async setLocation(
    chatId: string,
    userId: string,
    latitude: number,
    longitude: number,
  ): Promise<CustomerProfileEntity> {
    const profile = await this.getOrCreateProfile(chatId, userId);
    profile.delivery_type = 'delivery';
    profile.latitude = latitude;
    profile.longitude = longitude;
    profile.branch_id = null;
    profile.delivery_address = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    return this.profileRepo.save(profile);
  }

  async setBranch(
    chatId: string,
    userId: string,
    branchId: string,
  ): Promise<CustomerProfileEntity> {
    const profile = await this.getOrCreateProfile(chatId, userId);
    profile.delivery_type = 'pickup';
    profile.branch_id = branchId;
    return this.profileRepo.save(profile);
  }

  async setRegistrationCompleted(
    chatId: string,
    userId: string,
    completed = true,
  ): Promise<CustomerProfileEntity> {
    const profile = await this.getOrCreateProfile(chatId, userId);
    profile.registration_completed = completed;
    return this.profileRepo.save(profile);
  }

  async getUserStats(): Promise<{
    totalUsers: number;
    todayUsers: number;
    weekUsers: number;
    activeUsers: number;
  }> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const startOfWeek = new Date();
    startOfWeek.setDate(startOfWeek.getDate() - 7);
    startOfWeek.setHours(0, 0, 0, 0);

    const activeSince = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [totalUsers, todayUsers, weekUsers, activeUsers] = await Promise.all([
      this.profileRepo.count(),
      this.profileRepo.count({
        where: { created_at: MoreThanOrEqual(startOfDay) },
      }),
      this.profileRepo.count({
        where: { created_at: MoreThanOrEqual(startOfWeek) },
      }),
      this.profileRepo.count({
        where: { last_activity: MoreThanOrEqual(activeSince) },
      }),
    ]);

    return { totalUsers, todayUsers, weekUsers, activeUsers };
  }

  async getRecentCustomers(limit = 15): Promise<CustomerProfileEntity[]> {
    return this.profileRepo.find({
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  async setFullName(
    chatId: string,
    userId: string,
    fullName: string,
  ): Promise<CustomerProfileEntity> {
    const profile = await this.getOrCreateProfile(chatId, userId);
    profile.full_name = fullName;
    return this.profileRepo.save(profile);
  }

  async setPhoneNumber(
    chatId: string,
    userId: string,
    phoneNumber: string,
  ): Promise<CustomerProfileEntity> {
    const profile = await this.getOrCreateProfile(chatId, userId);
    profile.phone_number = phoneNumber;
    return this.profileRepo.save(profile);
  }

  async findByPhoneNumber(
    phoneNumber: string,
  ): Promise<CustomerProfileEntity | null> {
    return this.profileRepo.findOne({ where: { phone_number: phoneNumber } });
  }

  async saveProfile(
    profile: CustomerProfileEntity,
  ): Promise<CustomerProfileEntity> {
    return this.profileRepo.save(profile);
  }

  async toggleFavorite(chatId: string, userId: string, productId: string): Promise<{ isInFavorites: boolean; favorites: string[] }> {
    const profile = await this.profileRepo.findOne({ where: { chat_id: chatId, user_id: userId } });
    if (!profile) {
      return { isInFavorites: false, favorites: [] };
    }

    let favorites: string[] = profile.favorite_toppings || [];
    const isToggled = favorites.includes(productId);
    const newFavorites = isToggled
      ? favorites.filter((id) => id !== productId)
      : [...favorites, productId];

    profile.favorite_toppings = newFavorites;
    await this.profileRepo.save(profile);

    return { isInFavorites: !isToggled, favorites: newFavorites };
  }

  async setDeliveryPreference(
    chatId: string,
    userId: string,
    deliveryType: DeliveryType,
    address?: string,
  ): Promise<CustomerProfileEntity> {
    const profile = await this.getOrCreateProfile(chatId, userId);
    profile.delivery_type = deliveryType;
    if (address !== undefined) {
      profile.delivery_address = address;
    }
    return this.profileRepo.save(profile);
  }

  async learnPreferencesFromOrder(
    chatId: string,
    userId: string,
    order: OrderEntity,
    drinkProductId?: string,
    drinkName?: string,
  ): Promise<void> {
    const profile = await this.getOrCreateProfile(chatId, userId);

    const pizzaItem = order.items.find((i) => i.size !== null);
    if (pizzaItem) {
      profile.favorite_pizza_id = pizzaItem.product_id;
      profile.favorite_pizza_name = pizzaItem.product_name;
      if (pizzaItem.size) {
        profile.preferred_size = pizzaItem.size;
      }
      const toppings: string[] = [];
      if (pizzaItem.customizations?.extraCheese) {
        toppings.push('extra-cheese');
      }
      if (pizzaItem.customizations?.toppings) {
        for (const t of pizzaItem.customizations.toppings) {
          toppings.push(t.code);
        }
      }
      if (toppings.length > 0) {
        profile.favorite_toppings = toppings;
      }
    }

    if (drinkProductId && drinkName) {
      profile.preferred_drink_id = drinkProductId;
      profile.preferred_drink_name = drinkName;
    }

    profile.delivery_type = order.delivery_type;
    if (order.delivery_address) {
      profile.delivery_address = order.delivery_address;
    }

    await this.profileRepo.save(profile);
  }

  async deletePersonalData(chatId: string, userId: string): Promise<void> {
    const profile = await this.profileRepo.findOne({
      where: { chat_id: chatId, user_id: userId },
    });
    if (profile) {
      profile.full_name = null;
      profile.phone_number = null;
      profile.favorite_pizza_id = null;
      profile.favorite_pizza_name = null;
      profile.preferred_size = null;
      profile.favorite_toppings = [];
      profile.preferred_drink_id = null;
      profile.preferred_drink_name = null;
      profile.delivery_type = null;
      profile.delivery_address = null;
      await this.profileRepo.save(profile);
    }

    await this.sessionRepo.delete({ chat_id: chatId, user_id: userId });
  }

  // --- Conversation session & draft isolation ---

  async getOrCreateSession(
    chatId: string,
    userId: string,
  ): Promise<ConversationSessionEntity> {
    let session = await this.sessionRepo.findOne({
      where: { chat_id: chatId, user_id: userId },
    });
    if (!session) {
      session = this.sessionRepo.create({
        chat_id: chatId,
        user_id: userId,
        draft_item: null,
        awaiting_field: null,
        history: [],
      });
      session = await this.sessionRepo.save(session);
    }
    return session;
  }

  async saveDraft(
    chatId: string,
    userId: string,
    draft: DraftPizzaState | null,
  ): Promise<void> {
    const session = await this.getOrCreateSession(chatId, userId);
    session.draft_item = draft;
    await this.sessionRepo.save(session);
  }

  async setAwaitingField(
    chatId: string,
    userId: string,
    field: string | null,
  ): Promise<void> {
    const session = await this.getOrCreateSession(chatId, userId);
    session.awaiting_field = field;
    await this.sessionRepo.save(session);
  }

  async appendHistory(
    chatId: string,
    userId: string,
    userText: string,
    modelText: string,
  ): Promise<void> {
    const session = await this.getOrCreateSession(chatId, userId);
    const history: ConversationTurn[] = Array.isArray(session.history)
      ? [...session.history]
      : [];
    history.push({ role: 'user', text: userText });
    history.push({ role: 'model', text: modelText });
    // Keep last 16 turns per user
    session.history = history.slice(-16);
    await this.sessionRepo.save(session);
  }

  async updatePreferredSize(
    chatId: string,
    userId: string,
    size: PizzaSize,
  ): Promise<void> {
    const profile = await this.getOrCreateProfile(chatId, userId);
    profile.preferred_size = size;
    await this.profileRepo.save(profile);
  }
}

