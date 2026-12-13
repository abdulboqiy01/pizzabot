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
    cart: '🛒 Cart',
    orders: '📦 My Orders',
    favorites: '👤 My Profile',
    delivery: '📍 Delivery',
    help: '📞 Contacts',
  },
  ru: {
    menu: '🍕 Меню',
    cart: '🛒 Корзина',
    orders: '📦 Мои заказы',
    favorites: '👤 Мой профиль',
    delivery: '📍 Доставка',
    help: '📞 Контакты',
  },
  uz: {
    menu: '🍕 Menyu',
    cart: '🛒 Savatcha',
    orders: '📦 Buyurtmalarim',
    favorites: '👤 Mening profilim',
    delivery: '📍 Yetkazib berish',
    help: '📞 Kontaktlar',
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

export const BELLISSIMO_KB: Record<
  Language,
  {
    menu: string;
    orders: string;
    branches: string;
    feedback: string;
    settings: string;
    delivery: string;
    pickup: string;
    chooseBranch: string;
    cart: string;
    back: string;
    catPizza: string;
    catSnack: string;
    catDrink: string;
    catDessert: string;
    catPromo: string;
    prevPage: string;
    nextPage: string;
    changeLocation: string;
  }
> = {
  ru: {
    menu: '🍕 Меню',
    orders: '📖 Мои заказы',
    branches: '🍕 Наши филиалы',
    feedback: '☎️ Отзыв',
    settings: '⚙️ Настройки',
    delivery: '🚙 Доставка',
    pickup: '🙋‍♂️ Самовывоз',
    chooseBranch: '📍 Выбрать филиал',
    cart: '🛒 Корзина',
    back: '⬅️ Назад',
    catPizza: '🍕 Пицца',
    catSnack: '🍟 Закуски',
    catDrink: '🥤 Напитки',
    catDessert: '🍰 Десерты',
    catPromo: '🔥 Акции',
    prevPage: '⬅️ Пред.',
    nextPage: '➡️ След.',
    changeLocation: '📍 Изменить геопозицию',
  },
  uz: {
    menu: '🍕 Menyu',
    orders: '📖 Buyurtmalarim',
    branches: '🍕 Filiallarimiz',
    feedback: '☎️ Fikr bildirish',
    settings: '⚙️ Sozlamalar',
    delivery: '🚙 Yetkazib berish',
    pickup: '🙋‍♂️ Olib ketish',
    chooseBranch: '📍 Filialni tanlash',
    cart: '🛒 Savatcha',
    back: '⬅️ Orqaga',
    catPizza: '🍕 Pitsa',
    catSnack: '🍟 Gazaklar',
    catDrink: '🥤 Ichimliklar',
    catDessert: '🍰 Desertlar',
    catPromo: '🔥 Aksiyalar',
    prevPage: '⬅️ Oldingi',
    nextPage: '➡️ Keyingi',
    changeLocation: '📍 Joylashuvni o‘zgartirish',
  },
  en: {
    menu: '🍕 Menu',
    orders: '📖 My Orders',
    branches: '🍕 Our Branches',
    feedback: '☎️ Feedback',
    settings: '⚙️ Settings',
    delivery: '🚙 Delivery',
    pickup: '🙋‍♂️ Pickup',
    chooseBranch: '📍 Choose Branch',
    cart: '🛒 Cart',
    back: '⬅️ Back',
    catPizza: '🍕 Pizza',
    catSnack: '🍟 Snacks',
    catDrink: '🥤 Drinks',
    catDessert: '🍰 Desserts',
    catPromo: '🔥 Promos',
    prevPage: '⬅️ Prev',
    nextPage: '➡️ Next',
    changeLocation: '📍 Change Location',
  },
};

export type BellissimoAction = keyof (typeof BELLISSIMO_KB)['ru'];

export function matchBellissimoAction(text: string): BellissimoAction | null {
  const normalized = text.trim();
  for (const lang of ['ru', 'uz', 'en'] as Language[]) {
    const map = BELLISSIMO_KB[lang];
    for (const key of Object.keys(map) as BellissimoAction[]) {
      if (map[key] === normalized) return key;
    }
  }
  return null;
}

export function sizeLabel(size: PizzaSize, lang: Language): string {
  const map: Record<Language, Record<PizzaSize, string>> = {
    en: { small: 'S', medium: 'M', large: 'L' },
    ru: { small: 'S', medium: 'M', large: 'L' },
    uz: { small: 'S', medium: 'M', large: 'L' },
  };
  return map[lang][size];
}

export function statusLabel(status: OrderStatus, lang: Language): string {
  const map: Record<Language, Record<OrderStatus, string>> = {
    en: {
      Pending: '🆕 New Order',
      Confirmed: '✅ Accepted',
      Preparing: '👨‍🍳 Preparing',
      Ready: '📦 Ready',
      'Out for Delivery': '🚗 Out for Delivery',
      Delivered: '✅ Completed',
      Cancelled: '❌ Cancelled',
    },
    ru: {
      Pending: '🆕 Новый заказ',
      Confirmed: '✅ Принят',
      Preparing: '👨‍🍳 Готовится',
      Ready: '📦 Заказ готов',
      'Out for Delivery': '🚗 В пути',
      Delivered: '✅ Завершён',
      Cancelled: '❌ Отменён',
    },
    uz: {
      Pending: '🆕 Yangi buyurtma',
      Confirmed: '✅ Qabul qilindi',
      Preparing: '👨‍🍳 Tayyorlanmoqda',
      Ready: '📦 Buyurtma tayyor',
      'Out for Delivery': '🚗 Yo‘lda',
      Delivered: '✅ Yakunlandi',
      Cancelled: '❌ Bekor qilindi',
    },
  };
  return map[lang][status] ?? status;
}

export const MULTI_LANG_PROMPT =
  'Tilni tanlang:\nВыберите язык:\nChoose the language:';

export const TEXTS: Record<
  Language,
  {
    langUpdated: string;
    askName: string;
    invalidName: string;
    askPhone: string;
    shareContactBtn: string;
    wrongContactOwner: string;
    invalidPhone: string;
    askDeliveryMethod: string;
    deliveryBtn: string;
    pickupBtn: string;
    askLocation: string;
    sendLocationBtn: string;
    needLocationMsg: string;
    locationSaved: string;
    chooseBranch: string;
    branchSelected: (branchName: string) => string;
    mainMenuTitle: string;
    menuBtn: string;
    cartBtn: string;
    ordersBtn: string;
    profileBtn: string;
    contactsBtn: string;
    categoriesTitle: string;
    catPizza: string;
    catSnack: string;
    catDrink: string;
    catDessert: string;
    catPromo: string;
    choosePizzaTitle: string;
    chooseItemTitle: string;
    noProducts: string;
    doughLabel: string;
    doughHeader: string;
    ingredientsHeader: string;
    ingredientsLabel: string;
    priceLabel: string;
    addToCartBtn: string;
    addedToCart: string;
    cartTitle: string;
    cartEmpty: string;
    continueShoppingBtn: string;
    clearCartBtn: string;
    checkoutBtn: string;
    total: string;
    sizeWord: string;
    qtyWord: string;
    costWord: string;
    orderSummaryTitle: string;
    nameWord: string;
    phoneWord: string;
    methodWord: string;
    locationWord: string;
    branchWord: string;
    itemsWord: string;
    confirmOrderBtn: string;
    editOrderBtn: string;
    cancelOrderActionBtn: string;
    orderConfirmed: (orderNumber: string) => string;
    orderCancelledAction: string;
    noOrders: string;
    ordersTitle: string;
    cancelOrderBtn: string;
    orderCancelledByUser: (orderNumber: string) => string;
    cannotCancelOrder: string;
    profileTitle: string;
    telegramIdLabel: string;
    usernameLabel: string;
    languageLabel: string;
    regDateLabel: string;
    editNameBtn: string;
    editPhoneBtn: string;
    editDeliveryBtn: string;
    changeLangBtn: string;
    deleteMyDataBtn: string;
    dataDeleted: string;
    nameUpdated: string;
    phoneUpdated: string;
    contactsText: string;
    deliveryWord: string;
    pickupWord: string;
    notSet: string;
    backBtn: string;
    adminDenied: string;
    statusUpdatedNotify: (orderNumber: string, statusText: string) => string;
    help: string;
  }
> = {
  en: {
    langUpdated: '✅ Language set to English.',
    askName: '🇬🇧 What is your name?',
    invalidName: '⚠️ Please enter your name (at least 2 characters).',
    askPhone: '🇬🇧 Please share your phone number.',
    shareContactBtn: '📱 Share phone number',
    wrongContactOwner: '⚠️ Please share your own Telegram contact using the button below.',
    invalidPhone: '⚠️ Please tap the "📱 Share phone number" button below.',
    askDeliveryMethod: '🇬🇧 Pick up your order yourself 🙋‍♂️ or choose delivery 🚙',
    deliveryBtn: '🚙 Delivery',
    pickupBtn: '🙋‍♂️ Pickup',
    askLocation: '📍 Send your current location so we can deliver your order.',
    sendLocationBtn: '📍 Send location',
    needLocationMsg: '⚠️ Please tap the "📍 Send location" button below to share your location.',
    locationSaved: '✅ Location successfully received!\n\n🚙 Delivery method: Delivery.',
    chooseBranch: '🏪 Choose the branch where you want to pick up your order.',
    branchSelected: (name) =>
      `✅ You selected a branch!\n\n🏪 ${name}\n\nDelivery method: Pickup.`,
    mainMenuTitle: '🍕 Welcome to PizzaUz!\n\nChoose a section:',
    menuBtn: '🍕 Menu',
    cartBtn: '🛒 Cart',
    ordersBtn: '📦 My Orders',
    profileBtn: '👤 My Profile',
    contactsBtn: '📞 Contacts',
    categoriesTitle: '🍕 *PizzaUz Menu*\nChoose a category:',
    catPizza: '🍕 Pizzas',
    catSnack: '🍟 Snacks',
    catDrink: '🥤 Drinks',
    catDessert: '🍰 Desserts',
    catPromo: '🔥 Promos',
    choosePizzaTitle: '🍕 Choose a pizza:',
    chooseItemTitle: '🍽 Choose an item:',
    noProducts: 'There are no items in this category yet.',
    doughLabel: 'Dough type',
    doughHeader: '⬇️ Dough type ⬇️',
    ingredientsHeader: '⬇️ Choose toppings ⬇️',
    ingredientsLabel: 'Ingredients',
    priceLabel: 'Price',
    addToCartBtn: '🛒 Add to Cart',
    addedToCart: '✅ Added to cart!',
    cartTitle: '🛒 *Your Cart*',
    cartEmpty: '🛒 Your cart is empty.',
    continueShoppingBtn: '➕ Continue Shopping',
    clearCartBtn: '🗑 Clear Cart',
    checkoutBtn: '✅ Place Order',
    total: 'Total',
    sizeWord: 'Size',
    qtyWord: 'Quantity',
    costWord: 'Price',
    orderSummaryTitle: '📦 *Your order in PizzaUz*',
    nameWord: 'Name',
    phoneWord: 'Phone',
    methodWord: 'Delivery method',
    locationWord: 'Location',
    branchWord: 'Branch',
    itemsWord: 'Items',
    confirmOrderBtn: '✅ Confirm Order',
    editOrderBtn: '✏️ Edit Order',
    cancelOrderActionBtn: '❌ Cancel Order',
    orderConfirmed: (num) =>
      `🎉 *Order #${num} confirmed!*\nStatus: 🆕 New Order\nWe will notify you when the status changes.`,
    orderCancelledAction: '❌ Order cancelled. Your items remain in the cart.',
    noOrders: '📦 You have no orders yet.',
    ordersTitle: '📦 *My Orders*',
    cancelOrderBtn: '❌ Cancel Order',
    orderCancelledByUser: (num) => `❌ Order #${num} has been cancelled.`,
    cannotCancelOrder: '⚠️ Only new orders can be cancelled.',
    profileTitle: '👤 *My Profile*',
    telegramIdLabel: 'Telegram ID',
    usernameLabel: 'Username',
    languageLabel: 'Language',
    regDateLabel: 'Registration date',
    editNameBtn: '✏️ Change Name',
    editPhoneBtn: '📱 Change Phone',
    editDeliveryBtn: '🚙 Change Delivery / Pickup',
    changeLangBtn: '🌐 Change Language',
    deleteMyDataBtn: '🗑 Delete My Data',
    dataDeleted: '✅ Your personal data has been deleted. Send /start to register again.',
    nameUpdated: '✅ Name updated!',
    phoneUpdated: '✅ Phone number updated!',
    contactsText:
      '📞 *PizzaUz Contacts*\n\n🍕 Online ordering 24/7 via this bot.\n🏪 Main Branch — open daily!\n💬 You can also type your order naturally to our AI assistant.',
    deliveryWord: 'Delivery',
    pickupWord: 'Pickup',
    notSet: 'Not set',
    backBtn: '⬅️ Back',
    adminDenied: '⛔ Access denied. Administrators only.',
    statusUpdatedNotify: (num, st) =>
      `🔔 *Order #${num} Update*\nNew status: ${st}`,
    help: 'Use /start to open the main menu.',
  },
  ru: {
    langUpdated: '✅ Язык переключён на русский.',
    askName: '🇷🇺 Как вас зовут?',
    invalidName: '⚠️ Пожалуйста, введите ваше имя (минимум 2 символа).',
    askPhone: '🇷🇺 Пожалуйста, поделитесь своим номером телефона.',
    shareContactBtn: '📱 Поделиться номером телефона',
    wrongContactOwner: '⚠️ Пожалуйста, отправьте свой собственный контакт Telegram.',
    invalidPhone: '⚠️ Пожалуйста, нажмите кнопку «📱 Поделиться номером телефона» ниже.',
    askDeliveryMethod: '🇷🇺 Заберите свой заказ самостоятельно 🙋‍♂️ или выберите доставку 🚙',
    deliveryBtn: '🚙 Доставка',
    pickupBtn: '🙋‍♂️ Самовывоз',
    askLocation: '📍 Отправьте свою текущую геопозицию, чтобы мы могли доставить вам заказ.',
    sendLocationBtn: '📍 Отправить геопозицию',
    needLocationMsg: '⚠️ Пожалуйста, нажмите кнопку «📍 Отправить геопозицию» ниже.',
    locationSaved: '✅ Геопозиция успешно получена!\n\n🚙 Способ получения: Доставка.',
    chooseBranch: '🏪 Выберите филиал, в котором хотите забрать заказ.',
    branchSelected: (name) =>
      `✅ Вы выбрали филиал!\n\n🏪 ${name}\n\nСпособ получения: Самовывоз.`,
    mainMenuTitle: '🍕 Добро пожаловать в PizzaUz!\n\nВыберите нужный раздел:',
    menuBtn: '🍕 Меню',
    cartBtn: '🛒 Корзина',
    ordersBtn: '📦 Мои заказы',
    profileBtn: '👤 Мой профиль',
    contactsBtn: '📞 Контакты',
    categoriesTitle: '🍕 *Меню PizzaUz*\nВыберите категорию:',
    catPizza: '🍕 Пиццы',
    catSnack: '🍟 Закуски',
    catDrink: '🥤 Напитки',
    catDessert: '🍰 Десерты',
    catPromo: '🔥 Акции',
    choosePizzaTitle: '🍕 Выберите пиццу:',
    chooseItemTitle: '🍽 Выберите товар:',
    noProducts: 'В этой категории пока нет товаров.',
    doughLabel: 'Тип теста',
    doughHeader: '⬇️ Тип теста ⬇️',
    ingredientsHeader: '⬇️ Выберите ингредиенты ⬇️',
    ingredientsLabel: 'Состав',
    priceLabel: 'Цена',
    addToCartBtn: '🛒 Добавить в корзину',
    addedToCart: '✅ Добавлено в корзину!',
    cartTitle: '🛒 *Ваша корзина*',
    cartEmpty: '🛒 Ваша корзина пуста.',
    continueShoppingBtn: '➕ Продолжить покупки',
    clearCartBtn: '🗑 Очистить корзину',
    checkoutBtn: '✅ Оформить заказ',
    total: 'Итого',
    sizeWord: 'Размер',
    qtyWord: 'Количество',
    costWord: 'Стоимость',
    orderSummaryTitle: '📦 *Ваш заказ в PizzaUz*',
    nameWord: 'Имя',
    phoneWord: 'Телефон',
    methodWord: 'Способ получения',
    locationWord: 'Геопозиция',
    branchWord: 'Филиал',
    itemsWord: 'Товары',
    confirmOrderBtn: '✅ Подтвердить заказ',
    editOrderBtn: '✏️ Изменить заказ',
    cancelOrderActionBtn: '❌ Отменить заказ',
    orderConfirmed: (num) =>
      `🎉 *Заказ #${num} оформлен!*\nСтатус: 🆕 Новый заказ\nМы сообщим вам при изменении статуса.`,
    orderCancelledAction: '❌ Оформление отменено. Товары остались в корзине.',
    noOrders: '📦 У вас пока нет заказов.',
    ordersTitle: '📦 *Мои заказы*',
    cancelOrderBtn: '❌ Отменить заказ',
    orderCancelledByUser: (num) => `❌ Заказ #${num} отменён.`,
    cannotCancelOrder: '⚠️ Можно отменить только новый заказ.',
    profileTitle: '👤 *Мой профиль*',
    telegramIdLabel: 'Telegram ID',
    usernameLabel: 'Username',
    languageLabel: 'Язык',
    regDateLabel: 'Дата регистрации',
    editNameBtn: '✏️ Изменить имя',
    editPhoneBtn: '📱 Изменить телефон',
    editDeliveryBtn: '🚙 Изменить доставку / самовывоз',
    changeLangBtn: '🌐 Сменить язык',
    deleteMyDataBtn: '🗑 Удалить мои данные',
    dataDeleted: '✅ Ваши данные удалены. Нажмите /start для новой регистрации.',
    nameUpdated: '✅ Имя обновлено!',
    phoneUpdated: '✅ Номер телефона обновлён!',
    contactsText:
      '📞 *Контакты PizzaUz*\n\n🍕 Онлайн-заказ 24/7 прямо в этом боте.\n🏪 Главный филиал — ждём вас каждый день!\n💬 Также вы можете написать заказ обычным текстом AI-помощнику.',
    deliveryWord: 'Доставка',
    pickupWord: 'Самовывоз',
    notSet: 'Не указано',
    backBtn: '⬅️ Назад',
    adminDenied: '⛔ Доступ запрещён. Команда только для администраторов.',
    statusUpdatedNotify: (num, st) =>
      `🔔 *Обновление заказа #${num}*\nНовый статус: ${st}`,
    help: 'Нажмите /start для перехода в главное меню.',
  },
  uz: {
    langUpdated: '✅ Til o‘zbek tiliga o‘zgartirildi.',
    askName: '🇺🇿 Ismingiz nima?',
    invalidName: '⚠️ Iltimos, ismingizni kiriting (kamida 2 ta belgi).',
    askPhone: '🇺🇿 Iltimos, telefon raqamingizni yuboring.',
    shareContactBtn: '📱 Telefon raqamni yuborish',
    wrongContactOwner: '⚠️ Iltimos, o‘zingizning Telegram kontaktingizni yuboring.',
    invalidPhone: '⚠️ Iltimos, quyidagi «📱 Telefon raqamni yuborish» tugmasini bosing.',
    askDeliveryMethod: '🇺🇿 Buyurtmangizni o‘zingiz olib keting 🙋‍♂️ yoki yetkazib berishni tanlang 🚙',
    deliveryBtn: '🚙 Yetkazib berish',
    pickupBtn: '🙋‍♂️ Olib ketish',
    askLocation: '📍 Buyurtmani yetkazib berishimiz uchun joriy joylashuvingizni yuboring.',
    sendLocationBtn: '📍 Joylashuvni yuborish',
    needLocationMsg: '⚠️ Iltimos, quyidagi «📍 Joylashuvni yuborish» tugmasini bosing.',
    locationSaved: '✅ Joylashuv muvaffaqiyatli qabul qilindi!\n\n🚙 Olish usuli: Yetkazib berish.',
    chooseBranch: '🏪 Buyurtmani olib ketmoqchi bo‘lgan filialni tanlang.',
    branchSelected: (name) =>
      `✅ Filial tanlandi!\n\n🏪 ${name}\n\nOlish usuli: Olib ketish.`,
    mainMenuTitle: '🍕 PizzaUz’ga xush kelibsiz!\n\nKerakli bo‘limni tanlang:',
    menuBtn: '🍕 Menyu',
    cartBtn: '🛒 Savatcha',
    ordersBtn: '📦 Buyurtmalarim',
    profileBtn: '👤 Mening profilim',
    contactsBtn: '📞 Kontaktlar',
    categoriesTitle: '🍕 *PizzaUz Menyusi*\nBo‘limni tanlang:',
    catPizza: '🍕 Pitsalar',
    catSnack: '🍟 Gazaklar',
    catDrink: '🥤 Ichimliklar',
    catDessert: '🍰 Desertlar',
    catPromo: '🔥 Aksiyalar',
    choosePizzaTitle: '🍕 Pitsani tanlang:',
    chooseItemTitle: '🍽 Mahsulotni tanlang:',
    noProducts: 'Bu bo‘limda hozircha mahsulotlar yo‘q.',
    doughLabel: 'Xamir turi',
    doughHeader: '⬇️ Xamir turi ⬇️',
    ingredientsHeader: '⬇️ Masalliqlarni tanlang ⬇️',
    ingredientsLabel: 'Tarkibi',
    priceLabel: 'Narxi',
    addToCartBtn: '🛒 Savatchaga qo‘shish',
    addedToCart: '✅ Savatchaga qo‘shildi!',
    cartTitle: '🛒 *Savatchangiz*',
    cartEmpty: '🛒 Savatchangiz bo‘sh.',
    continueShoppingBtn: '➕ Xaridni davom ettirish',
    clearCartBtn: '🗑 Savatchani tozalash',
    checkoutBtn: '✅ Buyurtma berish',
    total: 'Jami',
    sizeWord: 'O‘lcham',
    qtyWord: 'Miqdor',
    costWord: 'Narxi',
    orderSummaryTitle: '📦 *PizzaUz’dagi buyurtmangiz*',
    nameWord: 'Ism',
    phoneWord: 'Telefon',
    methodWord: 'Olish usuli',
    locationWord: 'Joylashuv',
    branchWord: 'Filial',
    itemsWord: 'Mahsulotlar',
    confirmOrderBtn: '✅ Buyurtmani tasdiqlash',
    editOrderBtn: '✏️ Tahrirlash',
    cancelOrderActionBtn: '❌ Bekor qilish',
    orderConfirmed: (num) =>
      `🎉 *#${num} buyurtma qabul qilindi!*\nHolat: 🆕 Yangi buyurtma\nHolat o‘zgarganda sizga xabar beramiz.`,
    orderCancelledAction: '❌ Buyurtma bekor qilindi. Mahsulotlar savatchada qoldi.',
    noOrders: '📦 Sizda hali buyurtmalar yo‘q.',
    ordersTitle: '📦 *Buyurtmalarim*',
    cancelOrderBtn: '❌ Buyurtmani bekor qilish',
    orderCancelledByUser: (num) => `❌ #${num} buyurtma bekor qilindi.`,
    cannotCancelOrder: '⚠️ Faqat yangi buyurtmani bekor qilish mumkin.',
    profileTitle: '👤 *Mening profilim*',
    telegramIdLabel: 'Telegram ID',
    usernameLabel: 'Username',
    languageLabel: 'Til',
    regDateLabel: 'Ro‘yxatdan o‘tgan sana',
    editNameBtn: '✏️ Ismni o‘zgartirish',
    editPhoneBtn: '📱 Raqamni o‘zgartirish',
    editDeliveryBtn: '🚙 Yetkazib berish / Olib ketish',
    changeLangBtn: '🌐 Tilni o‘zgartirish',
    deleteMyDataBtn: '🗑 Ma’lumotlarni o‘chirish',
    dataDeleted: '✅ Ma’lumotlaringiz o‘chirildi. Qayta ro‘yxatdan o‘tish uchun /start bosing.',
    nameUpdated: '✅ Ism yangilandi!',
    phoneUpdated: '✅ Telefon raqami yangilandi!',
    contactsText:
      '📞 *PizzaUz Kontaktlari*\n\n🍕 Ushbu bot orqali 24/7 onlayn buyurtma.\n🏪 Asosiy filial — har kuni xizmatingizdamiz!\n💬 Shuningdek, AI-yordamchiga oddiy matn bilan ham buyurtma berishingiz mumkin.',
    deliveryWord: 'Yetkazib berish',
    pickupWord: 'Olib ketish',
    notSet: 'Ko‘rsatilmagan',
    backBtn: '⬅️ Orqaga',
    adminDenied: '⛔ Ruxsat yo‘q. Faqat administratorlar uchun.',
    statusUpdatedNotify: (num, st) =>
      `🔔 *#${num} buyurtma yangilandi*\nYangi holat: ${st}`,
    help: 'Asosiy menyu uchun /start bosing.',
  },
};
