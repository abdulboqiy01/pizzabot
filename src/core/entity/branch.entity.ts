import { Column, Entity } from 'typeorm';
import { BaseEntity } from './base.entity';

@Entity('branches')
export class BranchEntity extends BaseEntity {
  @Column({ unique: true })
  code: string;

  @Column()
  name_en: string;

  @Column()
  name_ru: string;

  @Column()
  name_uz: string;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column({ type: 'double precision', nullable: true })
  latitude: number | null;

  @Column({ type: 'double precision', nullable: true })
  longitude: number | null;

  @Column({ default: true })
  is_active: boolean;
}
