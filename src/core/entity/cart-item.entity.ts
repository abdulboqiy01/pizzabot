import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import {
  decimalTransformer,
  type ItemCustomizations,
  type PizzaSize,
} from '../../common/types';

@Entity('cart_items')
@Index(['chat_id', 'user_id'])
export class CartItemEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 64 })
  chat_id: string;

  @Column({ type: 'varchar', length: 64 })
  user_id: string;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column()
  product_name: string;

  @Column({ type: 'varchar', length: 16, nullable: true })
  size: PizzaSize | null;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  unit_price: number;

  @Column({ type: 'jsonb', default: {} })
  customizations: ItemCustomizations;
}
