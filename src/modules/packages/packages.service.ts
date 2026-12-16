// src/modules/packages/packages.service.ts
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { Package, PackageDocument } from "./schemas/package.schema";
import { FlightsIntegrationService } from "../integrations/flights-integration.service";
import { DEAL_SEEDS } from "./deals.seed";
import { StaysIntegrationService } from "../integrations/stays-integration.service";

@Injectable()
export class PackagesService {
  constructor(
    @InjectModel(Package.name) private packageModel: Model<PackageDocument>,
    private flightsIntegration: FlightsIntegrationService,
    private staysIntegration: StaysIntegrationService,
  ) {}

  /**
   * Normalises the pricing surface so every deal — regardless of type — has a
   * consistent `fromPrice` (lowest positive tier), `totalPrice` and slug.
   */
  private normalise(input: any) {
    const data = { ...input };

    const tiers: Record<string, number> = {
      single: 0, sharing: 0, family3: 0, family4: 0, family5: 0, family6: 0, family8: 0,
      ...(data.priceTiers || {}),
    };
    for (const key of Object.keys(tiers)) {
      tiers[key] = Math.max(0, Number(tiers[key]) || 0);
    }
    data.priceTiers = tiers;

    const positive = Object.entries(tiers)
      .filter(([, value]) => value > 0)
      .map(([, value]) => value);
    const cheapest = positive.length ? Math.min(...positive) : 0;

    const discount = Math.min(100, Math.max(0, Number(data.discountPercentage) || 0));
    data.discountPercentage = discount;

    if (!data.fromPrice || Number(data.fromPrice) <= 0) data.fromPrice = cheapest;
    if (!data.totalPrice || Number(data.totalPrice) <= 0) {
      data.totalPrice = cheapest * (1 - discount / 100);
    }
    if (!data.basePrice || Number(data.basePrice) <= 0) {
      data.basePrice = cheapest || Number(data.totalPrice) || 0;
    }
    if (data.fromPrice && discount > 0) {
      data.fromPrice = Number((Number(data.fromPrice) * (1 - discount / 100)).toFixed(2));
    }

    data.currency = (data.currency || "USD").toUpperCase();

    // Who fulfils the deal. Anything not explicitly a supplier is ours.
    const SOURCES = ["business", "duffel", "amadeus", "partner"];
    // Booking configuration defaults (kept clean and numeric).
    const baggage = data.baggage && typeof data.baggage === "object" ? data.baggage : {};
    data.baggage = {
      cabin: String(baggage.cabin ?? "1 personal item + 1 carry-on bag").trim(),
      checked: String(baggage.checked ?? "2 checked bags up to 23kg").trim(),
      extraBagPrice: Math.max(0, Number(baggage.extraBagPrice) || 0),
      maxExtraBags: Math.min(5, Math.max(0, Number(baggage.maxExtraBags) || 0)),
    };

    const seatSelection = data.seatSelection && typeof data.seatSelection === "object" ? data.seatSelection : {};
    data.seatSelection = {
      enabled: seatSelection.enabled === true,
      price: Math.max(0, Number(seatSelection.price) || 0),
    };

    const requirements = data.travellerRequirements && typeof data.travellerRequirements === "object" ? data.travellerRequirements : {};
    data.travellerRequirements = {
      dob: requirements.dob !== false,
      gender: requirements.gender === true,
    };

    if (data.cancellationPolicy === undefined || data.cancellationPolicy === null) {
      data.cancellationPolicy = "Free cancellation up to 72 hours before travel";
    }

    data.source = SOURCES.includes(String(data.source || "").toLowerCase())
      ? String(data.source).toLowerCase()
      : "business";

    // Child age bands: always a clean, sorted array with sane percentages.
    const DEFAULT_CHILD_PRICING = [
      { minAge: 0, maxAge: 1, label: "Infant (0-1)", percent: 10 },
      { minAge: 2, maxAge: 11, label: "Child (2-11)", percent: 75 },
    ];
    if (data.childPricing === undefined) {
      data.childPricing = DEFAULT_CHILD_PRICING;
    } else if (Array.isArray(data.childPricing)) {
      data.childPricing = data.childPricing
        .map((band: any) => ({
          minAge: Math.max(0, Number(band.minAge) || 0),
          maxAge: Math.max(0, Number(band.maxAge) || 0),
          label: String(band.label || "").trim() || `Age ${band.minAge}-${band.maxAge}`,
          percent: Math.min(100, Math.max(0, Number(band.percent) || 0)),
        }))
        .filter((band: any) => band.maxAge >= band.minAge)
        .sort((a: any, b: any) => a.minAge - b.minAge);
      if (!data.childPricing.length) data.childPricing = DEFAULT_CHILD_PRICING;
    }

    if (!data.slug && data.name) {
      data.slug = `${String(data.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 70)}-${Math.random().toString(36).slice(2, 7)}`;
    }

    // Publishing implies being active; unpublishing takes it off the site.
    if (data.isPublished === true) data.isActive = true;

    return data;
  }

