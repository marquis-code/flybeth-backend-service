// src/modules/upload/upload.controller.ts
import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Res,
  UseInterceptors,
  UploadedFile,
  Query,
  Body,
} from "@nestjs/common";
import { Response } from "express";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiConsumes,
} from "@nestjs/swagger";
import { Public } from "../../common/decorators/public.decorator";
import { UploadService } from "./upload.service";

@ApiTags("Upload")
@Controller("upload")
@Public()
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @Post("image")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("file"))
  @ApiOperation({ summary: "Upload an image" })
  uploadImage(
    @UploadedFile() file: Express.Multer.File,
    @Body("folder") bodyFolder?: string,
    @Query("folder") queryFolder?: string,
    @Body("label") label?: string,
    @Body("category") category?: string,
  ) {
    const folder = queryFolder || bodyFolder || "general";
    return this.uploadService.uploadImage(file, folder, { label, category });
  }

  @Post("document")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("file"))
  @ApiOperation({ summary: "Upload a document (PDF, DOC)" })
  uploadDocument(
    @UploadedFile() file: Express.Multer.File,
    @Body("folder") bodyFolder?: string,
    @Query("folder") queryFolder?: string,
    @Body("label") label?: string,
    @Body("category") category?: string,
  ) {
    const folder = queryFolder || bodyFolder || "documents";
    return this.uploadService.uploadDocument(file, folder, { label, category });
  }

  @Get("assets/:id")
  @ApiOperation({ summary: "Serve a stored uploaded asset" })
  async serveAsset(@Param("id") id: string, @Res() res: Response) {
    const asset: any = await this.uploadService.getAsset(id);
    if (!asset) {
      res.status(404).json({ message: "Asset not found" });
      return;
    }
    // The buffer is stored as a Mongo/BSON Binary; send raw bytes, not the object.
    const raw: any = asset.data;
    const bytes = Buffer.isBuffer(raw)
      ? raw
      : raw?.buffer
        ? Buffer.from(raw.buffer)
        : Buffer.from(raw?.data || raw || []);
    res.type(asset.mimeType);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("Content-Length", String(bytes.length));
    res.send(bytes);
  }

  @Delete(":publicId")
  @ApiOperation({ summary: "Delete a file by public ID" })
  deleteFile(@Param("publicId") publicId: string) {
    return this.uploadService.deleteFile(publicId);
  }
}
