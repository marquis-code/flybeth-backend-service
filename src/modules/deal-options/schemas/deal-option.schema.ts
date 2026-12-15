import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type DealOptionDocument = DealOption & Document;

@Schema({ timestamps: true, collection: "deal_options" })
export class DealOption {
  /** "customise" = extras step, "protect" = protection/insurance step. */
  @Prop({ required: true, enum: ["customise", "protect"], index: true })
  group: string;

  @Prop({ required: true })
  label: string;

  @Prop()
  description: string;

  /** Price in the deal's currency. */
  @Prop({ required: true, min: 0 })
  price: number;

  /** Charge per traveller or once per booking. */
  @Prop({ enum: ["person", "booking"], default: "person" })
  per: string;

  /** Pre-selected when the customer opens the step. */
  @Prop({ default: false })
  isDefault: boolean;

  @Prop({ default: 0 })
  order: number;

  @Prop({ default: true })
  isActive: boolean;
}

export const DealOptionSchema = SchemaFactory.createForClass(DealOption);
