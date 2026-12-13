import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type SiteContentDocument = SiteContent & Document;

@Schema({ timestamps: true, collection: "site_content" })
export class SiteContent {
  @Prop({ required: true, unique: true, index: true })
  key: string;

  @Prop({ required: true })
  group: string;

  @Prop({ required: true })
  label: string;

  /** text | textarea | url | image | email | phone | list */
  @Prop({ default: "text" })
  type: string;

  @Prop()
  help: string;

  @Prop({ type: Object, default: "" })
  value: any;

  @Prop({ default: true })
  isPublic: boolean;

  @Prop({ type: Object, default: {} })
  defaultValue: any;
}

export const SiteContentSchema = SchemaFactory.createForClass(SiteContent);
