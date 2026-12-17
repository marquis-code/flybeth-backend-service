// src/modules/bookings/schemas/booking.schema.ts
import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Document, Types, Schema as MongooseSchema } from "mongoose";
import {
  BookingStatus,
  PaymentStatus,
} from "../../../common/constants/roles.constant";

export type BookingDocument = Booking & Document;

@Schema({ _id: false })
export class BookingFlight {
  @Prop({ type: String, required: false })
  flight: string;

  @Prop({ required: true })
  class: string;

  @Prop({ type: [{ type: MongooseSchema.Types.ObjectId, ref: "Passenger" }], default: [] })
  passengers: Types.ObjectId[];

  @Prop()
  offerId: string;

  @Prop()
  provider: string;

  @Prop({ type: Object, required: false })
  metadata?: {
    origin: string;
    destination: string;
    airline: string;
    departureTime?: string;
  };
}

@Schema({ _id: false })
export class BookingStay {
  // Platform-owned stays reference our Stay/Room collections; externally
  // supplied stays (Duffel, Hotelbeds…) only carry the supplier quote.
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: "Stay", required: false })
  stay: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: "Room", required: false })
  room: Types.ObjectId;

  @Prop({ required: true })
  checkIn: Date;

  @Prop({ required: true })
  checkOut: Date;

  @Prop({ type: Object, required: true })
  occupancy: {
    rooms: number;
    adults: number;
    children: number;
    childAges?: number[];
  };

  @Prop()
  provider: string;

  @Prop()
  quoteId: string;

  @Prop()
  supplierReference: string;

  @Prop()
  name: string;

  @Prop({ min: 0 })
  price: number;
}

@Schema({ _id: false })
export class BookingCar {
  // `ref` is required for `populate("cars.car")` to resolve a model — without
  // it the booking list/detail views showed raw ObjectIds.
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: "Car", required: true })
  car: Types.ObjectId;

  @Prop({ required: true })
  pickUpDate: Date;

  @Prop({ required: true })
  dropOffDate: Date;

  @Prop()
  pickUpLocation: string;

  @Prop()
  dropOffLocation: string;
}

/**
 * Ground transfer leg. Transfers are sold from platform inventory or an
 * external supplier, so the supplier reference is stored alongside a
 * denormalised name/price snapshot for the invoice and receipt.
 */
@Schema({ _id: false })
export class BookingTransfer {
  @Prop({ required: true })
  offerId: string;

  @Prop({ required: true })
  provider: string;

  @Prop()
  name: string;

  @Prop({ required: true, min: 0 })
  price: number;

  @Prop({ default: "USD" })
  currency: string;

  @Prop()
  reference: string;

  @Prop({ enum: ["pending", "confirmed", "cancelled"], default: "confirmed" })
  supplierStatus: string;

  @Prop({ type: Date })
  pickupAt: Date;

  @Prop()
  notes: string;
}

/**
 * Activity / experience line item.
 */
@Schema({ _id: false })
export class BookingExperience {
  @Prop({ required: true })
  experienceId: string;

  @Prop({ required: true })
  provider: string;

  @Prop()
  name: string;

  @Prop({ required: true, min: 0 })
  price: number;

  @Prop({ default: "USD" })
  currency: string;

  @Prop()
  reference: string;

  @Prop({ type: Date })
  activityDate: Date;

  @Prop({ type: Object })
  metadata?: Record<string, any>;
}

@Schema({ _id: false })
export class BookingCruise {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: "Cruise", required: true })
  cruise: Types.ObjectId;

  @Prop({ required: true })
  cabinType: string;

  @Prop({ required: true })
  departureDate: Date;

  @Prop({ type: [{ type: MongooseSchema.Types.ObjectId, ref: "Passenger" }], default: [] })
  passengers: Types.ObjectId[];
}

@Schema({ _id: false })
export class BookingContact {
  @Prop({ required: true })
  email: string;

  @Prop({ required: true })
  phone: string;

  @Prop()
  name: string;
}

@Schema({ _id: false })
export class BookingPricing {
  @Prop({ required: true })
  baseFare: number;

  @Prop({ default: 0 })
  taxes: number;

  @Prop({ default: 0 })
  fees: number;

  @Prop({ default: 0 })
  tenantMarkup: number;

  @Prop({ default: 0 })
  discount: number;

  @Prop({ required: true })
  totalAmount: number;

  @Prop({ required: true, default: "USD" })
  currency: string;

  @Prop({ default: 0 })
  agentServiceFee: number;

  @Prop({ default: 0 })
  adultMarkup: number;

  @Prop({ default: 0 })
  insuranceAmount: number;

  @Prop()
  originalCurrency: string;

  @Prop()
  originalAmount: number;

  @Prop()
  exchangeRate: number;

  @Prop({ default: 0 })
  vipSupportAmount: number;

  @Prop({ default: 0 })
  baggageAmount: number;

  @Prop({ default: 0 })
  seatAmount: number;

  @Prop({ default: 0 })
  platformCommission: number;

