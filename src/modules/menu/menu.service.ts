import { Injectable, OnModuleInit } from '@nestjs/common';
import * as fs from 'fs';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, In, Repository } from 'typeorm';
import { ProductEntity } from '../../core/entity/product.entity';
import {
  ItemCustomizations,
  Language,
  PizzaSize,
  ProductCategory,
} from '../../common/types';

@Injectable()
export class MenuService implements OnModuleInit {
  constructor(
    @InjectRepository(ProductEntity)
    private readonly productRepo: Repository<ProductEntity>,
  ) {}

  async onModuleInit() {
    await this.seedDefaultMenu();
  }

  private async seedDefaultMenu() {
    const existing = await this.productRepo.find();
    const needsMigration =
      existing.length > 0 &&
      existing.some((p) => p.code === 'pepperoni' && Number(p.base_price) < 1000);

    const seeds: Partial<ProductEntity>[] = [
      // Pizzas (prices in UZS / сум)
      {
        code: 'pepperoni',
        category: 'pizza',
        name_en: 'Pepperoni',
        name_ru: 'Пепперони',
        name_uz: 'Pepperoni',
        description_en: 'Classic crispy pepperoni with rich tomato sauce and mozzarella.',
        description_ru: 'Классическая хрустящая пепперони с томатным соусом и моцареллой.',
        description_uz: 'Pomidor sousi va motsarella pishlog‘i bilan klassik pepperoni.',
        ingredients_en: 'Tomato sauce, mozzarella, pepperoni',
        ingredients_ru: 'Томатный соус, моцарелла, пепперони',
        ingredients_uz: 'Pomidor sousi, motsarella, pepperoni',
        base_price: 85000,
        price_small: 65000,
        price_medium: 85000,
        price_large: 105000,
        image_url: 'public/images/pepperoni.jpg',
        sort_order: 1,
      },
      {
        code: 'margherita',
        category: 'pizza',
        name_en: 'Margherita',
        name_ru: 'Маргарита',
        name_uz: 'Margarita',
        description_en: 'Traditional Italian pizza with fresh mozzarella and basil.',
        description_ru: 'Традиционная итальянская пицца со свежей моцареллой и базиликом.',
        description_uz: 'Yangi motsarella va rayhon bilan an’anaviy italyan pitsasi.',
        ingredients_en: 'Tomato sauce, fresh mozzarella, basil, olive oil',
        ingredients_ru: 'Томатный соус, свежая моцарелла, базилик, оливковое масло',
        ingredients_uz: 'Pomidor sousi, motsarella, rayhon, zaytun moyi',
        base_price: 75000,
        price_small: 55000,
        price_medium: 75000,
        price_large: 95000,
        image_url: 'public/images/margherita.jpg',
        sort_order: 2,
      },
      {
        code: 'four-cheese',
        category: 'pizza',
        name_en: 'Four Cheese',
        name_ru: 'Четыре сыра',
        name_uz: 'To‘rt pishloq',
        description_en: 'Creamy blend of mozzarella, cheddar, parmesan, and gorgonzola.',
        description_ru: 'Нежное сочетание моцареллы, чеддера, пармезана и горгонзолы.',
        description_uz: 'Motsarella, chedder, parmezan va gorgonzola pishloqlari uyg‘unligi.',
        ingredients_en: 'Cream sauce, mozzarella, cheddar, parmesan, gorgonzola',
        ingredients_ru: 'Сливочный соус, моцарелла, чеддер, пармезан, горгонзола',
        ingredients_uz: 'Qaymoqli sous, motsarella, chedder, parmezan, gorgonzola',
        base_price: 90000,
        price_small: 70000,
        price_medium: 90000,
        price_large: 110000,
        image_url: 'public/images/four-cheese.jpg',
        sort_order: 3,
      },
      {
        code: 'bbq-chicken',
        category: 'pizza',
        name_en: 'BBQ Chicken',
        name_ru: 'Барбекю с курицей',
        name_uz: 'BBQ Tovuqli',
        description_en: 'Grilled chicken breast, smoky BBQ sauce, red onions, and mozzarella.',
        description_ru: 'Куриное филе гриль, соус барбекю, красный лук и моцарелла.',
        description_uz: 'Grilda pishirilgan tovuq, BBQ sousi, qizil piyoz va motsarella.',
        ingredients_en: 'BBQ sauce, grilled chicken, red onion, mozzarella',
        ingredients_ru: 'Соус BBQ, курица гриль, красный лук, моцарелла',
        ingredients_uz: 'BBQ sousi, tovuq go‘shti, qizil piyoz, motsarella',
        base_price: 90000,
        price_small: 70000,
        price_medium: 90000,
        price_large: 115000,
        image_url: 'public/images/bbq-chicken.jpg',
        sort_order: 4,
      },
      {
        code: 'supreme',
        category: 'pizza',
        name_en: 'Supreme',
        name_ru: 'Суприм',
        name_uz: 'Suprim',
        description_en: 'Loaded with pepperoni, beef, bell peppers, mushrooms, and olives.',
        description_ru: 'Пепперони, говядина, болгарский перец, грибы и оливки.',
        description_uz: 'Pepperoni, mol go‘shti, bulg‘or qalampiri, qo‘ziqorin va zaytun.',
        ingredients_en: 'Tomato sauce, mozzarella, pepperoni, beef, mushrooms, olives, peppers',
        ingredients_ru: 'Томатный соус, моцарелла, пепперони, говядина, грибы, оливки, перец',
        ingredients_uz: 'Pomidor sousi, motsarella, pepperoni, mol go‘shti, qo‘ziqorin, zaytun',
        base_price: 95000,
        price_small: 75000,
        price_medium: 95000,
        price_large: 120000,
        image_url: 'public/images/supreme.jpg',
        sort_order: 5,
      },
      {
        code: 'double-pepperoni',
        category: 'pizza',
        name_en: 'Double Pepperoni',
        name_ru: 'Двойная пепперони',
        name_uz: 'Ikki hissa pepperoni',
        description_en: 'Twice as much pepperoni as the classic pizza.',
        description_ru: 'В два раза больше пепперони, чем в классической пицце.',
        description_uz: 'Klassik pitsaga qaraganda ikki baravar ko‘p pepperoni.',
        ingredients_en: 'Tomato sauce, mozzarella, double pepperoni, oregano',
        ingredients_ru: 'Томатный соус, моцарелла, двойная пепперони, орегано',
        ingredients_uz: 'Pomidor sousi, motsarella, ikki hissa pepperoni, oregano',
        base_price: 89000,
        price_small: 69000,
        price_medium: 89000,
        price_large: 109000,
        image_url: 'public/images/double-pepperoni.jpg',
        sort_order: 6,
      },
      {
        code: 'hawaiian',
        category: 'pizza',
        name_en: 'Hawaiian',
        name_ru: 'Гавайская',
        name_uz: 'Gavayi',
        description_en: 'Juicy chicken, sweet pineapple, and mozzarella.',
        description_ru: 'Сочная курица, ананас и моцарелла.',
        description_uz: 'Shirali tovuq go‘shti, ananas va motsarella.',
        ingredients_en: 'Tomato sauce, mozzarella, chicken, pineapple',
        ingredients_ru: 'Томатный соус, моцарелла, курица, ананас',
        ingredients_uz: 'Pomidor sousi, motsarella, tovuq, ananas',
        base_price: 85000,
        price_small: 65000,
        price_medium: 85000,
        price_large: 105000,
        image_url: 'public/images/hawaiian.jpg',
        sort_order: 7,
      },

      // Crusts
      {
        code: 'classic-crust',
        category: 'crust',
        name_en: 'Classic Crust',
        name_ru: 'Традиционное тесто',
        name_uz: 'An’anaviy xamir',
        base_price: 0,
        sort_order: 1,
      },
      {
        code: 'thin-crust',
        category: 'crust',
        name_en: 'Thin & Crispy',
        name_ru: 'Тонкое тесто',
        name_uz: 'Yupqa xamir',
        base_price: 0,
        sort_order: 2,
      },
      {
        code: 'cheese-crust',
        category: 'crust',
        name_en: 'Cheese-Stuffed Crust',
        name_ru: 'Сырный бортик',
        name_uz: 'Pishloqli cheti',
        base_price: 18000,
        sort_order: 3,
      },

      // Toppings (including extra-cheese)
      {
        code: 'extra-cheese',
        category: 'topping',
        name_en: 'Extra Cheese',
        name_ru: 'Дополнительный сыр',
        name_uz: 'Qo‘shimcha pishloq',
        base_price: 15000,
        sort_order: 1,
      },
      {
        code: 'mushrooms',
        category: 'topping',
        name_en: 'Mushrooms',
        name_ru: 'Грибы',
        name_uz: 'Qo‘ziqorin',
        base_price: 12000,
        sort_order: 2,
      },
      {
        code: 'jalapenos',
        category: 'topping',
        name_en: 'Jalapeños',
        name_ru: 'Халапеньо',
        name_uz: 'Xalapenyo',
        base_price: 10000,
        sort_order: 3,
      },
      {
        code: 'olives',
        category: 'topping',
        name_en: 'Black Olives',
        name_ru: 'Маслины',
        name_uz: 'Qora zaytun',
        base_price: 10000,
        sort_order: 4,
      },
      {
        code: 'extra-pepperoni',
        category: 'topping',
        name_en: 'Pepperoni',
        name_ru: 'Пепперони',
        name_uz: 'Pepperoni',
        base_price: 15000,
        sort_order: 5,
      },
      {
        code: 'chicken',
        category: 'topping',
        name_en: 'Chicken',
        name_ru: 'Курица',
        name_uz: 'Tovuq go‘shti',
        base_price: 15000,
        sort_order: 6,
      },

      // Drinks
      {
        code: 'coca-cola-1l',
        category: 'drink',
        name_en: 'Coca-Cola 1L',
        name_ru: 'Coca-Cola 1л',
        name_uz: 'Coca-Cola 1L',
        description_en: 'Chilled classic Coca-Cola 1 liter bottle.',
        description_ru: 'Охлаждённая классическая Coca-Cola 1 литр.',
        description_uz: 'Sovutilgan klassik Coca-Cola 1 litr.',
        base_price: 16000,
        sort_order: 1,
        image_url: 'public/images/coca-cola-1l.jpg',
      },
      {
        code: 'sprite-1l',
        category: 'drink',
        name_en: 'Sprite 1L',
        name_ru: 'Sprite 1л',
        name_uz: 'Sprite 1L',
        description_en: 'Refreshing lemon-lime Sprite 1 liter.',
        description_ru: 'Освежающий Sprite со вкусом лимона и лайма 1л.',
        description_uz: 'Limon-laym ta’mli salqin Sprite 1L.',
        base_price: 16000,
        sort_order: 2,
        image_url: 'public/images/sprite-1l.jpg',
      },
      {
        code: 'water-05l',
        category: 'drink',
        name_en: 'Still Water 0.5L',
        name_ru: 'Вода без газа 0.5л',
        name_uz: 'Gazsiz suv 0.5L',
        description_en: 'Pure still mineral water.',
        description_ru: 'Чистая негазированная вода.',
        description_uz: 'Toza gazsiz ichimlik suvi.',
        base_price: 6000,
        sort_order: 3,
        image_url: 'public/images/water-05l.jpg',
      },

      // Sides
      {
        code: 'garlic-bread',
        category: 'side',
        name_en: 'Garlic Bread',
        name_ru: 'Чесночный хлеб',
        name_uz: 'Sarimsoqli non',
        description_en: 'Warm oven-baked bread with garlic butter and herbs.',
        description_ru: 'Тёплый хлеб с чесночным маслом и зеленью.',
        description_uz: 'Sarimsoqli sariyog‘ va ko‘katlar bilan pishirilgan issiq non.',
        base_price: 25000,
        sort_order: 1,
        image_url: 'public/images/garlic-bread.jpg',
      },
      {
        code: 'chicken-wings',
        category: 'side',
        name_en: 'Chicken Wings (6 pcs)',
        name_ru: 'Куриные крылышки (6 шт)',
        name_uz: 'Tovuq qanotchalari (6 dona)',
        description_en: 'Crispy baked wings served with BBQ dip.',
        description_ru: 'Хрустящие запечённые крылышки с соусом BBQ.',
        description_uz: 'BBQ sousi bilan qarsildoq tovuq qanotchalari.',
        base_price: 45000,
        sort_order: 2,
        image_url: 'public/images/chicken-wings.jpg',
      },
      {
        code: 'french-fries',
        category: 'side',
        name_en: 'French Fries',
        name_ru: 'Картофель фри',
        name_uz: 'Kartoshka fri',
        description_en: 'Golden crispy potato fries.',
        description_ru: 'Золотистый хрустящий картофель фри.',
        description_uz: 'Oltinrang qarsildoq kartoshka fri.',
        base_price: 22000,
        sort_order: 3,
        image_url: 'public/images/french-fries.jpg',
      },

      // Desserts
      {
        code: 'cheesecake',
        category: 'dessert',
        name_en: 'Classic Cheesecake',
        name_ru: 'Чизкейк классический',
        name_uz: 'Klassik chizkeyk',
        description_en: 'Delicate creamy New York style cheesecake.',
        description_ru: 'Нежный сливочный чизкейк по классическому рецепту.',
        description_uz: 'Klassik retsept bo‘yicha mayin qaymoqli chizkeyk.',
        ingredients_en: 'Cream cheese, biscuit base, vanilla',
        ingredients_ru: 'Сливочный сыр, песочная основа, ваниль',
        ingredients_uz: 'Qaymoqli pishloq, pechenye asosi, vanil',
        base_price: 32000,
        sort_order: 1,
        image_url: 'public/images/cheesecake.jpg',
      },
      {
        code: 'chocolate-brownie',
        category: 'dessert',
        name_en: 'Chocolate Brownie',
        name_ru: 'Шоколадный брауни',
        name_uz: 'Shokoladli brauni',
        description_en: 'Rich warm chocolate brownie.',
        description_ru: 'Насыщенный тёплый шоколадный брауни.',
        description_uz: 'Issiq va mazali shokoladli brauni.',
        ingredients_en: 'Dark chocolate, butter, cocoa, flour',
        ingredients_ru: 'Тёмный шоколад, сливочное масло, какао',
        ingredients_uz: 'Qora shokolad, sariyog‘, kakao',
        base_price: 28000,
        sort_order: 2,
        image_url: 'public/images/chocolate-brownie.jpg',
      },

      // Promos
      {
        code: 'combo-duo',
        category: 'promo',
        name_en: 'Combo for Two',
        name_ru: 'Комбо на двоих',
        name_uz: 'Ikki kishilik kombo',
        description_en: 'Medium Pepperoni + French Fries + Coca-Cola 1L.',
        description_ru: 'Пепперони (M) + Картофель фри + Coca-Cola 1л по выгодной цене.',
        description_uz: 'Pepperoni (M) + Kartoshka fri + Coca-Cola 1L chegirmada.',
        ingredients_en: 'Pepperoni M, French Fries, Coca-Cola 1L',
        ingredients_ru: 'Пепперони M, Картофель фри, Coca-Cola 1л',
        ingredients_uz: 'Pepperoni M, Kartoshka fri, Coca-Cola 1L',
        base_price: 115000,
        sort_order: 1,
      },
      {
        code: 'family-set',
        category: 'promo',
        name_en: 'Family Set',
        name_ru: 'Семейный сет',
        name_uz: 'Oilaviy set',
        description_en: 'Large Supreme + Medium Margherita + Chicken Wings + Coca-Cola 1L.',
        description_ru: 'Суприм (L) + Маргарита (M) + Крылышки (6 шт) + Coca-Cola 1л.',
        description_uz: 'Suprim (L) + Margarita (M) + Qanotchalar + Coca-Cola 1L.',
        ingredients_en: 'Supreme L, Margherita M, Chicken Wings, Coca-Cola 1L',
        ingredients_ru: 'Суприм L, Маргарита M, Крылышки, Coca-Cola 1л',
        ingredients_uz: 'Suprim L, Margarita M, Qanotchalar, Coca-Cola 1L',
        base_price: 235000,
        sort_order: 2,
      },
    ];

    if (needsMigration) {
      for (const s of seeds) {
        const found = existing.find((e) => e.code === s.code);
        if (found) {
          found.base_price = s.base_price ?? 0;
          found.price_small = s.price_small ?? null;
          found.price_medium = s.price_medium ?? null;
          found.price_large = s.price_large ?? null;
          await this.productRepo.save(found);
        } else {
          await this.productRepo.save(this.productRepo.create(s));
        }
      }
      return;
    }

    if (existing.length > 0) {
      // Add any newly introduced products and backfill default image_url if missing
      const existingCodes = new Set(existing.map((e) => e.code));
      const missing = seeds.filter((s) => s.code && !existingCodes.has(s.code));
      if (missing.length > 0) {
        await this.productRepo.save(
          missing.map((s) => this.productRepo.create(s)),
        );
      }
      for (const s of seeds) {
        if (!s.image_url) continue;
        const found = existing.find((e) => e.code === s.code);
        if (found && !found.image_url) {
          found.image_url = s.image_url;
          await this.productRepo.save(found);
        }
      }
      return;
    }

    await this.productRepo.save(seeds.map((s) => this.productRepo.create(s)));
  }

