import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { DealOptionsService } from "./deal-options.service";
import { Public } from "../../common/decorators/public.decorator";
import { Permissions } from "../../common/decorators/permissions.decorator";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { Permission } from "../../common/constants/roles.constant";

@Controller("deal-options")
@UseGuards(PermissionsGuard)
export class DealOptionsController {
  constructor(private readonly service: DealOptionsService) {}

  @Public()
  @Get()
  publicList(@Query("group") group?: string) {
    return this.service.publicList(group);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Get("admin")
  adminList(@Query("group") group?: string) {
    return this.service.adminList(group);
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
  @Patch(":id")
  update(@Param("id") id: string, @Body() body: any) {
    return this.service.update(id, body);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.service.remove(id);
  }
}