  @Prop({ default: 'Agency Booking & Service Fee' })
  feeLabel: string;

  @Prop({ default: false })
  isAgencyFeeRefundable: boolean;

  @Prop({ 
    default: 'Flybeth Agency Booking & Service Fees are charged for reservation management, ticketing technology, and 24/7 passenger concierge services, and are strictly 100% non-refundable under all circumstances, including voluntary cancellations and flight schedule changes. Airline base fares and government taxes remain subject to airline carrier fare rules.' 
  })
  nonRefundableDisclaimer: string;

  @Prop({ default: 0 })
  platformAncillaryMargin: number;
}

@Schema({ _id: false })
export class BookingPayment {
  @Prop({ enum: PaymentStatus, default: PaymentStatus.PENDING })
  status: PaymentStatus;

  @Prop()
  method: string;

  @Prop()
  transactionId: string;

  @Prop()
  provider: string;

  @Prop()
  paidAt: Date;
}

@Schema({ _id: false })
export class BookingCancellation {
  @Prop()
  reason: string;

  @Prop()
  cancelledAt: Date;

  @Prop({ default: 0 })
  refundAmount: number;

  @Prop({ enum: ["pending", "processed", "failed"], default: "pending" })
  refundStatus: string;
}

@Schema({ timestamps: true, collection: "bookings" })
export class Booking {
  @Prop({ required: true, unique: true })
  pnr: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: "User", required: false, default: null })
  user: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: "Tenant", default: null })
  tenant: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: "Package", default: null })
  package: Types.ObjectId;

  @Prop({ type: [BookingFlight], default: [] })
  flights: BookingFlight[];

  @Prop({ type: [BookingStay], default: [] })
  stays: BookingStay[];

  @Prop({ type: [BookingCar], default: [] })
  cars: BookingCar[];

  @Prop({ type: [BookingTransfer], default: [] })
  transfers: BookingTransfer[];

  @Prop({ type: [BookingExperience], default: [] })
  experiences: BookingExperience[];

  @Prop({ type: [BookingCruise], default: [] })
  cruises: BookingCruise[];

  @Prop({ type: BookingContact, required: true })
  contactDetails: BookingContact;

  @Prop({ type: BookingPricing, required: true })
  pricing: BookingPricing;

  @Prop({ type: BookingPayment, default: () => ({}) })
  payment: BookingPayment;

  @Prop({ enum: BookingStatus, default: BookingStatus.PENDING })
  status: BookingStatus;

  @Prop({ type: BookingCancellation })
  cancellation: BookingCancellation;

  @Prop()
  expiresAt: Date;

  @Prop({ default: Date.now })
  bookedAt: Date;

  @Prop()
  notes: string;

  @Prop({ type: Number, default: 1 })
  totalPassengers: number;

  @Prop({ default: false })
  isRoundTrip: boolean;

  @Prop({ default: false })
  reminderSent: boolean;

  @Prop({ enum: ['pay_now', 'on_hold'], default: 'pay_now' })
  paymentModel: string;

  @Prop({ default: false })
  hasInsurance: boolean;

  @Prop({ type: Object, required: false })
  insuranceDetails?: {
    policyId: string;
    provider: string;
    status: string;
    issuedAt: Date;
    partnerTransactionId: string;
  };

  @Prop({ default: false })
  hasLounge: boolean;

  @Prop({ type: Object, required: false })
  loungeDetails?: {
    orderId: number;
    poNumber: string;
    provider: string;
    status: string;
    amountCharged: number;
    currencyCode: string;
    vouchers: Array<{
      productId: number;
      voucherCode: string;
      pin?: string;
      validity?: string;
    }>;
  };

  // Security & Fraud tracking
  @Prop()
  ipAddress: string;

  @Prop()
  deviceFingerprint: string;

  @Prop({ default: 0 })
  riskScore: number;

  @Prop({ type: [String], default: [] })
  fraudSignals: string[];

  @Prop()
  userAgent: string;

  @Prop()
  termsAcceptedAt: Date;

  @Prop()
  remoteOrderId: string;

  /** Airline/GDS booking reference returned by the supplier (kept separate from our booking reference). */
  @Prop({ default: "" })
  supplierPnr: string;

  /** Airline e-ticket numbers returned by the supplier. */
  @Prop({ type: [String], default: [] })
  ticketNumbers: string[];

  @Prop({ default: false })
  isBatchBooking: boolean;

  @Prop()
  batchLabel: string;
}

export const BookingSchema = SchemaFactory.createForClass(Booking);

// Comprehensive indexes for booking queries
BookingSchema.index({ pnr: 1 }, { unique: true });
BookingSchema.index({ user: 1, status: 1 });
BookingSchema.index({ tenant: 1, status: 1 });
BookingSchema.index({ status: 1, expiresAt: 1 });
BookingSchema.index({ bookedAt: -1 });
BookingSchema.index({ "payment.status": 1 });
BookingSchema.index({ tenant: 1, bookedAt: -1 });
BookingSchema.index({ user: 1, bookedAt: -1 });
BookingSchema.index({ pnr: "text" });
