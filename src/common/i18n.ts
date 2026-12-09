import { Language, OrderStatus, PizzaSize } from './types';

export function formatPrice(amount: number, lang: Language = 'ru'): string {
  const rounded = Math.round(Number(amount) || 0);
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  if (lang === 'ru') return `${formatted} сум`;
  if (lang === 'uz') return `${formatted} so'm`;
  return `${formatted} UZS`;
}

export const KEYBOARD_LABELS: Record<
  Language,
  {
    menu: string;
    cart: string;
    orders: string;
    favorites: string;
    delivery: string;
    help: string;
  }
> = {
  en: {
    menu: '🍕 Menu',
    cart: '🛒 My Cart',
    orders: '📦 My Orders',
    favorites: '⭐ Favorites',
    delivery: '📍 Delivery',
    help: '❓ Help',
  },
  ru: {
    menu: '🍕 Меню',
    cart: '🛒 Корзина',
    orders: '📦 Мои заказы',
    favorites: '⭐ Избранное',
    delivery: '📍 Доставка',
    help: '❓ Помощь',
  },
  uz: {
    menu: '🍕 Menyu',
    cart: '🛒 Savatcha',
    orders: '📦 Buyurtmalarim',
    favorites: '⭐ Sevimlilar',
    delivery: '📍 Yetkazib berish',
    help: '❓ Yordam',
  },
};

export function matchKeyboardAction(
  text: string,
): 'menu' | 'cart' | 'orders' | 'favorites' | 'delivery' | 'help' | null {
  const normalized = text.trim();
  for (const lang of ['en', 'ru', 'uz'] as Language[]) {
    const labels = KEYBOARD_LABELS[lang];
    if (normalized === labels.menu) return 'menu';
    if (normalized === labels.cart) return 'cart';
    if (normalized === labels.orders) return 'orders';
    if (normalized === labels.favorites) return 'favorites';
    if (normalized === labels.delivery) return 'delivery';
    if (normalized === labels.help) return 'help';
  }
  return null;
}

export function sizeLabel(size: PizzaSize, lang: Language): string {
  const map: Record<Language, Record<PizzaSize, string>> = {
    en: { small: 'Small', medium: 'Medium', large: 'Large' },
    ru: { small: 'Маленькая', medium: 'Средняя', large: 'Большая' },
    uz: { small: 'Kichik', medium: "O'rta", large: 'Katta' },
  };
  return map[lang][size];
}

export function statusLabel(status: OrderStatus, lang: Language): string {
  const map: Record<Language, Record<OrderStatus, string>> = {
    en: {
      Pending: '⏳ Pending',
      Confirmed: '✅ Confirmed',
      Preparing: '👨‍🍳 Preparing',
      Ready: '🍕 Ready',
      'Out for Delivery': '🚗 Out for Delivery',
      Delivered: '🎉 Delivered',
      Cancelled: '❌ Cancelled',
    },
    ru: {
      Pending: '⏳ Ожидает',
      Confirmed: '✅ Подтверждён',
      Preparing: '👨‍🍳 Готовится',
      Ready: '🍕 Готов',
      'Out for Delivery': '🚗 В пути',
      Delivered: '🎉 Доставлен',
      Cancelled: '❌ Отменён',
    },
    uz: {
      Pending: '⏳ Kutilmoqda',
      Confirmed: '✅ Tasdiqlandi',
      Preparing: '👨‍🍳 Tayyorlanmoqda',
      Ready: '🍕 Tayyor',
      'Out for Delivery': '🚗 Yo‘lda',
      Delivered: '🎉 Yetkazildi',
      Cancelled: '❌ Bekor qilindi',
    },
  };
  return map[lang][status] ?? status;
}

