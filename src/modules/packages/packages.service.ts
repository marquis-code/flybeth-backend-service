// src/modules/packages/packages.service.ts
import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { Package, PackageDocument } from "./schemas/package.schema";
import { FlightsIntegrationService } from "../integrations/flights-integration.service";
import { StaysIntegrationService } from "../integrations/stays-integration.service";

@Injectable()
export class PackagesService {
  constructor(
    @InjectModel(Package.name) private packageModel: Model<PackageDocument>,
    private flightsIntegration: FlightsIntegrationService,
    private staysIntegration: StaysIntegrationService,
  ) {}

  async create(createPackageDto: any): Promise<PackageDocument> {
    // Calculate total price based on inputs (simplified logic)
    const discountFactor = 1 - (createPackageDto.discountPercentage || 0) / 100;
    const totalPrice = createPackageDto.basePrice * discountFactor;

    const newPackage = new this.packageModel({
      ...createPackageDto,
      totalPrice,
    });
    return newPackage.save();
  }

  async findAll(query: any): Promise<PackageDocument[]> {
    const filter: any = { isActive: true };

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
    const updated = await this.packageModel
        .findByIdAndUpdate(id, { $set: data }, { new: true })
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

    const price = Number(pkg.totalPrice ?? pkg.basePrice ?? 0);
    const discount = Number(pkg.discountPercentage || 0);
    const nights = pkg.duration ? `${pkg.duration} night${pkg.duration === 1 ? '' : 's'}` : '';

    const title = discount > 0 ? `${pkg.name} — ${discount}% off` : pkg.name;
    const priceLine = price > 0
      ? `From $${price.toLocaleString('en-US', { maximumFractionDigits: 0 })} per person${discount > 0 ? ` (${discount}% off)` : ''}`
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
    const price = Number(pkg.totalPrice ?? pkg.basePrice ?? 0);
    const image = (pkg.images && pkg.images[0]) || `${base}/og-package.jpg`;
    const title = `${pkg.name}${discount > 0 ? ` — ${discount}% off` : ''} | Flybeth`;
    const description = `${pkg.destination ? `${pkg.destination} · ` : ''}${
      pkg.duration ? `${pkg.duration} nights · ` : ''
    }From $${price.toLocaleString('en-US', { maximumFractionDigits: 0 })} per person.`;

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

  async findFeatured(): Promise<PackageDocument[]> {
    return this.packageModel
      .find({ isActive: true, isFeatured: true })
      .populate("flight")
      .populate("stay")
      .populate("car")
      .limit(6)
      .exec();
  }
}