  getLocalizedName(product: ProductEntity, lang: Language): string {
    if (lang === 'ru') return product.name_ru;
    if (lang === 'uz') return product.name_uz;
    return product.name_en;
  }

  getLocalizedDescription(product: ProductEntity, lang: Language): string {
    if (lang === 'ru') return product.description_ru;
    if (lang === 'uz') return product.description_uz;
    return product.description_en;
  }

  getLocalizedIngredients(product: ProductEntity, lang: Language): string {
    if (lang === 'ru') return product.ingredients_ru;
    if (lang === 'uz') return product.ingredients_uz;
    return product.ingredients_en;
  }

  async getByCategory(
    category: ProductCategory,
    onlyAvailable = true,
  ): Promise<ProductEntity[]> {
    const categories: ProductCategory[] =
      category === 'snack' || category === 'side'
        ? ['snack', 'side']
        : [category];
    const where: FindOptionsWhere<ProductEntity> = {
      category: In(categories),
    };
    if (onlyAvailable) where.is_available = true;
    return this.productRepo.find({
      where,
      order: { sort_order: 'ASC', name_en: 'ASC' },
    });
  }

  async getAllProducts(): Promise<ProductEntity[]> {
    return this.productRepo.find({
      order: { category: 'ASC', sort_order: 'ASC', name_en: 'ASC' },
    });
  }

