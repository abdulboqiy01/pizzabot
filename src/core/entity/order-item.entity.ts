import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from './base.entity';
import {
  decimalTransformer,
  type ItemCustomizations,
  type PizzaSize,
} from '../../common/types';
import { OrderEntity } from './order.entity';

@Entity('order_items')
export class OrderItemEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  order_id: string;

  @ManyToOne(() => OrderEntity, (order) => order.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: OrderEntity;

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
