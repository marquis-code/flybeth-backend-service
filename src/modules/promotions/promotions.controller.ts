import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { PromotionsService } from "./promotions.service";
import { Public } from "../../common/decorators/public.decorator";
import { Permissions } from "../../common/decorators/permissions.decorator";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { Permission } from "../../common/constants/roles.constant";

@Controller("promotions")
@UseGuards(PermissionsGuard)
export class PromotionsController {
  constructor(private readonly service: PromotionsService) {}

  @Public()
  @Get()
  publicList(@Query("placement") placement?: string) {
    return this.service.publicList(placement);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Get("admin")
  adminList(@Query("placement") placement?: string) {
    return this.service.adminList(placement);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Post("admin/samples")
  seedSamples() {
    return this.service.seedSamples();
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Delete("admin/samples")
  removeSamples() {
    return this.service.removeSamples();
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Post()
  create(@Body() body: any) {
    return this.service.create(body);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Post(":id")
  update(@Param("id") id: string, @Body() body: any) {
    return this.service.update(id, body);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.service.remove(id);
  }
}
