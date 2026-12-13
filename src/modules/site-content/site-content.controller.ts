import { Body, Controller, Get, Post, Put, UseGuards } from "@nestjs/common";
import { SiteContentService } from "./site-content.service";
import { Public } from "../../common/decorators/public.decorator";
import { Permissions } from "../../common/decorators/permissions.decorator";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { Permission } from "../../common/constants/roles.constant";

@Controller("site-content")
@UseGuards(PermissionsGuard)
export class SiteContentController {
  constructor(private readonly service: SiteContentService) {}

  /** Consumed by the website on load. */
  @Public()
  @Get()
  async publicContent() {
    return this.service.publicMap();
  }

  @Permissions(Permission.MANAGE_SETTINGS)
  @Get("admin")
  adminList() {
    return this.service.adminList();
  }

  @Permissions(Permission.MANAGE_SETTINGS)
  @Put()
  update(@Body() body: { entries: Array<{ key: string; value: any }> }) {
    return this.service.bulkUpdate(body?.entries || []);
  }

  @Permissions(Permission.MANAGE_SETTINGS)
  @Post("reset")
  reset(@Body() body: { keys?: string[] }) {
    return this.service.reset(body?.keys);
  }
}