  async findById(id: string): Promise<ProductEntity | null> {
    return this.productRepo.findOne({ where: { id } });
  }

  async findByCode(code: string): Promise<ProductEntity | null> {
    return this.productRepo.findOne({ where: { code } });
  }

  async toggleAvailability(id: string): Promise<ProductEntity | null> {
    const product = await this.findById(id);
    if (!product) return null;
    product.is_available = !product.is_available;
    return this.productRepo.save(product);
  }

  async updateImageFileId(
    id: string,
    fileId: string,
  ): Promise<ProductEntity | null> {
    const product = await this.findById(id);
    if (!product) return null;
    product.image_file_id = fileId;
    return this.productRepo.save(product);
  }

  async updateProductPrice(
    id: string,
    price: number,
  ): Promise<ProductEntity | null> {
    const product = await this.findById(id);
    if (!product) return null;
    if (product.category === 'pizza') {
      const diff = price - Number(product.base_price);
      product.base_price = price;
      if (product.price_medium != null) product.price_medium = price;
      if (product.price_small != null)
        product.price_small = Math.max(1000, Number(product.price_small) + diff);
      if (product.price_large != null)
        product.price_large = Math.max(1000, Number(product.price_large) + diff);
    } else {
      product.base_price = price;
    }
    return this.productRepo.save(product);
  }