  /** Rejects incomplete deals before they reach the database. */
  private validate(data: any) {
    const errors: string[] = [];

    if (!data.name || !String(data.name).trim()) errors.push("A deal title is required");
    if (!data.description || !String(data.description).trim()) errors.push("A description is required");

    const tiers = data.priceTiers || {};
    const hasTier = Object.values(tiers).some((value: any) => Number(value) > 0);
    if (!hasTier && !(Number(data.totalPrice) > 0)) {
      errors.push("Set at least one price (per person, sharing or family)");
    }

    const currencies = ["USD", "NGN", "GBP", "EUR"];
    if (data.currency && !currencies.includes(String(data.currency).toUpperCase())) {
      errors.push(`Currency must be one of ${currencies.join(", ")}`);
    }

    if (data.validFrom && data.validUntil && new Date(data.validUntil) < new Date(data.validFrom)) {
      errors.push("The travel end date cannot be before the start date");
    }

    if (data.isPublished === true && !(data.images && data.images.filter(Boolean).length)) {
      errors.push("Add at least one image before publishing");
    }

    if (data.dealType === "package") {
      const composition = data.composition || {};
      const components = ["flight", "hotel", "visa", "transfers", "tours", "car"].filter(
        (key) => composition[key] === true,
      );
      if (composition && Object.keys(composition).length && !components.length) {
        errors.push("Choose what the package includes (flight, hotel, transfers…)");
      }
    }

    if (errors.length) throw new BadRequestException(errors);
  }

  async create(createPackageDto: any): Promise<PackageDocument> {
    const data = this.normalise(createPackageDto);
    this.validate(data);
    const newPackage = new this.packageModel(data);
    return newPackage.save();
  }

  /** Admin listing: includes drafts, supports type/search filters and paging. */
  async findAllAdmin(query: any) {
    const filter: any = {};
    if (query.type && query.type !== "all") filter.dealType = query.type;
    if (query.source && query.source !== "all") filter.source = query.source;
    if (query.status === "published") filter.isPublished = true;
    if (query.status === "draft") filter.isPublished = { $ne: true };
    if (query.search) {
      filter.$or = [
        { name: { $regex: String(query.search), $options: "i" } },
        { destination: { $regex: String(query.search), $options: "i" } },
      ];
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(query.limit) || 20));

    const [items, total] = await Promise.all([
      this.packageModel
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.packageModel.countDocuments(filter).exec(),
    ]);

