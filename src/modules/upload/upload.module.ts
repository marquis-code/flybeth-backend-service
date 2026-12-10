// src/modules/upload/upload.module.ts
import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { MulterModule } from "@nestjs/platform-express";
import { UploadController } from "./upload.controller";
import { UploadService } from "./upload.service";
import { UploadedAsset, UploadedAssetSchema } from "./uploaded-asset.schema";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: UploadedAsset.name, schema: UploadedAssetSchema },
    ]),
    MulterModule.register({
      limits: { fileSize: 25 * 1024 * 1024 }, // 25MB
    }),
  ],
  controllers: [UploadController],
  providers: [UploadService],
  exports: [UploadService],
})
export class UploadModule {}