  getPizzaSizePrice(product: ProductEntity, size: PizzaSize): number {
    if (size === 'small' && product.price_small != null) {
      return Number(product.price_small);
    }
    if (size === 'medium' && product.price_medium != null) {
      return Number(product.price_medium);
    }
    if (size === 'large' && product.price_large != null) {
      return Number(product.price_large);
    }
    return Number(product.base_price);
  }

  async calculatePizzaUnitPrice(
    product: ProductEntity,
    size: PizzaSize,
    crustId: string | undefined,
    extraCheese: boolean,
    toppingIds: string[],
    lang: Language,
  ): Promise<{ unitPrice: number; customizations: ItemCustomizations }> {
    let unitPrice = this.getPizzaSizePrice(product, size);
    const customizations: ItemCustomizations = {};

    if (crustId) {
      const crust = await this.findById(crustId);
      if (crust && crust.category === 'crust' && crust.is_available) {
        const crustPrice = Number(crust.base_price);
        unitPrice += crustPrice;
        customizations.crustId = crust.id;
        customizations.crustCode = crust.code;
        customizations.crustName = this.getLocalizedName(crust, lang);
        customizations.crustPrice = crustPrice;
      }
    }

    if (extraCheese) {
      const cheese = await this.findByCode('extra-cheese');
      if (cheese && cheese.is_available) {
        const cheesePrice = Number(cheese.base_price);
        unitPrice += cheesePrice;
        customizations.extraCheese = true;
        customizations.extraCheesePrice = cheesePrice;
      }
    }

    const toppings: ItemCustomizations['toppings'] = [];
    for (const tid of toppingIds) {
      const top = await this.findById(tid);
      if (
        top &&
        top.category === 'topping' &&
        top.code !== 'extra-cheese' &&
        top.is_available
      ) {
        const tPrice = Number(top.base_price);
        unitPrice += tPrice;
        toppings.push({
          id: top.id,
          code: top.code,
          name: this.getLocalizedName(top, lang),
          price: tPrice,
        });
      }
    }
    if (toppings.length > 0) {
      customizations.toppings = toppings;
    }

    return {
      unitPrice: Math.round(unitPrice * 100) / 100,
      customizations,
    };
  }

