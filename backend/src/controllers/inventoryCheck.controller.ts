import { Body, Controller, Get, Param, Post, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InventoryCheckService } from '../services/inventoryCheck.service';
import { AuthenticatedRequest } from '../types/interfaces';
import { ok } from '../utils/response';

@ApiTags('inventory-checks')
@ApiBearerAuth()
@Controller('inventory-checks')
export class InventoryCheckController {
  constructor(private readonly service: InventoryCheckService) {}

  @Get()
  async list() {
    return ok(await this.service.list());
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return ok(await this.service.findOne(id));
  }

  @Post()
  async create(@Body() body: Record<string, unknown>, @Req() req: AuthenticatedRequest) {
    return ok(await this.service.create(body, req.user), '盘点记录已创建');
  }

  @Post(':id/submit')
  async submitForApproval(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return ok(await this.service.submitForApproval(id, req.user), '已提交审批');
  }

  @Post(':id/approve')
  async approve(@Param('id') id: string, @Body() body: { remark?: string }, @Req() req: AuthenticatedRequest) {
    return ok(await this.service.approve(id, req.user, body?.remark), '审批通过，库存已调整');
  }

  @Post(':id/reject')
  async reject(@Param('id') id: string, @Body() body: { remark?: string }, @Req() req: AuthenticatedRequest) {
    return ok(await this.service.reject(id, req.user, body?.remark), '已驳回审批');
  }

  @Put(':checkId/items/:itemId/reason')
  async updateItemReason(
    @Param('checkId') checkId: string,
    @Param('itemId') itemId: string,
    @Body() body: { reason: string },
    @Req() req: AuthenticatedRequest,
  ) {
    return ok(await this.service.updateItemReason(checkId, itemId, body.reason, req.user), '盈亏原因已更新');
  }
}
