import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import type { DeliveryType, Language, PizzaSize } from '../../common/types';

@Entity('customer_profiles')
@Index(['chat_id', 'user_id'], { unique: true })
export class CustomerProfileEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 64 })
  chat_id: string;

  @Column({ type: 'varchar', length: 64 })
  user_id: string;

  @Column({ type: 'varchar', length: 8, default: 'en' })
  language: Language;

  @Column({ default: false })
  language_selected: boolean;

  @Column({ type: 'varchar', length: 128, nullable: true })
  username: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  full_name: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  phone_number: string | null;

  @Column({ type: 'varchar', length: 256, nullable: true })
  password_hash: string | null;

  @Column({ default: false })
  registration_completed: boolean;

  @Column({ type: 'timestamp', nullable: true })
  last_activity: Date | null;

  @Column({ type: 'uuid', nullable: true })
  favorite_pizza_id: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  favorite_pizza_name: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  preferred_size: PizzaSize | null;

  @Column({ type: 'jsonb', default: [] })
  favorite_toppings: string[];

  @Column({ type: 'uuid', nullable: true })
  preferred_drink_id: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  preferred_drink_name: string | null;

  @Column({ type: 'varchar', length: 16, nullable: true })
  delivery_type: DeliveryType | null;

  @Column({ type: 'text', nullable: true })
  delivery_address: string | null;

  @Column({ type: 'double precision', nullable: true })
  latitude: number | null;

  @Column({ type: 'double precision', nullable: true })
  longitude: number | null;

  @Column({ type: 'uuid', nullable: true })
  branch_id: string | null;
}