  async findByLocalizedName(
    text: string,
    onlyAvailable = true,
  ): Promise<ProductEntity | null> {
    const normalized = text.trim().toLowerCase();
    const all = await this.getAllProducts();
    return (
      all.find((p) => {
        if (onlyAvailable && !p.is_available) return false;
        if (p.category === 'topping' || p.category === 'crust') return false;
        return (
          p.name_ru.trim().toLowerCase() === normalized ||
          p.name_uz.trim().toLowerCase() === normalized ||
          p.name_en.trim().toLowerCase() === normalized
        );
      }) || null
    );
  }

  async getProductsWithoutPhoto(): Promise<ProductEntity[]> {
    const all = await this.getAllProducts();
    return all.filter((p) => {
      if (p.category === 'topping' || p.category === 'crust') return false;
      const hasFileId = Boolean(p.image_file_id);
      const hasValidUrl = Boolean(
        p.image_url &&
          (p.image_url.startsWith('http') || fs.existsSync(p.image_url)),
      );
      return !hasFileId && !hasValidUrl;
    });
  }

  async createProduct(dto: Partial<ProductEntity>): Promise<ProductEntity> {
    const code =
      dto.code?.trim() ||
      `prod-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const entity = this.productRepo.create({
      code,
      category: dto.category || 'pizza',
      name_en: dto.name_en || dto.name_ru || 'Product',
      name_ru: dto.name_ru || dto.name_en || 'Товар',
      name_uz: dto.name_uz || dto.name_ru || 'Mahsulot',
      description_en: dto.description_en || '',
      description_ru: dto.description_ru || '',
      description_uz: dto.description_uz || '',
      ingredients_en: dto.ingredients_en || '',
      ingredients_ru: dto.ingredients_ru || '',
      ingredients_uz: dto.ingredients_uz || '',
      base_price: Number(dto.base_price) || 0,
      price_small: dto.price_small != null ? Number(dto.price_small) : null,
      price_medium: dto.price_medium != null ? Number(dto.price_medium) : null,
      price_large: dto.price_large != null ? Number(dto.price_large) : null,
      image_file_id: dto.image_file_id || null,
      image_url: dto.image_url || null,
      is_available: dto.is_available ?? true,
      sort_order: dto.sort_order ?? 50,
    });
    return this.productRepo.save(entity);
  }

  async updateProduct(
    id: string,
    dto: Partial<ProductEntity>,
  ): Promise<ProductEntity | null> {
    const prod = await this.findById(id);
    if (!prod) return null;
    if (dto.category !== undefined) prod.category = dto.category;
    if (dto.name_en !== undefined) prod.name_en = dto.name_en;
    if (dto.name_ru !== undefined) prod.name_ru = dto.name_ru;
    if (dto.name_uz !== undefined) prod.name_uz = dto.name_uz;
    if (dto.description_en !== undefined)
      prod.description_en = dto.description_en;
    if (dto.description_ru !== undefined)
      prod.description_ru = dto.description_ru;
    if (dto.description_uz !== undefined)
      prod.description_uz = dto.description_uz;
    if (dto.ingredients_en !== undefined)
      prod.ingredients_en = dto.ingredients_en;
    if (dto.ingredients_ru !== undefined)
      prod.ingredients_ru = dto.ingredients_ru;
    if (dto.ingredients_uz !== undefined)
      prod.ingredients_uz = dto.ingredients_uz;
    if (dto.base_price !== undefined) prod.base_price = Number(dto.base_price);
    if (dto.price_small !== undefined)
      prod.price_small =
        dto.price_small != null ? Number(dto.price_small) : null;
    if (dto.price_medium !== undefined)
      prod.price_medium =
        dto.price_medium != null ? Number(dto.price_medium) : null;
    if (dto.price_large !== undefined)
      prod.price_large =
        dto.price_large != null ? Number(dto.price_large) : null;
    if (dto.image_file_id !== undefined) prod.image_file_id = dto.image_file_id;
    if (dto.image_url !== undefined) prod.image_url = dto.image_url;
    if (dto.is_available !== undefined) prod.is_available = dto.is_available;
    return this.productRepo.save(prod);
  }

  async deleteProduct(id: string): Promise<boolean> {
    const res = await this.productRepo.delete({ id });
    return (res.affected ?? 0) > 0;
  }
}
