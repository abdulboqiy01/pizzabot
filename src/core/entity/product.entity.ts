import { Column, Entity } from 'typeorm';
import { BaseEntity } from './base.entity';
import { decimalTransformer, type ProductCategory } from '../../common/types';

@Entity('products')
export class ProductEntity extends BaseEntity {
  @Column({ unique: true })
  code: string;

  @Column({ type: 'varchar', length: 32 })
  category: ProductCategory;

  @Column()
  name_en: string;

  @Column()
  name_ru: string;

  @Column()
  name_uz: string;

  @Column({ type: 'text', default: '' })
  description_en: string;

  @Column({ type: 'text', default: '' })
  description_ru: string;

  @Column({ type: 'text', default: '' })
  description_uz: string;

  @Column({ type: 'text', default: '' })
  ingredients_en: string;

  @Column({ type: 'text', default: '' })
  ingredients_ru: string;

  @Column({ type: 'text', default: '' })
  ingredients_uz: string;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  base_price: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: decimalTransformer,
  })
  price_small: number | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: decimalTransformer,
  })
  price_medium: number | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: decimalTransformer,
  })
  price_large: number | null;

  @Column({ default: true })
  is_available: boolean;

  @Column({ type: 'text', nullable: true })
  image_file_id: string | null;

  @Column({ type: 'text', nullable: true })
  image_url: string | null;

  @Column({ type: 'int', default: 0 })
  sort_order: number;
}
