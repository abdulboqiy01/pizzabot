import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TelegramService } from './telegram.service';
import { WebAppController } from '../webapp/webapp.controller';
import { AdminApiController } from '../webapp/admin-api.controller';
import { ProductEntity } from '../../core/entity/product.entity';
import { OrderEntity } from '../../core/entity/order.entity';
import { OrderItemEntity } from '../../core/entity/order-item.entity';
import { CartItemEntity } from '../../core/entity/cart-item.entity';
import { CustomerProfileEntity } from '../../core/entity/customer-profile.entity';
import { ConversationSessionEntity } from '../../core/entity/conversation-session.entity';
import { BranchEntity } from '../../core/entity/branch.entity';
import { MenuService } from '../../modules/menu/menu.service';
import { CartService } from '../../modules/cart/cart.service';
import { OrderService } from '../../modules/order/order.service';
import { CustomerService } from '../../modules/customer/customer.service';
import { AiService } from '../../modules/ai/ai.service';
import { BranchService } from '../../modules/branch/branch.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProductEntity,
      OrderEntity,
      OrderItemEntity,
      CartItemEntity,
      CustomerProfileEntity,
      ConversationSessionEntity,
      BranchEntity,
    ]),
  ],
  controllers: [WebAppController, AdminApiController],
  providers: [
    TelegramService,
    MenuService,
    CartService,
    OrderService,
    CustomerService,
    AiService,
    BranchService,
  ],
})
export class TelegramModule {}
