import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document } from "mongoose";

export type PromotionDocument = Promotion & Document;

export const PROMO_PLACEMENTS = ["home-strip", "app-banner"] as const;

@Schema({ timestamps: true, collection: "promotions" })
export class Promotion {
  /** Where the promotion appears on the website. */
  @Prop({ required: true, enum: PROMO_PLACEMENTS, index: true })
  placement: string;

  @Prop({ required: true })
  title: string;

  @Prop()
  subtitle: string;

  /** "UP TO", "UP TO $60", "Save 20%" — short label above the description. */
  @Prop()
  badge: string;

  @Prop()
  description: string;

  /** Optional promo code shown with a copy button. */
  @Prop()
  code: string;

  @Prop()
  image: string;

  @Prop()
  ctaLabel: string;

  @Prop()
  ctaLink: string;

  @Prop({ default: 0 })
  order: number;

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ type: Date })
  startsAt: Date;

  @Prop({ type: Date })
  endsAt: Date;
}

export const PromotionSchema = SchemaFactory.createForClass(Promotion);
PromotionSchema.index({ placement: 1, isActive: 1, order: 1 });
