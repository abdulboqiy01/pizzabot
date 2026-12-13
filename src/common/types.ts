export type Language = 'en' | 'ru' | 'uz';

export type ProductCategory =
  | 'pizza'
  | 'snack'
  | 'drink'
  | 'dessert'
  | 'promo'
  | 'side'
  | 'topping'
  | 'crust';

export type PizzaSize = 'small' | 'medium' | 'large';

export const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Preparing',
  'Ready',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type DeliveryType = 'delivery' | 'pickup';

export interface ToppingSelection {
  id: string;
  code: string;
  name: string;
  price: number;
}

export interface ItemCustomizations {
  crustId?: string;
  crustCode?: string;
  crustName?: string;
  crustPrice?: number;
  extraCheese?: boolean;
  extraCheesePrice?: number;
  toppings?: ToppingSelection[];
}

export interface DraftPizzaState {
  productId?: string;
  size?: PizzaSize;
  crustId?: string;
  extraCheese?: boolean;
  toppingIds?: string[];
  quantity?: number;
  photoMessageId?: number;
}

export interface ConversationTurn {
  role: 'user' | 'model';
  text: string;
}

export const decimalTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | number | null | undefined): number =>
    value === null || value === undefined ? 0 : Number(value),
};

