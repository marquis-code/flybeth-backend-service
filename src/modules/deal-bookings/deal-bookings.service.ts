import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { randomBytes } from "crypto";
import { DealBooking, DealBookingDocument } from "./schemas/deal-booking.schema";
import { Package, PackageDocument } from "../packages/schemas/package.schema";
import { PaystackProvider } from "../payments/providers/paystack.provider";
import { StripeProvider } from "../payments/providers/stripe.provider";
import { PaypalProvider } from "../payments/providers/paypal.provider";
import { DealOptionsService } from "../deal-options/deal-options.service";
import { CurrencyService } from "../currency/currency.service";
import { CouponsService } from "../coupons/coupons.service";

const DEFAULT_CHILD_BANDS = [
  { minAge: 0, maxAge: 1, label: "Infant (0-1)", percent: 10 },
  { minAge: 2, maxAge: 11, label: "Child (2-11)", percent: 75 },
];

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
    private dealOptions: DealOptionsService,
    private currency: CurrencyService,
    private stripe: StripeProvider,
    private coupons: CouponsService,
    private paypal: PaypalProvider,
  ) {}

  /** Maps a deal type to the coupon category used by the promotions admin. */
  private productFor(dealType?: string): string {
    switch (String(dealType || "")) {
      case "flight": return "flights";
      case "hotel": return "stays";
      case "car": return "cars";
      default: return "packages";
    }
  }

  /** Public: validate a promo code against the current checkout total. */
  async promo(dto: any) {
    if (!Types.ObjectId.isValid(String(dto?.dealId))) throw new BadRequestException("Invalid deal");
    const deal: any = await this.packages.findById(dto.dealId).lean().exec();
    if (!deal || deal.isActive === false) throw new NotFoundException("Deal not available");
    const amount = Math.max(0, Number(dto.amount) || 0);
    const currency = String(dto.currency || deal.currency || "USD").toUpperCase();
    const result = await this.coupons.validate(String(dto.code || ""), amount, this.productFor(deal.dealType), currency);
    return result;
  }

  private bandFor(age: number, bands: Array<{ minAge: number; maxAge: number; percent: number; label: string }>) {
    return (bands || []).find((b) => age >= b.minAge && age <= b.maxAge);
  }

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

    const childAges: number[] = Array.isArray(dto.children)
      ? dto.children
          .map((c: any) => Number(typeof c === "object" ? c?.age : c))
          .filter((a: number) => Number.isFinite(a) && a >= 0 && a <= 17)
      : [];
    const adults = Math.max(1, Math.min(30, Number(dto.adults) || Number(dto.travellers) || 1));
    const allPeople = adults + childAges.length;
    if (allPeople > 40) throw new BadRequestException("Too many travellers for one booking");

    const bands = Array.isArray(deal.childPricing) && deal.childPricing.length ? deal.childPricing : DEFAULT_CHILD_BANDS;
    const size = TIER_SIZE[tier] || 1;
    let amount = 0;
    let units = 1;
    const breakdown: Array<{ label: string; quantity: number; unitPrice: number; amount: number }> = [];
    const children: Array<{ age: number; percent: number; price: number; label: string }> = [];

    if (tier.startsWith("family")) {
      // Family prices are per package regardless of ages.
      units = Math.ceil(allPeople / size);
      amount = Number((unitPrice * units).toFixed(2));
      breakdown.push({ label: `${tier} package (${allPeople} people)`, quantity: units, unitPrice, amount });
    } else {
      // Per-person fares: adults pay the tier price, children pay their age-band share.
      const adultTotal = Number((adults * unitPrice).toFixed(2));
      breakdown.push({ label: "Adults", quantity: adults, unitPrice, amount: adultTotal });
      amount += adultTotal;

      for (const age of childAges) {
        const band = this.bandFor(age, bands);
        const percent = band ? Number(band.percent) : 100;
        const price = Number(((unitPrice * percent) / 100).toFixed(2));
        const label = band?.label || `Child (age ${age})`;
        children.push({ age, percent, price, label });
        breakdown.push({ label: `${label}, age ${age}`, quantity: 1, unitPrice: price, amount: price });
        amount += price;
      }
      units = adults;
      amount = Number(amount.toFixed(2));
    }

    // Baggage & seats (configured per deal).
    const baggage = (deal.baggage || {}) as any;
    const maxExtraBags = Math.min(5, Math.max(0, Number(baggage.maxExtraBags) || 0));
    const extraBags = Math.min(maxExtraBags, Math.max(0, Number(dto.extraBags) || 0));
    if (extraBags > 0 && Number(baggage.extraBagPrice) > 0) {
      const bagPrice = Number(baggage.extraBagPrice);
      const bagAmount = Number((bagPrice * extraBags * allPeople).toFixed(2));
      breakdown.push({
        label: `Extra checked bags (${extraBags} x ${allPeople} travellers)`,
        quantity: extraBags * allPeople,
        unitPrice: bagPrice,
        amount: bagAmount,
      });
      amount = Number((amount + bagAmount).toFixed(2));
    }

    const seatConfig = (deal.seatSelection || {}) as any;
    const seatPrice = Math.max(0, Number(seatConfig.price) || 0);
    const seats: string[] = Array.isArray(dto.seats)
      ? dto.seats.map((s: any) => String(s)).filter(Boolean).slice(0, allPeople)
      : [];
    if (seatConfig.enabled && seats.length && seatPrice > 0) {
      const seatAmount = Number((seatPrice * seats.length).toFixed(2));
      breakdown.push({
        label: `Seats (${seats.join(", ")})`,
        quantity: seats.length,
        unitPrice: seatPrice,
        amount: seatAmount,
      });
      amount = Number((amount + seatAmount).toFixed(2));
    }

    // Extras / protection selected at checkout (admin-configured options).
    const requestedIds: string[] = Array.isArray(dto.options)
      ? dto.options.map((o: any) => String(typeof o === "object" ? o?.id ?? o?._id : o)).filter(Boolean)
      : [];
    const selectedOptions: Array<{ optionId: string; label: string; group: string; per: string; price: number; quantity: number; amount: number }> = [];
    if (requestedIds.length) {
      const available = await this.dealOptions.publicList();
      for (const option of available) {
        if (!requestedIds.includes(String(option._id ?? option.id))) continue;
        const quantity = option.per === "person" ? allPeople : 1;
        const optionAmount = Number((Number(option.price || 0) * quantity).toFixed(2));
        selectedOptions.push({
          optionId: String(option._id ?? option.id),
          label: option.label,
          group: option.group,
          per: option.per,
          price: Number(option.price || 0),
          quantity,
          amount: optionAmount,
        });
        breakdown.push({ label: option.label, quantity, unitPrice: Number(option.price || 0), amount: optionAmount });
        amount += optionAmount;
      }
      amount = Number(amount.toFixed(2));
    }

    const baseCurrency = String(deal.currency || "USD").toUpperCase();

    // Optional add-ons: upsell deals (hotel / car) alongside the booking.
    const upsells: Array<{ dealId: string; name: string; dealType: string; amount: number; currency: string }> = [];
    const upsellIds: string[] = Array.isArray(dto.upsellDealIds)
      ? [...new Set(dto.upsellDealIds.map((x: any) => String(x)))].filter((id: string) => id && id !== String(deal._id)).slice(0, 2) as string[]
      : [];
    for (const upsellId of upsellIds) {
      if (!Types.ObjectId.isValid(upsellId)) continue;
      const extra: any = await this.packages.findById(upsellId).lean().exec();
      if (!extra || extra.isActive === false || !["hotel", "car"].includes(extra.dealType)) continue;
      const tierPrices = Object.values(extra.priceTiers || {}).map((v: any) => Number(v) || 0).filter((v) => v > 0);
      const rawPrice = Number(extra.fromPrice) || (tierPrices.length ? Math.min(...tierPrices) : 0) || Number(extra.totalPrice) || 0;
      if (!rawPrice) continue;
      let upsellAmount = rawPrice;
      const upsellCurrency = String(extra.currency || "USD").toUpperCase();
      if (upsellCurrency !== baseCurrency) {
        try {
          const conv: any = await this.currency.convert(rawPrice, upsellCurrency, baseCurrency);
          if (conv?.convertedAmount) upsellAmount = Number(conv.convertedAmount);
        } catch {}
      }
      upsellAmount = Math.round(upsellAmount * 100) / 100;
      breakdown.push({
        label: `Add ${extra.dealType === "hotel" ? "hotel" : "car"}: ${extra.name}`,
        quantity: 1,
        unitPrice: upsellAmount,
        amount: upsellAmount,
      });
      amount = Number((amount + upsellAmount).toFixed(2));
      upsells.push({ dealId: upsellId, name: extra.name, dealType: extra.dealType, amount: upsellAmount, currency: baseCurrency });
    }

    // Promo code / coupon.
    let couponCode: string | undefined;
    let couponDiscount = 0;
    if (dto.couponCode) {
      const result = await this.coupons.validate(String(dto.couponCode), amount, this.productFor(deal.dealType), baseCurrency);
      if (!result.valid) throw new BadRequestException(result.reason || "That promo code is not valid");
      if (result.discount && result.discount > 0) {
        let discountInBase = Number(result.discount);
        const discountCurrency = String(result.discountCurrency || "USD").toUpperCase();
        if (discountCurrency !== baseCurrency) {
          try {
            const conv: any = await this.currency.convert(result.discount, discountCurrency, baseCurrency);
            if (conv?.convertedAmount) discountInBase = Number(conv.convertedAmount);
          } catch {}
        }
        discountInBase = Math.min(amount, Math.round(discountInBase * 100) / 100);
        if (discountInBase > 0) {
          couponCode = result.code;
          couponDiscount = discountInBase;
          breakdown.push({ label: `Promo code ${result.code}`, quantity: 1, unitPrice: -discountInBase, amount: -discountInBase });
          amount = Number((amount - discountInBase).toFixed(2));
        }
      }
    }

    const customer = {
      name: String(dto.name || "").trim(),
      email: String(dto.email || "").trim().toLowerCase(),
      phone: String(dto.phone || "").trim(),
      notes: String(dto.notes || "").trim(),
    };
    if (!customer.name) throw new BadRequestException("Your name is required");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customer.email)) throw new BadRequestException("A valid email is required");

    // Charge in the currency the customer is browsing in (e.g. USD), not
    // necessarily the deal's base currency.
    const baseAmount = amount;
    const payCurrency = String(dto.paymentCurrency || baseCurrency).toUpperCase();
    let chargeAmount = baseAmount;
    let chargeCurrency = baseCurrency;
    if (payCurrency !== baseCurrency) {
      try {
        const conv: any = await this.currency.convert(baseAmount, baseCurrency, payCurrency);
        if (conv?.convertedAmount && conv.exchangeRate !== 1) {
          chargeAmount = Number(conv.convertedAmount);
          chargeCurrency = payCurrency;
          const scale = chargeAmount / (baseAmount || 1);
          const round = (n: number) => Math.round(n * 100) / 100;
          if (scale !== 1) {
            for (const line of breakdown) {
              line.amount = round(line.amount * scale);
              line.unitPrice = round(line.unitPrice * scale);
            }
            for (const child of children) child.price = round(child.price * scale);
            for (const opt of selectedOptions) {
              opt.price = round(opt.price * scale);
              opt.amount = round(opt.amount * scale);
            }
          }
        }
      } catch (error: any) {
        this.logger.warn(`Currency conversion ${baseCurrency}→${payCurrency} failed: ${error?.message || error}`);
      }
    }

    const reference = `FB-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;

    const booking = await this.bookings.create({
      dealId: deal._id,
      dealName: deal.name,
      dealType: deal.dealType,
      tier,
      currency: chargeCurrency,
      unitPrice,
      units,
      travellers: allPeople,
      adults,
      children,
      travellerDetails: Array.isArray(dto.travellerDetails) ? dto.travellerDetails : [],
      extraBags,
      seats,
      upsells,
      couponCode,
      couponDiscount,
      options: selectedOptions,
      breakdown,
      travelDate: dto.travelDate ? new Date(dto.travelDate) : undefined,
      customer,
      billing: dto.billing && typeof dto.billing === "object" ? dto.billing : {},
      amount: chargeAmount,
      baseAmount,
      baseCurrency,
      status: "pending",
      reference,
    });

    if (couponCode) {
      try {
        await this.coupons.redeem(couponCode);
      } catch (error: any) {
        this.logger.warn(`Could not record coupon redemption ${couponCode}: ${error?.message || error}`);
      }
    }

    // Start a payment. NGN goes through Paystack; other currencies (USD, EUR,
    // GBP…) go through Stripe Checkout because Paystack only settles NGN for
    // this account. If a gateway is unavailable the booking stays pending so
    // an admin can confirm it manually.
    const base = (process.env.CLIENT_URL || "https://flybeth.com").replace(/\/+$/, "");
    const callbackUrl = `${base}/bookings/confirm`;

    const method = String(dto.paymentMethod || "").toLowerCase();

    // On-page card / wallet payment via a Stripe PaymentIntent. Stripe does not
    // support NGN, so naira bookings keep the hosted Paystack flow below.
    if (["card", "googlepay"].includes(method) && chargeCurrency !== "NGN") {
      try {
        const intent: any = await this.stripe.createPaymentIntent({
          amount: chargeAmount,
          currency: chargeCurrency,
          reference,
          metadata: { kind: "deal", dealId: String(deal._id), bookingId: String(booking._id) },
        });
        await this.bookings.updateOne(
          { _id: booking._id },
          { $set: { paymentProvider: "stripe", providerReference: intent.id } },
        );
        return {
          booking: booking.toObject(),
          clientSecret: intent.clientSecret,
          paymentProvider: "stripe",
          reference,
        };
      } catch (error: any) {
        this.logger.error(`Stripe intent failed for ${reference}: ${error?.message || error}`);
      }
    }

    // PayPal: create the order, redirect for approval, capture on return.
    if (method === "paypal") {
      try {
        const order: any = await this.paypal.createOrder({
          amount: chargeAmount,
          currency: chargeCurrency,
          bookingId: String(booking._id),
          reference,
          callbackUrl,
        });
        if (order?.url) {
          await this.bookings.updateOne(
            { _id: booking._id },
            { $set: { paymentProvider: "paypal", providerReference: order.orderId, paymentUrl: order.url } },
          );
          return {
            booking: { ...booking.toObject(), paymentUrl: order.url },
            paymentUrl: order.url,
            paymentProvider: "paypal",
          };
        }
      } catch (error: any) {
        this.logger.error(`PayPal init failed for ${reference}: ${error?.message || error}`);
      }
      throw new BadRequestException("PayPal is unavailable right now — please pay by card instead");
    }

    const tryPaystack = async () => {
      const res: any = await this.paystack.initializeTransaction({
        amount: chargeAmount,
        currency: chargeCurrency,
        email: customer.email,
        reference,
        callbackUrl: `${callbackUrl}?reference=${reference}`,
        metadata: { kind: "deal", dealId: String(deal._id), bookingId: String(booking._id) },
      });
      const url = res?.data?.authorization_url;
      if (!url) return null;
      await this.bookings.updateOne(
        { _id: booking._id },
        { $set: { paymentUrl: url, paymentProvider: "paystack", providerReference: reference } },
      );
      return { booking: { ...booking.toObject(), paymentUrl: url, paymentProvider: "paystack" }, paymentUrl: url };
    };

    const tryStripe = async () => {
      const res: any = await this.stripe.createSession({
        amount: chargeAmount,
        currency: chargeCurrency,
        bookingId: String(booking._id),
        reference,
        callbackUrl,
        email: customer.email,
      });
      const url = res?.url;
      if (!url) return null;
      await this.bookings.updateOne(
        { _id: booking._id },
        { $set: { paymentUrl: url, paymentProvider: "stripe", providerReference: res.orderId } },
      );
      return { booking: { ...booking.toObject(), paymentUrl: url, paymentProvider: "stripe" }, paymentUrl: url };
    };

    const useStripe = chargeCurrency !== "NGN";
    if (useStripe) {
      try {
        const out = await tryStripe();
        if (out) return out;
      } catch (error: any) {
        this.logger.error(`Stripe init failed for ${reference}: ${error?.message || error}`);
      }
    }

    try {
      const out = await tryPaystack();
      if (out) return out;
    } catch (error: any) {
      this.logger.error(`Paystack init failed for ${reference}: ${error?.message || error}`);
    }

    if (!useStripe) {
      try {
        const out = await tryStripe();
        if (out) return out;
      } catch (error: any) {
        this.logger.error(`Stripe init failed for ${reference}: ${error?.message || error}`);
      }
    }

    return { booking: booking.toObject(), paymentUrl: null };
  }

  /** Public: verify a payment after the Paystack redirect. */
  async verify(reference: string) {
    const booking = await this.bookings.findOne({ reference }).exec();
    if (!booking) throw new NotFoundException("Booking not found");
    if (booking.status === "paid" || booking.status === "confirmed") return booking;

    try {
      if (booking.paymentProvider === "stripe" && booking.providerReference) {
        if (String(booking.providerReference).startsWith("pi_")) {
          const intent: any = await this.stripe.retrievePaymentIntent(booking.providerReference);
          if (intent?.status === "succeeded") {
            booking.status = "paid";
            booking.paidAt = new Date();
            await booking.save();
          }
        } else {
          const session: any = await this.stripe.captureOrder(booking.providerReference);
          if (session?.payment_status === "paid") {
            booking.status = "paid";
            booking.paidAt = new Date();
            await booking.save();
          }
        }
      } else if (booking.paymentProvider === "paypal" && booking.providerReference) {
        const capture: any = await this.paypal.captureOrder(booking.providerReference);
        if (capture?.status === "COMPLETED") {
          booking.status = "paid";
          booking.paidAt = new Date();
          await booking.save();
        }
      } else {
        const res: any = await this.paystack.verifyTransaction(reference);
        const tx = res?.data;
        if (tx?.status === "success" && Number(tx.amount) >= Math.round(booking.amount * 100)) {
          booking.status = "paid";
          booking.paidAt = new Date();
          await booking.save();
        }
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
