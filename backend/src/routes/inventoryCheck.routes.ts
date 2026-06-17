import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from '../models/auditLog.entity';
import { InventoryCheck } from '../models/inventoryCheck.entity';
import { InventoryCheckItem } from '../models/inventoryCheckItem.entity';
import { Reagent } from '../models/reagent.entity';
import { Consumable } from '../models/consumable.entity';
import { InventoryCheckController } from '../controllers/inventoryCheck.controller';
import { AuditService } from '../services/audit.service';
import { InventoryCheckService } from '../services/inventoryCheck.service';
import { ReagentService } from '../services/reagent.service';
import { ConsumableService } from '../services/consumable.service';
import { AlertService } from '../services/alert.service';

@Module({
  imports: [TypeOrmModule.forFeature([InventoryCheck, InventoryCheckItem, AuditLog, Reagent, Consumable])],
  controllers: [InventoryCheckController],
  providers: [InventoryCheckService, AuditService, ReagentService, ConsumableService, AlertService],
})
export class InventoryCheckRoutesModule {}
