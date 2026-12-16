import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types, Schema as MongooseSchema } from "mongoose";

export type DealBookingDocument = DealBooking & Document;

export const BOOKING_STATUSES = ["pending", "paid", "confirmed", "cancelled", "failed"] as const;

@Schema({ timestamps: true, collection: "deal_bookings" })
export class DealBooking {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: "Package", required: true, index: true })
  dealId: Types.ObjectId;

  @Prop({ required: true })
  dealName: string;

  @Prop()
  dealType: string;

  @Prop({ required: true })
  tier: string;

  @Prop({ required: true })
  currency: string;

  /** Price of one unit (per person, or per family for family tiers). */
  @Prop({ required: true })
  unitPrice: number;

  @Prop({ default: 1 })
  units: number;

  @Prop({ default: 1 })
  travellers: number;

  @Prop({ default: 1 })
  adults: number;

  /** Full traveller details captured at checkout (name, DOB, gender…). */
  @Prop({ type: [Object], default: () => [] })
  travellerDetails: Array<{
    firstName: string;
    middleName?: string;
    lastName: string;
    dob?: string;
    gender?: string;
    type?: string;
    age?: number;
  }>;

  /** Extra checked bags per traveller. */
  @Prop({ default: 0 })
  extraBags: number;

  /** Seat labels chosen on the seat map. */
  @Prop({ type: [String], default: () => [] })
  seats: string[];

  /** Optional upsell deals (hotel / car) added at checkout. */
  @Prop({ type: [Object], default: () => [] })
  upsells: Array<{ dealId: string; name: string; dealType: string; amount: number; currency: string }>;

  /** Billing address captured on the payment step. */
  @Prop({ type: Object, default: () => ({}) })
  billing: Record<string, any>;

  /** Promo code applied, and the discount it gave in the base currency. */
  @Prop()
  couponCode: string;

  @Prop({ default: 0 })
  couponDiscount: number;

  /** Each child with the age used to pick their discount band. */
  @Prop({
    type: [Object],
    default: () => [],
  })
  children: Array<{ age: number; percent: number; price: number; label: string }>;

  /** Extras and protection options selected during checkout. */
  @Prop({ type: [Object], default: () => [] })
  options: Array<{ optionId: string; label: string; group: string; per: string; price: number; quantity: number; amount: number }>;

  /** Line-by-line price breakdown so the admin can see how the total was built. */
  @Prop({ type: [Object], default: () => [] })
  breakdown: Array<{ label: string; quantity: number; unitPrice: number; amount: number }>;

  @Prop({ type: Date })
  travelDate: Date;

  @Prop({ type: Object, default: {} })
  customer: { name: string; email: string; phone: string; notes?: string };

  @Prop({ required: true })
  amount: number;

  /** Total in the deal's own currency (before converting to the payment currency). */
  @Prop()
  baseAmount: number;

  @Prop()
  baseCurrency: string;

  @Prop({ enum: BOOKING_STATUSES, default: "pending", index: true })
  status: string;

  @Prop({ unique: true })
  reference: string;

  @Prop()
  paymentProvider: string;

  @Prop()
  paymentUrl: string;

  @Prop()
  providerReference: string;

  @Prop({ type: Date })
  paidAt: Date;

  @Prop()
  adminNote: string;
}

export const DealBookingSchema = SchemaFactory.createForClass(DealBooking);
DealBookingSchema.index({ status: 1, createdAt: -1 });