export const TEXTS: Record<
  Language,
  {
    welcome: string;
    chooseLang: string;
    langUpdated: string;
    help: string;
    menuTitle: string;
    tabPizzas: string;
    tabDrinks: string;
    tabSides: string;
    noProducts: string;
    chooseSize: string;
    chooseCrust: string;
    chooseToppings: string;
    extraCheeseBtn: (active: boolean, price: number) => string;
    chooseQty: string;
    addToCartBtn: string;
    addedToCart: string;
    cartEmpty: string;
    cartTitle: string;
    total: string;
    checkoutBtn: string;
    clearCartBtn: string;
    removeBtn: string;
    addMoreBtn: string;
    orderSummaryTitle: string;
    confirmOrderBtn: string;
    editOrderBtn: string;
    cancelBtn: string;
    orderConfirmed: (orderNumber: string) => string;
    orderCancelledAction: string;
    noOrders: string;
    ordersTitle: string;
    cancelOrderBtn: string;
    orderCancelledByUser: (orderNumber: string) => string;
    cannotCancelOrder: string;
    deliveryTitle: string;
    deliveryDeliveryBtn: string;
    deliveryPickupBtn: string;
    setAddressBtn: string;
    askAddress: string;
    sendLocationBtn: string;
    locationNotRecognized: string;
    addressSaved: (addr: string) => string;
    pickupSaved: string;
    favoritesTitle: string;
    noFavorites: string;
    orderUsualBtn: string;
    deleteMyDataBtn: string;
    dataDeleted: string;
    ingredientsLabel: string;
    extraCheeseLabel: string;
    crustLabel: string;
    toppingsLabel: string;
    deliveryTypeLabel: string;
    deliveryAddressLabel: string;
    deliveryWord: string;
    pickupWord: string;
    notSet: string;
    backBtn: string;
    nextBtn: string;
    adminDenied: string;
    statusUpdatedNotify: (orderNumber: string, statusText: string) => string;
    askFullName: string;
    askPhone: string;
    shareContactBtn: string;
    invalidPhone: string;
    profileSaved: (fullName: string, phone: string) => string;
  }
