import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { DealBookingsService } from "./deal-bookings.service";
import { Public } from "../../common/decorators/public.decorator";
import { Permissions } from "../../common/decorators/permissions.decorator";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { Permission } from "../../common/constants/roles.constant";

@Controller("deal-bookings")
@UseGuards(PermissionsGuard)
export class DealBookingsController {
  constructor(private readonly service: DealBookingsService) {}

  @Public()
  /** Validate a promo code against a checkout total (public). */
  @Post("promo")
  promo(@Body() dto: any) {
    return this.service.promo(dto);
  }

  @Public()
  @Post()
  create(@Body() body: any) {
    return this.service.create(body);
  }

  @Public()
  @Post("verify")
  verify(@Body() body: { reference: string }) {
    return this.service.verify(body?.reference);
  }

  @Public()
  @Get("status/:reference")
  status(@Param("reference") reference: string) {
    return this.service.findByReference(reference);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Get("admin")
  adminList(@Query() query: any) {
    return this.service.adminList(query);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Get("admin/stats")
  stats() {
    return this.service.stats();
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Patch("admin/:id/status")
  setStatus(@Param("id") id: string, @Body() body: { status: string }) {
    return this.service.setStatus(id, body?.status);
  }
}
