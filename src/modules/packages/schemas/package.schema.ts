// src/modules/packages/schemas/package.schema.ts
import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types, Schema as MongooseSchema } from "mongoose";

export type PackageDocument = Package & Document;

/** Every sellable deal type the admin can create. */
export const DEAL_TYPES = [
  "package",
  "flight",
  "hotel",
  "car",
  "transfer",
  "activity",
  "cruise",
] as const;

/** Price points a deal can be sold at, per occupancy. */
export const PRICE_TIERS = [
  "single",
  "sharing",
  "family3",
  "family4",
  "family5",
  "family6",
  "family8",
] as const;

@Schema({ timestamps: true })
export class Package {
  /* ── Identity ─────────────────────────────────────────────── */

  @Prop({ required: true, index: "text" })
  name: string;

  @Prop({ required: true })
  description: string;

  @Prop()
  summary: string;

  @Prop({ enum: DEAL_TYPES, default: "package", index: true })
  dealType: string;

  @Prop({ index: true })
  slug: string;

  @Prop()
  destination: string;

  @Prop()
  country: string;

  @Prop()
  departureCity: string;

  @Prop()
  supplier: string;

  /**
   * Who fulfils the deal: "business" = created and sold by Flybeth.
   * Supplier values (duffel, amadeus, partner) mark deals imported from or
   * fulfilled by a third party.
   */
  @Prop({ enum: ["business", "duffel", "amadeus", "partner"], default: "business", index: true })
  source: string;

  /** True for the sample deals we seeded so they can be recognised and removed. */
  @Prop({ default: false })
  isSample: boolean;

  /* ── What the deal includes ───────────────────────────────── */

  /**
   * Components bundled into the deal. Mirrors the Flybeth package variants:
   * flight + hotel, + visa, + transfers, + tours, + car.
   */
  @Prop({
    type: Object,
    default: () => ({
      flight: false,
      hotel: false,
      visa: false,
      transfers: false,
      tours: false,
      car: false,
    }),
  })
  composition: {
    flight: boolean;
    hotel: boolean;
    visa: boolean;
    transfers: boolean;
    tours: boolean;
    car: boolean;
  };

  @Prop([String])
  inclusions: string[];

  @Prop([String])
  exclusions: string[];

  @Prop([String])
  highlights: string[];

  @Prop()
  terms: string;

  /* ── Trip shape ───────────────────────────────────────────── */

  @Prop()
  duration: number; // nights

  @Prop()
  days: number;

  @Prop()
  stars: number;

  @Prop({ type: Date })
  validFrom: Date;

  @Prop({ type: Date })
  validUntil: Date;

  /** Last day travellers can pay / book. */
  @Prop({ type: Date })
  bookingDeadline: Date;

  /* ── Pricing ──────────────────────────────────────────────── */

  @Prop({ default: "USD" })
  currency: string;

  @Prop({
    type: Object,
    default: () => ({
      single: 0,
      sharing: 0,
      family3: 0,
      family4: 0,
      family5: 0,
      family6: 0,
      family8: 0,
    }),
  })
  priceTiers: Record<string, number>;

  /**
   * Child discounts by age band, applied to per-person fares.
   * `percent` is the share of the adult fare charged (e.g. 75 = 25% off).
   */
  @Prop({
    type: [Object],
    default: () => [
      { minAge: 0, maxAge: 1, label: "Infant (0-1)", percent: 10 },
      { minAge: 2, maxAge: 11, label: "Child (2-11)", percent: 75 },
    ],
  })
  childPricing: Array<{ minAge: number; maxAge: number; label: string; percent: number }>;

  /** Lowest sellable price; kept in sync so listings/filters stay simple. */
  @Prop({ default: 0 })
  fromPrice: number;

  @Prop()
  basePrice: number;

  @Prop({ default: 0, min: 0, max: 100 })
  discountPercentage: number;

  @Prop()
  totalPrice: number;

  /* ── Booking configuration ────────────────────────────────── */

  @Prop({
    type: Object,
    default: () => ({
      cabin: "1 personal item + 1 carry-on bag",
      checked: "2 checked bags up to 23kg",
      extraBagPrice: 35,
      maxExtraBags: 3,
    }),
  })
  baggage: { cabin: string; checked: string; extraBagPrice: number; maxExtraBags: number };

  @Prop({ default: "Free cancellation up to 72 hours before travel" })
  cancellationPolicy: string;

  @Prop({ type: Object, default: () => ({ enabled: false, price: 0 }) })
  seatSelection: { enabled: boolean; price: number };

  @Prop({ type: Object, default: () => ({ dob: true, gender: false }) })
  travellerRequirements: { dob: boolean; gender: boolean };

  /* ── Media & contact ──────────────────────────────────────── */

  @Prop([String])
  images: string[];

  @Prop()
  flyerUrl: string;

  @Prop()
  contactPhone: string;

  @Prop()
  contactEmail: string;

  /* ── Publishing ───────────────────────────────────────────── */

  @Prop({ default: false })
  isFeatured: boolean;

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: false, index: true })
  isPublished: boolean;

  @Prop()
  seoTitle: string;

  @Prop()
  seoDescription: string;

  /** Legacy component links, retained for the older package records. */
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: "Flight" })
  flight: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: "Stay" })
  stay: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: "Car" })
  car: Types.ObjectId;

  @Prop({
    default: "hotel+flight",
    enum: ["hotel+flight", "hotel+flight+car", "flight+car", "hotel+car", "custom"],
  })
  packageType: string;
}

export const PackageSchema = SchemaFactory.createForClass(Package);
PackageSchema.index({ totalPrice: 1 });
PackageSchema.index({ dealType: 1, isPublished: 1, isActive: 1 });
PackageSchema.index({ slug: 1 });
