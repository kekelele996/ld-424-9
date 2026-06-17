import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InventoryCheck } from '../models/inventoryCheck.entity';
import { InventoryCheckItem } from '../models/inventoryCheckItem.entity';
import { InventoryCheckStatus, ItemType } from '../types/enums';
import { AuthUser } from '../types/interfaces';
import { AuditService } from './audit.service';
import { ReagentService } from './reagent.service';
import { ConsumableService } from './consumable.service';

@Injectable()
export class InventoryCheckService {
  constructor(
    @InjectRepository(InventoryCheck) private readonly repo: Repository<InventoryCheck>,
    @InjectRepository(InventoryCheckItem) private readonly itemRepo: Repository<InventoryCheckItem>,
    private readonly audit: AuditService,
    private readonly reagentService: ReagentService,
    private readonly consumableService: ConsumableService,
  ) {}

  list() {
    return this.repo.find({ relations: ['items'], order: { checkDate: 'DESC' } });
  }

  async findOne(id: string) {
    const check = await this.repo.findOne({ where: { id }, relations: ['items'] });
    if (!check) throw new NotFoundException('盘点记录不存在');
    return check;
  }

  async create(payload: Partial<InventoryCheck> & { items?: Partial<InventoryCheckItem>[] }, user: AuthUser) {
    const check = await this.repo.save(this.repo.create({ ...payload, checkerId: payload.checkerId ?? user.id }));
    const items = await this.itemRepo.save((payload.items ?? []).map((item) => this.itemRepo.create({ ...item, inventoryCheck: check })));
    const hasDiscrepancy = items.some((item) => Number(item.difference) !== 0);
    check.items = items;
    check.status = hasDiscrepancy ? InventoryCheckStatus.Discrepancy : payload.status ?? InventoryCheckStatus.Completed;
    const saved = await this.repo.save(check);
    await this.audit.record(user, 'CREATE_INVENTORY_CHECK', 'inventoryCheck', { id: saved.id, status: saved.status });
    return saved;
  }

  async submitForApproval(id: string, user: AuthUser) {
    const check = await this.findOne(id);
    if (check.status !== InventoryCheckStatus.Discrepancy && check.status !== InventoryCheckStatus.InProgress && check.status !== InventoryCheckStatus.Completed) {
      throw new BadRequestException('当前状态不允许提交审批');
    }
    check.status = InventoryCheckStatus.PendingApproval;
    const saved = await this.repo.save(check);
    await this.audit.record(user, 'SUBMIT_INVENTORY_CHECK_FOR_APPROVAL', 'inventoryCheck', { id: saved.id });
    return saved;
  }

  async approve(id: string, user: AuthUser, remark?: string) {
    const check = await this.findOne(id);
    if (check.status !== InventoryCheckStatus.PendingApproval) {
      throw new BadRequestException('当前状态不允许审批');
    }

    for (const item of check.items) {
      if (Number(item.difference) !== 0 && !item.profitLossRecorded) {
        const delta = Number(item.difference);
        if (item.itemType === ItemType.Reagent) {
          await this.reagentService.adjustStock(item.itemId, delta, user, 'INVENTORY_CHECK_ADJUST');
        } else if (item.itemType === ItemType.Consumable) {
          await this.consumableService.adjustStock(item.itemId, delta, user, 'INVENTORY_CHECK_ADJUST');
        }
        item.profitLossRecorded = true;
        await this.itemRepo.save(item);
      }
    }

    check.status = InventoryCheckStatus.Approved;
    check.approverId = user.id;
    check.approvalDate = new Date();
    check.approvalRemark = remark;
    const saved = await this.repo.save(check);
    await this.audit.record(user, 'APPROVE_INVENTORY_CHECK', 'inventoryCheck', {
      id: saved.id,
      remark,
      adjustedItems: check.items.filter((i) => Number(i.difference) !== 0).length,
    });
    return saved;
  }

  async reject(id: string, user: AuthUser, remark?: string) {
    const check = await this.findOne(id);
    if (check.status !== InventoryCheckStatus.PendingApproval) {
      throw new BadRequestException('当前状态不允许审批');
    }
    check.status = InventoryCheckStatus.Rejected;
    check.approverId = user.id;
    check.approvalDate = new Date();
    check.approvalRemark = remark;
    const saved = await this.repo.save(check);
    await this.audit.record(user, 'REJECT_INVENTORY_CHECK', 'inventoryCheck', { id: saved.id, remark });
    return saved;
  }

  async updateItemReason(checkId: string, itemId: string, reason: string, user: AuthUser) {
    const check = await this.findOne(checkId);
    if (check.status === InventoryCheckStatus.Approved) {
      throw new BadRequestException('已审批通过的盘点不允许修改盈亏原因');
    }
    const item = check.items.find((i) => i.id === itemId);
    if (!item) throw new NotFoundException('盘点明细不存在');
    item.reason = reason;
    const saved = await this.itemRepo.save(item);
    await this.audit.record(user, 'UPDATE_INVENTORY_CHECK_ITEM_REASON', 'inventoryCheckItem', {
      checkId,
      itemId,
      reason,
    });
    return saved;
  }
}
