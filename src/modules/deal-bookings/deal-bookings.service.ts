import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { randomBytes } from "crypto";
import { DealBooking, DealBookingDocument } from "./schemas/deal-booking.schema";
import { Package, PackageDocument } from "../packages/schemas/package.schema";
import { PaystackProvider } from "../payments/providers/paystack.provider";

const TIER_SIZE: Record<string, number> = {
  single: 1, sharing: 2, family3: 3, family4: 4, family5: 5, family6: 6, family8: 8,
};

@Injectable()
export class DealBookingsService {
  private readonly logger = new Logger(DealBookingsService.name);

  constructor(
    @InjectModel(DealBooking.name) private bookings: Model<DealBookingDocument>,
    @InjectModel(Package.name) private packages: Model<PackageDocument>,
    private paystack: PaystackProvider,
  ) {}

  /** Public: create a pending booking and start a Paystack payment. */
  async create(dto: any) {
    if (!Types.ObjectId.isValid(String(dto?.dealId))) throw new BadRequestException("Invalid deal");
    const deal: any = await this.packages.findById(dto.dealId).lean().exec();
    if (!deal || deal.isActive === false || deal.isPublished === false) {
      throw new NotFoundException("Deal not available");
    }

    const tier = String(dto.tier || "single");
    const unitPrice = Number(deal.priceTiers?.[tier]) || 0;
    if (!unitPrice) throw new BadRequestException("That price option is not available");

    const travellers = Math.max(1, Math.min(40, Number(dto.travellers) || 1));
    const size = TIER_SIZE[tier] || 1;
    const units = tier.startsWith("family") ? Math.ceil(travellers / size) : travellers;
    const amount = Number((unitPrice * units).toFixed(2));

    const customer = {
      name: String(dto.name || "").trim(),
      email: String(dto.email || "").trim().toLowerCase(),
      phone: String(dto.phone || "").trim(),
      notes: String(dto.notes || "").trim(),
    };
    if (!customer.name) throw new BadRequestException("Your name is required");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customer.email)) throw new BadRequestException("A valid email is required");

    const reference = `FB-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;

    const booking = await this.bookings.create({
      dealId: deal._id,
      dealName: deal.name,
      dealType: deal.dealType,
      tier,
      currency: (deal.currency || "USD").toUpperCase(),
      unitPrice,
      units,
      travellers,
      travelDate: dto.travelDate ? new Date(dto.travelDate) : undefined,
      customer,
      amount,
      status: "pending",
      reference,
    });

    // Start a payment. If Paystack is unavailable the booking still exists and
    // an admin can confirm it manually.
    try {
      const base = (process.env.CLIENT_URL || "https://flybeth.com").replace(/\/+$/, "");
      const res: any = await this.paystack.initializeTransaction({
        amount,
        currency: booking.currency,
        email: customer.email,
        reference,
        callbackUrl: `${base}/bookings/confirm?reference=${reference}`,
        metadata: { kind: "deal", dealId: String(deal._id), bookingId: String(booking._id) },
      });
      const url = res?.data?.authorization_url;
      if (url) {
        await this.bookings.updateOne({ _id: booking._id }, { $set: { paymentUrl: url, paymentProvider: "paystack" } });
        return { booking: { ...booking.toObject(), paymentUrl: url }, paymentUrl: url };
      }
    } catch (error: any) {
      this.logger.error(`Paystack init failed for ${reference}: ${error?.message || error}`);
    }

    return { booking: booking.toObject(), paymentUrl: null };
  }

  /** Public: verify a payment after the Paystack redirect. */
  async verify(reference: string) {
    const booking = await this.bookings.findOne({ reference }).exec();
    if (!booking) throw new NotFoundException("Booking not found");
    if (booking.status === "paid" || booking.status === "confirmed") return booking;

    try {
      const res: any = await this.paystack.verifyTransaction(reference);
      const tx = res?.data;
      if (tx?.status === "success" && Number(tx.amount) >= Math.round(booking.amount * 100)) {
        booking.status = "paid";
        booking.paidAt = new Date();
        await booking.save();
      }
    } catch (error: any) {
      this.logger.warn(`Verify failed for ${reference}: ${error?.message || error}`);
    }
    return booking;
  }

  async findByReference(reference: string) {
    return this.bookings.findOne({ reference }).lean().exec();
  }

  async adminList(query: any) {
    const filter: any = {};
    if (query.status && query.status !== "all") filter.status = query.status;
    if (query.type) filter.dealType = query.type;
    if (query.search) {
      filter.$or = [
        { reference: { $regex: String(query.search), $options: "i" } },
        { dealName: { $regex: String(query.search), $options: "i" } },
        { "customer.email": { $regex: String(query.search), $options: "i" } },
      ];
    }
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
    const [items, total] = await Promise.all([
      this.bookings.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.bookings.countDocuments(filter).exec(),
    ]);
    return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
  }

  async stats() {
    const [total, paid, pending, cancelled] = await Promise.all([
      this.bookings.countDocuments(),
      this.bookings.find({ status: { $in: ["paid", "confirmed"] } }).lean().exec(),
      this.bookings.countDocuments({ status: "pending" }),
      this.bookings.countDocuments({ status: "cancelled" }),
    ]);
    const revenue: Record<string, number> = {};
    for (const b of paid) revenue[b.currency] = (revenue[b.currency] || 0) + Number(b.amount || 0);
    return { total, paid: paid.length, pending, cancelled, revenue };
  }

  async setStatus(id: string, status: string) {
    const allowed = ["pending", "paid", "confirmed", "cancelled", "failed"];
    if (!allowed.includes(status)) throw new BadRequestException("Invalid status");
    const booking = await this.bookings.findById(id).exec();
    if (!booking) throw new NotFoundException("Booking not found");
    booking.status = status;
    if (status === "paid" || status === "confirmed") booking.paidAt = booking.paidAt || new Date();
    await booking.save();
    return booking;
  }
}
