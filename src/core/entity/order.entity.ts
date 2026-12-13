import { Column, Entity, OneToMany } from 'typeorm';
import { BaseEntity } from './base.entity';
import {
  decimalTransformer,
  type DeliveryType,
  type OrderStatus,
} from '../../common/types';
import { OrderItemEntity } from './order-item.entity';

@Entity('orders')
export class OrderEntity extends BaseEntity {
  @Column({ unique: true })
  order_number: string;

  @Column({ type: 'varchar', length: 64 })
  chat_id: string;

  @Column({ type: 'varchar', length: 64 })
  user_id: string;

  @Column({ type: 'varchar', length: 128, nullable: true })
  customer_name: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  customer_phone: string | null;

  @Column({ type: 'varchar', length: 32, default: 'Pending' })
  status: OrderStatus;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  total_price: number;

  @Column({ type: 'varchar', length: 16, default: 'delivery' })
  delivery_type: DeliveryType;

  @Column({ type: 'text', nullable: true })
  delivery_address: string | null;

  @Column({ type: 'double precision', nullable: true })
  latitude: number | null;

  @Column({ type: 'double precision', nullable: true })
  longitude: number | null;

  @Column({ type: 'uuid', nullable: true })
  branch_id: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  branch_name: string | null;

  @OneToMany(() => OrderItemEntity, (item) => item.order, {
    cascade: true,
    eager: true,
  })
  items: OrderItemEntity[];
}
