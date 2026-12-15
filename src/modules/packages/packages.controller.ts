// src/modules/packages/packages.controller.ts
import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards, Res } from "@nestjs/common";
import { Response } from "express";
import { PackagesService } from "./packages.service";
import { Permissions } from "../../common/decorators/permissions.decorator";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { Public } from "../../common/decorators/public.decorator";
import { Permission } from "../../common/constants/roles.constant";

/**
 * Package management is permission-based (`manage_packages`) rather than
 * role-based, so roles such as Social Media Manager can manage packages without
 * gaining access to anything else.
 */
@Controller("packages")
@UseGuards(PermissionsGuard)
export class PackagesController {
  constructor(private readonly packagesService: PackagesService) {}

  @Permissions(Permission.MANAGE_PACKAGES)
  @Post()
  create(@Body() createPackageDto: any) {
    return this.packagesService.create(createPackageDto);
  }

  @Public()
  @Get()
  findAll(@Query() query: any) {
    return this.packagesService.findAll(query);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Get("admin/list")
  findAllAdmin(@Query() query: any) {
    return this.packagesService.findAllAdmin(query);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Post(":id/duplicate")
  duplicate(@Param("id") id: string) {
    return this.packagesService.duplicate(id);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Post("admin/samples")
  seedSamples(@Query("type") type?: string) {
    return this.packagesService.seedSamples(type);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Delete("admin/samples")
  removeSamples(@Query("type") type?: string) {
    return this.packagesService.removeSamples(type);
  }

  @Public()
  @Get("featured")
  getFeatured(@Query("type") type?: string) {
    return this.packagesService.findFeatured(type);
  }

  @Public()
  @Get("dynamic")
  getDynamic(@Query() query: any) {
    return this.packagesService.searchDynamic(query);
  }

  @Public()
  @Get(":id/preview")
  async preview(@Param("id") id: string, @Res() res: Response) {
    const html = await this.packagesService.previewHtml(id);
    res.type("html").send(html);
  }

  @Public()
  @Get(":id/share")
  share(@Param("id") id: string) {
    return this.packagesService.sharePayload(id);
  }

  @Public()
  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.packagesService.findById(id);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Post(":id")
  update(@Param("id") id: string, @Body() updatePackageDto: any) {
    return this.packagesService.update(id, updatePackageDto);
  }

  @Permissions(Permission.MANAGE_PACKAGES)
  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.packagesService.remove(id);
  }
}
