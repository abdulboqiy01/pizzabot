import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { KeepAliveService } from './keep-alive.service';
import { TelegramModule } from './telegram/telegram.module';
import { config } from '../config';
import { ProductEntity } from '../core/entity/product.entity';
import { OrderEntity } from '../core/entity/order.entity';
import { OrderItemEntity } from '../core/entity/order-item.entity';
import { CartItemEntity } from '../core/entity/cart-item.entity';
import { CustomerProfileEntity } from '../core/entity/customer-profile.entity';
import { ConversationSessionEntity } from '../core/entity/conversation-session.entity';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: config.DATABASE_URL,
      ssl: config.DATABASE_URL.includes('sslmode=require')
        ? { rejectUnauthorized: false }
        : false,
      entities: [
        ProductEntity,
        OrderEntity,
        OrderItemEntity,
        CartItemEntity,
        CustomerProfileEntity,
        ConversationSessionEntity,
      ],
      synchronize: true,
    }),
    TelegramModule,
  ],
  controllers: [AppController],
  providers: [KeepAliveService],
})
export class AppModule {}
