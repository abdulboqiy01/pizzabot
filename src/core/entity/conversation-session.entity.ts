import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { ConversationTurn, DraftPizzaState } from '../../common/types';

@Entity('conversation_sessions')
@Index(['chat_id', 'user_id'], { unique: true })
export class ConversationSessionEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 64 })
  chat_id: string;

  @Column({ type: 'varchar', length: 64 })
  user_id: string;

  @Column({ type: 'jsonb', nullable: true })
  draft_item: DraftPizzaState | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  awaiting_field: string | null;

  @Column({ type: 'jsonb', default: [] })
  history: ConversationTurn[];
}