    return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
  }

  /** Re-inserts the curated sample deals that are missing (optionally one type). */
  async seedSamples(type?: string) {
    const seeds = type && type !== "all"
      ? DEAL_SEEDS.filter((d: any) => d.dealType === type)
      : DEAL_SEEDS;
    const existing = await this.packageModel
      .find({ slug: { $in: seeds.map((d: any) => d.slug) } }, { slug: 1 })
      .lean()
      .exec();
    const have = new Set(existing.map((d: any) => d.slug));

    let inserted = 0;
    for (const deal of seeds) {
      if (have.has(deal.slug)) continue;
      const tiers = deal.priceTiers || {};
      const positive = Object.values(tiers)
        .map((v: any) => Number(v) || 0)
        .filter((v: number) => v > 0);
      const cheapest = positive.length ? Math.min(...positive) : 0;
      await this.packageModel.create({
        ...deal,
        fromPrice: cheapest,
        totalPrice: cheapest,
        basePrice: cheapest,
      });
      inserted += 1;
    }
    return { inserted, skipped: seeds.length - inserted };
  }

  /** Removes only the shipped sample deals (optionally one type). */
  async removeSamples(type?: string) {
    const slugs = (type && type !== "all"
      ? DEAL_SEEDS.filter((d: any) => d.dealType === type)
      : DEAL_SEEDS
    ).map((d: any) => d.slug);
    const res = await this.packageModel.deleteMany({ slug: { $in: slugs } }).exec();
    return { removed: res.deletedCount || 0 };
  }

  async duplicate(id: string): Promise<PackageDocument> {
    const source: any = await this.packageModel.findById(id).lean().exec();
    if (!source) throw new NotFoundException("Deal not found");

    delete source._id;
    delete source.createdAt;
    delete source.updatedAt;

    return this.packageModel.create(
      this.normalise({
        ...source,
        name: `${source.name} (copy)`,
        slug: "",
        isPublished: false,
        isFeatured: false,
        isActive: false,
      }),
    );
  }

  async findAll(query: any): Promise<PackageDocument[]> {
    const filter: any = { isActive: true };

    if (query.type && query.type !== "all") {
      filter.dealType = query.type;
    }

    // Drafts never reach the storefront; legacy rows without the flag stay visible.
    filter.isPublished = { $ne: false };

    // Date validity check (a missing validFrom/validUntil means "always valid")
    const now = new Date();
    filter.$and = [
      {
        $or: [
          { validFrom: { $exists: false } },
          { validFrom: null },
          { validFrom: { $lte: now } },
        ],
      },
      {
        $or: [
          { validUntil: { $exists: false } },
          { validUntil: null },
          { validUntil: { $gte: now } },
        ],
      },
    ];

    if (query.maxPrice) {
      filter.totalPrice = { $lte: Number(query.maxPrice) };
    }

    if (query.packageType) {
      filter.packageType = query.packageType;
    }

    if (query.duration) {
      const duration = parseInt(query.duration, 10);
      if (!Number.isNaN(duration)) {
        // Treat the chosen duration as an upper bound so "5 nights" still
        // surfaces 3- and 4-night breaks.
        filter.duration = { $lte: duration };
      }
    }

    const keyword = query.q || query.destination || query.search;
    if (keyword) {
      const rx = new RegExp(this.escapeRegex(String(keyword).trim()), "i");
      filter.$or = [
        { name: rx },
        { destination: rx },
        { description: rx },
        { inclusions: rx },
      ];
    }

    return this.packageModel
      .find(filter)
      .populate("flight")
      .populate("stay")
      .populate("car")
      .sort({ totalPrice: 1 })
      .exec();
  }

  private escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  async searchDynamic(query: any): Promise<any[]> {
    const origin = (query.origin || "").trim().toUpperCase();
    const destination = (query.destination || query.destinationCode || "")
      .trim()
      .toUpperCase();

    // Dynamic packaging needs a concrete route and dates. Without them we would
    // have to invent a JFK→DXB trip and bill the user for it, so return nothing
    // and let the curated catalogue answer the request.
    if (!origin || !destination) {
      return [];
    }

    const departureDate =
      query.departureDate || new Date().toISOString().split("T")[0];
    const duration = parseInt(query.duration, 10) || 5;

    // Calculate return date
    const depDateObj = new Date(departureDate);
    depDateObj.setDate(depDateObj.getDate() + duration);
    const returnDate = depDateObj.toISOString().split("T")[0];

    const flightsQuery = {
      origin,
      destination,
      departureDate,
      returnDate,
      adults: query.adults ? parseInt(query.adults) : 2,
      cabinClass: query.cabinClass || "economy",
    };

    const staysQuery = {
      location: query.latitude
        ? {
            latitude: Number(query.latitude),
            longitude: Number(query.longitude),
            radius: 25,
          }
        : undefined,
      checkInDate: departureDate,
      checkOutDate: returnDate,
      rooms: 1,
      guests: Array(query.adults ? parseInt(query.adults) : 2).fill({ type: 'adult' })
    };

    // Note: StaysIntegration might need actual city code/lat-long, but we'll pass destination as string to see if adapter handles it
    (staysQuery as any).destination = destination;

    const [flightsRes, staysRes] = await Promise.all([
      this.flightsIntegration.search(flightsQuery).catch(() => ({ results: [] })),
      this.staysIntegration.search(staysQuery).catch(() => ({ results: [] }))
    ]);

    const flights = flightsRes.results || [];
    const stays = staysRes.results || [];

    const dynamicPackages: any[] = [];
    
    // Generate up to 10 combinations
    const limit = Math.min(flights.length, stays.length, 10);
    
    for (let i = 0; i < limit; i++) {
      const flight = flights[i];
      const stay = stays[i];
      
      const fPrice = flight.priceWithCommission || flight.price || 0;
      const sPrice = stay.priceWithCommission || stay.cheapestPrice || 0;
      const basePrice = Number(fPrice) + Number(sPrice);
      const discountPercentage = 15; // Dynamic packages get 15% off
      const totalPrice = basePrice * (1 - discountPercentage / 100);
      
      dynamicPackages.push({
        _id: `dyn_${flight.offerId}_${stay.accommodationId}`,
        name: `${stay.name} + Flights`,
        description: `Enjoy a dynamic package combining ${stay.name} and flights with ${flight.airline}.`,
        destination: destination,
        duration: duration,
        stars: stay.rating || 4,
        images: stay.photos?.length ? stay.photos : ["https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=800"],
        inclusions: ["Roundtrip Flights", "Hotel Stay", "Dynamic Discount"],
        isFeatured: false,
        packageType: "hotel+flight",
        basePrice,
        discountPercentage,
        totalPrice,
        flightDetails: flight,
        stayDetails: stay
      });
    }

    // Apply pagination
    const page = parseInt(query.page) || 1;
    const limitPerPage = parseInt(query.limit) || 10;
    const startIndex = (page - 1) * limitPerPage;
    const paginatedDynamic = dynamicPackages.slice(startIndex, startIndex + limitPerPage);

    return paginatedDynamic;
  }

  async findById(id: string): Promise<PackageDocument> {
    const pkg = await this.packageModel
      .findById(id)
      .populate("flight")
      .populate("stay")
      .populate("car")
      .exec();

    if (!pkg) throw new NotFoundException("Package not found");
    return pkg as unknown as PackageDocument;
  }

  async update(id: string, data: any): Promise<PackageDocument> {
    const existing: any = await this.packageModel.findById(id).lean().exec();
    if (!existing) throw new NotFoundException("Deal not found");

    const merged = this.normalise({ ...existing, ...data });
    this.validate(merged);

    const updated = await this.packageModel
        .findByIdAndUpdate(id, { $set: merged }, { new: true })
        .exec();
    if (!updated) throw new NotFoundException('Package not found');
    return updated as unknown as PackageDocument;
  }

  async remove(id: string): Promise<{ success: boolean }> {
    const deleted = await this.packageModel.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundException('Package not found');
    return { success: true };
  }

  /**
   * Everything needed to publish a package to social media: a public URL, a
   * ready-to-post caption, hashtags and native share intents per platform.
   * Instagram has no web share intent, so the caption + image are returned for
   * the client to copy/download (and Web Share on mobile).
   */
  async sharePayload(id: string) {
    const pkg: any = await this.findById(id);
    const base = (process.env.CLIENT_URL || 'https://flybeth.com').replace(/\/+$/, '');
    const url = `${base}/p/${pkg._id}`;

    const price = Number(pkg.totalPrice || pkg.fromPrice || pkg.basePrice || 0);
    const currency = (pkg.currency || 'USD').toUpperCase();
    const symbol = currency === 'NGN' ? '₦' : currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : '$';
    const discount = Number(pkg.discountPercentage || 0);
    const nights = pkg.duration ? `${pkg.duration} night${pkg.duration === 1 ? '' : 's'}` : '';

    const title = discount > 0 ? `${pkg.name} — ${discount}% off` : pkg.name;
    const priceLine = price > 0
      ? `From ${symbol}${price.toLocaleString('en-US', { maximumFractionDigits: 0 })} per person${discount > 0 ? ` (${discount}% off)` : ''}`
      : '';

    const hashedDestination = (pkg.destination || '')
      .split(/[,\s]+/)
      .filter(Boolean)
      .map((part: string) => `#${part.replace(/[^a-zA-Z0-9]/g, '')}`)
      .join(' ');

    const hashtags = ['#Flybeth', '#Travel', '#Holiday', hashedDestination]
      .filter(Boolean)
      .join(' ');

    const captionLines = [
      `✈️ ${title}`,
      pkg.destination ? `📍 ${pkg.destination}${nights ? ` · ${nights}` : ''}` : nights ? `🗓 ${nights}` : '',
      priceLine,
      pkg.description ? `${String(pkg.description).slice(0, 180)}${String(pkg.description).length > 180 ? '…' : ''}` : '',
      '',
      `Book now 👉 ${url}`,
      '',
      hashtags,
    ].filter((line) => line !== '');

    const caption = captionLines.join('\n');
    const encodedUrl = encodeURIComponent(url);
    const encodedText = encodeURIComponent(`${title} — ${priceLine}`.trim());
    const encodedCaption = encodeURIComponent(caption);

    return {
      id: String(pkg._id),
      url,
      title,
      description: pkg.description,
      destination: pkg.destination || '',
      duration: pkg.duration || null,
      price,
      discount,
      currency: 'USD',
      image: (pkg.images && pkg.images[0]) || `${base}/og-package.jpg`,
      images: pkg.images || [],
      hashtags,
      caption,
      platforms: {
        facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
        x: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
        whatsapp: `https://wa.me/?text=${encodedCaption}`,
        linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
        telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
        pinterest: `https://pinterest.com/pin/create/button/?url=${encodedUrl}&description=${encodedText}`,
        email: `mailto:?subject=${encodedText}&body=${encodedCaption}`,
      },
    };
  }

  /**
   * Server-rendered share page. Social crawlers do not run the SPA, so this is
   * the only way a shared link gets a real title/image preview. Humans are sent
   * on to the interactive package page.
   */
  async previewHtml(id: string): Promise<string> {
    const pkg: any = await this.findById(id);
    const base = (process.env.CLIENT_URL || 'https://flybeth.com').replace(/\/+$/, '');
    const appUrl = `${base}/packages/${pkg._id}`;
    const esc = (value: unknown) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const discount = Number(pkg.discountPercentage || 0);
    const price = Number(pkg.totalPrice || pkg.fromPrice || pkg.basePrice || 0);
    const currency = (pkg.currency || 'USD').toUpperCase();
    const symbol = currency === 'NGN' ? '₦' : currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : '$';
    const image = (pkg.images && pkg.images[0]) || `${base}/og-package.jpg`;
    const title = `${pkg.name}${discount > 0 ? ` — ${discount}% off` : ''} | Flybeth`;
    const description = `${pkg.destination ? `${pkg.destination} · ` : ''}${
      pkg.duration ? `${pkg.duration} nights · ` : ''
    }From ${symbol}${price.toLocaleString('en-US', { maximumFractionDigits: 0 })} per person.`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<meta property="og:type" content="product" />
<meta property="og:site_name" content="Flybeth" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:image" content="${esc(image)}" />
<meta property="og:image:alt" content="${esc(pkg.name)}" />
<meta property="og:url" content="${esc(appUrl)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(description)}" />
<meta name="twitter:image" content="${esc(image)}" />
<link rel="canonical" href="${esc(appUrl)}" />
<meta http-equiv="refresh" content="0;url=${esc(appUrl)}" />
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;margin:0;padding:40px;text-align:center;color:#0b1b33}a{color:#0f7b52;font-weight:700}</style>
</head>
<body>
<p>Opening <strong>${esc(pkg.name)}</strong>…</p>
<p><a href="${esc(appUrl)}">Continue to the package</a></p>
<script>location.replace(${JSON.stringify(appUrl)});</script>
</body>
</html>`;
  }

  async findFeatured(type?: string): Promise<PackageDocument[]> {
    const filter: any = { isActive: true, isFeatured: true, isPublished: { $ne: false } };
    if (type && type !== "all") filter.dealType = type;
    return this.packageModel
      .find(filter)
      .populate("flight")
      .populate("stay")
      .populate("car")
      .limit(6)
      .exec();
  }
}
