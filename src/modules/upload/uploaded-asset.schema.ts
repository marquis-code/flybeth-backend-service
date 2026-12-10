import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type UploadedAssetDocument = UploadedAsset & Document;

/**
 * Durable home for uploaded media when object storage is unavailable.
 * MongoDB is already a hard dependency, so assets survive redeploys.
 */
@Schema({ timestamps: true, collection: "uploaded_assets" })
export class UploadedAsset {
  @Prop({ required: true })
  filename: string;

  @Prop({ required: true })
  mimeType: string;

  @Prop({ required: true })
  size: number;

  @Prop({ default: "general" })
  folder: string;

  @Prop({ required: true, type: Buffer })
  data: Buffer;
}

export const UploadedAssetSchema = SchemaFactory.createForClass(UploadedAsset);