> = {
  en: {
    welcome:
      '🍕 Welcome to our AI Pizza Ordering Assistant!\n\nYou can order naturally by typing what you want (e.g. "I want a large Pepperoni with extra cheese") or use the buttons below.',
    chooseLang: '🌐 Choose your language:',
    langUpdated: '✅ Language set to English.',
    help:
      '❓ *How to order:*\n' +
      '• Tap *🍕 Menu* to browse pizzas, drinks & sides.\n' +
      '• Or just write to me naturally, e.g. _"I want 2 large Margherita pizzas and a Cola"_.\n' +
      '• Tap *🛒 My Cart* to review, edit, or confirm your order.\n' +
      '• Tap *📦 My Orders* or send /order to track your orders.\n' +
      '• Tap *⭐ Favorites* to reorder your usual or delete your saved data.\n' +
      '• Use /lang to switch language (EN / RU / UZ).',
    menuTitle: '🍕 *Our Menu*\nSelect a category or item:',
    tabPizzas: '🍕 Pizzas',
    tabDrinks: '🥤 Drinks',
    tabSides: '🍟 Sides',
    noProducts: 'No items available in this category right now.',
    chooseSize: '📏 Choose pizza size:',
    chooseCrust: '🥖 Choose crust type:',
    chooseToppings: '🧀 Extra cheese & toppings (tap to toggle, then Next):',
    extraCheeseBtn: (active, price) =>
      `${active ? '✅' : '➕'} Extra Cheese (+${formatPrice(price, 'en')})`,
    chooseQty: '🔢 Select quantity:',
    addToCartBtn: '🛒 Add to Cart',
    addedToCart: '✅ Added to your cart!',
    cartEmpty: '🛒 Your cart is empty. Tap *🍕 Menu* or tell me what pizza you would like!',
    cartTitle: '🛒 *Your Cart*',
    total: 'Total',
    checkoutBtn: '✅ Review & Confirm Order',
    clearCartBtn: '🗑 Clear Cart',
    removeBtn: '❌ Remove',
    addMoreBtn: '➕ Add More',
    orderSummaryTitle: '🍕 *YOUR ORDER*',
    confirmOrderBtn: '✅ Confirm Order',
    editOrderBtn: '✏️ Edit Order',
    cancelBtn: '❌ Cancel',
    orderConfirmed: (num) =>
      `🎉 *Order ${num} placed!*\nStatus: ⏳ Pending\nWe will notify you when the restaurant updates your order. Track anytime with /order.`,
    orderCancelledAction: '❌ Order confirmation cancelled. Your items are still in your cart.',
    noOrders: '📦 You have no orders yet.',
    ordersTitle: '📦 *Your Orders*',
    cancelOrderBtn: '❌ Cancel Order',
    orderCancelledByUser: (num) => `❌ Order ${num} has been cancelled.`,
    cannotCancelOrder: '⚠️ Only Pending orders can be cancelled.',
    deliveryTitle: '📍 *Delivery Preferences*',
    deliveryDeliveryBtn: '🚗 Delivery',
    deliveryPickupBtn: '🏪 Pickup',
    setAddressBtn: '✏️ Set / Change Address',
    askAddress: '📍 Type your delivery address or send your location:',
    sendLocationBtn: '📍 Send location',
    locationNotRecognized:
      'I received your location, but could not determine the address. Please type your address.',
    addressSaved: (addr) => `✅ Delivery address saved: ${addr}`,
    pickupSaved: '✅ Delivery preference set to Pickup.',
    favoritesTitle: '⭐ *Your Saved Preferences*',
    noFavorites:
      'You have no saved favorite pizza yet. Once you place an order, I will remember your preferences!',
    orderUsualBtn: '🍕 Order My Usual',
    deleteMyDataBtn: '🗑 Delete My Personal Data',
    dataDeleted: '✅ All your saved personal preferences, address, and chat history have been deleted.',
    ingredientsLabel: 'Ingredients',
    extraCheeseLabel: 'Extra Cheese',
    crustLabel: 'Crust',
    toppingsLabel: 'Toppings',
    deliveryTypeLabel: 'Method',
    deliveryAddressLabel: 'Address',
    deliveryWord: 'Delivery',
    pickupWord: 'Pickup',
    notSet: 'Not set',
    backBtn: '⬅️ Back',
    nextBtn: '➡️ Next',
    adminDenied: '⛔ Access denied. This command is for restaurant administrators only.',
    statusUpdatedNotify: (num, st) =>
      `🔔 *Order ${num} Update*\nNew status: ${st}`,
    askFullName: '👤 Please enter your *First and Last Name*:',
    askPhone:
      '📱 Great! Now please enter your *phone number* or tap the button below to share your Telegram contact:',
    shareContactBtn: '📱 Share Contact',
    invalidPhone:
      '⚠️ Please enter a valid phone number (e.g. +998901234567) or use the Share Contact button.',
    profileSaved: (fullName, phone) =>
      `✅ Thank you, *${fullName}*!\nYour phone (${phone}) is saved. You can now order pizza using the menu below or by typing naturally!`,
  },
  ru: {
    welcome:
      '🍕 Добро пожаловать в наш AI-помощник для заказа пиццы!\n\nВы можете писать в свободной форме (например: «Хочу большую Пепперони с двойным сыром») или пользоваться кнопками ниже.',
    chooseLang: '🌐 Выберите язык:',
    langUpdated: '✅ Язык переключён на русский.',
    help:
      '❓ *Как сделать заказ:*\n' +
      '• Нажмите *🍕 Меню*, чтобы выбрать пиццу, напитки и закуски.\n' +
      '• Или просто напишите: _«Хочу 2 большие Маргариты и Колу»_.\n' +
      '• Нажмите *🛒 Корзина*, чтобы проверить или подтвердить заказ.\n' +
      '• Нажмите *📦 Мои заказы* или отправьте /order для отслеживания.\n' +
      '• В *⭐ Избранное* можно повторить любимый заказ или удалить личные данные.\n' +
      '• Команда /lang — смена языка (EN / RU / UZ).',
    menuTitle: '🍕 *Наше меню*\nВыберите категорию или блюдо:',
    tabPizzas: '🍕 Пиццы',
    tabDrinks: '🥤 Напитки',
    tabSides: '🍟 Закуски',
    noProducts: 'В этой категории сейчас нет доступных позиций.',
    chooseSize: '📏 Выберите размер пиццы:',
    chooseCrust: '🥖 Выберите тесто:',
    chooseToppings: '🧀 Доп. сыр и начинки (нажмите для выбора, затем Далее):',
    extraCheeseBtn: (active, price) =>
      `${active ? '✅' : '➕'} Доп. сыр (+${formatPrice(price, 'ru')})`,
    chooseQty: '🔢 Выберите количество:',
    addToCartBtn: '🛒 Добавить в корзину',
    addedToCart: '✅ Добавлено в корзину!',
    cartEmpty: '🛒 Ваша корзина пуста. Нажмите *🍕 Меню* или напишите, какую пиццу вы хотите!',
    cartTitle: '🛒 *Ваша корзина*',
    total: 'Итого',
    checkoutBtn: '✅ Оформить заказ',
    clearCartBtn: '🗑 Очистить корзину',
    removeBtn: '❌ Удалить',
    addMoreBtn: '➕ Добавить ещё',
    orderSummaryTitle: '🍕 *ВАШ ЗАКАЗ*',
    confirmOrderBtn: '✅ Подтвердить заказ',
    editOrderBtn: '✏️ Изменить заказ',
    cancelBtn: '❌ Отмена',
    orderConfirmed: (num) =>
      `🎉 *Заказ ${num} оформлен!*\nСтатус: ⏳ Ожидает\nМы сообщим вам при изменении статуса. Проверить статус: /order.`,
    orderCancelledAction: '❌ Подтверждение отменено. Товары остались в корзине.',
    noOrders: '📦 У вас пока нет заказов.',
    ordersTitle: '📦 *Ваши заказы*',
    cancelOrderBtn: '❌ Отменить заказ',
    orderCancelledByUser: (num) => `❌ Заказ ${num} отменён.`,
    cannotCancelOrder: '⚠️ Можно отменить только заказ в статусе «Ожидает».',
    deliveryTitle: '📍 *Настройки доставки*',
    deliveryDeliveryBtn: '🚗 Доставка',
    deliveryPickupBtn: '🏪 Самовывоз',
    setAddressBtn: '✏️ Указать / изменить адрес',
    askAddress: '📍 Напишите адрес доставки или отправьте геопозицию:',
    sendLocationBtn: '📍 Отправить геопозицию',
    locationNotRecognized:
      'Я получил геопозицию, но не смог определить адрес. Отправьте адрес текстом.',
    addressSaved: (addr) => `✅ Адрес доставки сохранён: ${addr}`,
    pickupSaved: '✅ Выбран самовывоз.',
    favoritesTitle: '⭐ *Ваши предпочтения*',
    noFavorites:
      'У вас пока нет сохранённой любимой пиццы. После первого заказа я запомню ваши предпочтения!',
    orderUsualBtn: '🍕 Заказать как обычно',
    deleteMyDataBtn: '🗑 Удалить мои данные',
    dataDeleted: '✅ Все ваши сохранённые предпочтения, адрес и история переписки удалены.',
    ingredientsLabel: 'Состав',
    extraCheeseLabel: 'Доп. сыр',
    crustLabel: 'Тесто',
    toppingsLabel: 'Добавки',
    deliveryTypeLabel: 'Способ',
    deliveryAddressLabel: 'Адрес',
    deliveryWord: 'Доставка',
    pickupWord: 'Самовывоз',
    notSet: 'Не указан',
    backBtn: '⬅️ Назад',
    nextBtn: '➡️ Далее',
    adminDenied: '⛔ Доступ запрещён. Команда только для администраторов.',
    statusUpdatedNotify: (num, st) =>
      `🔔 *Обновление заказа ${num}*\nНовый статус: ${st}`,
    askFullName: '👤 Пожалуйста, введите ваши *Имя и Фамилию*:',
    askPhone:
      '📱 Отлично! Теперь введите ваш *номер телефона* или нажмите кнопку ниже, чтобы поделиться контактом Telegram:',
    shareContactBtn: '📱 Поделиться контактом',
    invalidPhone:
      '⚠️ Пожалуйста, введите корректный номер телефона (например, +998901234567) или нажмите кнопку «Поделиться контактом».',
    profileSaved: (fullName, phone) =>
      `✅ Спасибо, *${fullName}*!\nВаш номер (${phone}) сохранён. Теперь вы можете заказать пиццу через меню ниже или просто написав мне!`,
  },
  uz: {
    welcome:
      '🍕 AI Pitsa buyurtma yordamchisiga xush kelibsiz!\n\nTabiiy tilda yozishingiz mumkin (masalan: "Katta Pepperoni va qo‘shimcha pishloq xohlayman") yoki quyidagi tugmalardan foydalaning.',
    chooseLang: '🌐 Tilni tanlang:',
    langUpdated: '✅ Til o‘zbek tiliga o‘zgartirildi.',
    help:
      '❓ *Buyurtma berish tartibi:*\n' +
      '• Pitsa, ichimlik va gazaklarni ko‘rish uchun *🍕 Menyu* tugmasini bosing.\n' +
      '• Yoki shunchaki yozing: _"2 ta katta Margarita va Kola buyurtma qilmoqchiman"_.\n' +
      '• Buyurtmani ko‘rish va tasdiqlash uchun *🛒 Savatcha* tugmasini bosing.\n' +
      '• Holatni bilish uchun *📦 Buyurtmalarim* yoki /order buyrug‘idan foydalaning.\n' +
      '• *⭐ Sevimlilar* bo‘limida odatiy buyurtmani qaytarish yoki ma’lumotlarni o‘chirish mumkin.\n' +
      '• Tilni almashtirish: /lang (EN / RU / UZ).',
    menuTitle: '🍕 *Menyumiz*\nBo‘lim yoki mahsulotni tanlang:',
    tabPizzas: '🍕 Pitsalar',
    tabDrinks: '🥤 Ichimliklar',
    tabSides: '🍟 Gazaklar',
    noProducts: 'Hozircha bu bo‘limda mahsulot yo‘q.',
    chooseSize: '📏 Pitsa o‘lchamini tanlang:',
    chooseCrust: '🥖 Xamir turini tanlang:',
    chooseToppings: '🧀 Qo‘shimcha pishloq va masalliqlar (tanlang, so‘ng Keyingi):',
    extraCheeseBtn: (active, price) =>
      `${active ? '✅' : '➕'} Qo‘shimcha pishloq (+${formatPrice(price, 'uz')})`,
    chooseQty: '🔢 Miqdorini tanlang:',
    addToCartBtn: '🛒 Savatchaga qo‘shish',
    addedToCart: '✅ Savatchaga qo‘shildi!',
    cartEmpty: '🛒 Savatchangiz bo‘sh. *🍕 Menyu* ni bosing yoki qaysi pitsani xohlashingizni yozing!',
    cartTitle: '🛒 *Savatchangiz*',
    total: 'Jami',
    checkoutBtn: '✅ Buyurtmani tasdiqlash',
    clearCartBtn: '🗑 Savatchani tozalash',
    removeBtn: '❌ O‘chirish',
    addMoreBtn: '➕ Yana qo‘shish',
    orderSummaryTitle: '🍕 *SIZNING BUYURTMANGIZ*',
    confirmOrderBtn: '✅ Buyurtmani tasdiqlash',
    editOrderBtn: '✏️ Tahrirlash',
    cancelBtn: '❌ Bekor qilish',
    orderConfirmed: (num) =>
      `🎉 *${num} buyurtma qabul qilindi!*\nHolat: ⏳ Kutilmoqda\nRestoran holatni yangilaganda xabar beramiz. Tekshirish: /order.`,
    orderCancelledAction: '❌ Tasdiqlash bekor qilindi. Mahsulotlar savatchada saqlandi.',
    noOrders: '📦 Sizda hali buyurtmalar yo‘q.',
    ordersTitle: '📦 *Buyurtmalaringiz*',
    cancelOrderBtn: '❌ Buyurtmani bekor qilish',
    orderCancelledByUser: (num) => `❌ ${num} buyurtma bekor qilindi.`,
    cannotCancelOrder: '⚠️ Faqat "Kutilmoqda" holatidagi buyurtmani bekor qilish mumkin.',
    deliveryTitle: '📍 *Yetkazib berish sozlamalari*',
    deliveryDeliveryBtn: '🚗 Yetkazib berish',
    deliveryPickupBtn: '🏪 Olib ketish',
    setAddressBtn: '✏️ Manzilni kiritish / o‘zgartirish',
    askAddress:
      '📍 Yetkazib berish manzilini yozing yoki geolokatsiyangizni yuboring:',
    sendLocationBtn: '📍 Geolokatsiya yuborish',
    locationNotRecognized:
      'Geolokatsiya qabul qilindi, lekin manzilni aniqlab bo‘lmadi. Manzilni matn bilan yuboring.',
    addressSaved: (addr) => `✅ Yetkazib berish manzili saqlandi: ${addr}`,
    pickupSaved: '✅ Olib ketish tanlandi.',
    favoritesTitle: '⭐ *Saqlangan afzalliklaringiz*',
    noFavorites:
      'Hali sevimli pitsangiz saqlanmagan. Buyurtma berganingizdan so‘ng afzalliklaringizni eslab qolaman!',
    orderUsualBtn: '🍕 Odatiy buyurtmani berish',
    deleteMyDataBtn: '🗑 Shaxsiy ma’lumotlarimni o‘chirish',
    dataDeleted: '✅ Barcha saqlangan afzalliklaringiz, manzil va suhbat tarixi o‘chirildi.',
    ingredientsLabel: 'Tarkibi',
    extraCheeseLabel: 'Qo‘shimcha pishloq',
    crustLabel: 'Xamir',
    toppingsLabel: 'Qo‘shimchalar',
    deliveryTypeLabel: 'Usul',
    deliveryAddressLabel: 'Manzil',
    deliveryWord: 'Yetkazib berish',
    pickupWord: 'Olib ketish',
    notSet: 'Ko‘rsatilmagan',
    backBtn: '⬅️ Orqaga',
    nextBtn: '➡️ Keyingi',
    adminDenied: '⛔ Ruxsat yo‘q. Bu buyruq faqat administratorlar uchun.',
    statusUpdatedNotify: (num, st) =>
      `🔔 *${num} buyurtma yangilandi*\nYangi holat: ${st}`,
    askFullName: '👤 Iltimos, *Ism va Familiyangizni* kiriting:',
    askPhone:
      '📱 Ajoyib! Endi *telefon raqamingizni* yozing yoki Telegram kontaktingizni ulashish uchun quyidagi tugmani bosing:',
    shareContactBtn: '📱 Kontaktni ulashish',
    invalidPhone:
      '⚠️ Iltimos, to‘g‘ri telefon raqamini kiriting (masalan, +998901234567) yoki «Kontaktni ulashish» tugmasini bosing.',
    profileSaved: (fullName, phone) =>
      `✅ Rahmat, *${fullName}*!\nRaqamingiz (${phone}) saqlandi. Endi menyu orqali yoki tabiiy tilda yozib pitsa buyurtma qilishingiz mumkin!`,
  },
};

