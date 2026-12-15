import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { Promotion, PromotionDocument } from "./schemas/promotion.schema";
import { PROMOTION_SAMPLES } from "./promotions.samples";

@Injectable()
export class PromotionsService {
  constructor(
    @InjectModel(Promotion.name) private model: Model<PromotionDocument>,
  ) {}

  /** Active, in-window promotions for the public site. */
  async publicList(placement?: string) {
    const now = new Date();
    const filter: any = {
      isActive: true,
      $and: [
        { $or: [{ startsAt: { $exists: false } }, { startsAt: null }, { startsAt: { $lte: now } }] },
        { $or: [{ endsAt: { $exists: false } }, { endsAt: null }, { endsAt: { $gte: now } }] },
      ],
    };
    if (placement) filter.placement = placement;
    return this.model.find(filter).sort({ order: 1, createdAt: -1 }).lean().exec();
  }

  async adminList(placement?: string) {
    const filter: any = {};
    if (placement) filter.placement = placement;
    return this.model.find(filter).sort({ placement: 1, order: 1, createdAt: -1 }).lean().exec();
  }

  /** Re-inserts any missing sample promotions (matched on placement + title). */
  async seedSamples() {
    const existing = await this.model.find({ placement: { $in: ["home-strip", "app-banner"] } }).lean().exec();
    const have = new Set(existing.map((p: any) => `${p.placement}::${p.title}`));
    let inserted = 0;
    for (const sample of PROMOTION_SAMPLES) {
      if (have.has(`${sample.placement}::${sample.title}`)) continue;
      await this.model.create(sample);
      inserted += 1;
    }
    return { inserted, skipped: PROMOTION_SAMPLES.length - inserted };
  }

  /** Removes only the shipped sample promotions. */
  async removeSamples() {
    const titles = PROMOTION_SAMPLES.map((p: any) => p.title);
    const res = await this.model.deleteMany({ title: { $in: titles } }).exec();
    return { removed: res.deletedCount || 0 };
  }

  async create(data: any) {
    if (!data?.title?.trim()) throw new NotFoundException("A promotion needs a title");
    return this.model.create({
      ...data,
      order: Number(data.order) || 0,
      isActive: data.isActive !== false,
    });
  }

  async update(id: string, data: any) {
    const updated = await this.model
      .findByIdAndUpdate(id, { $set: { ...data, order: Number(data.order) || 0 } }, { new: true })
      .exec();
    if (!updated) throw new NotFoundException("Promotion not found");
    return updated;
  }

  async remove(id: string) {
    const deleted = await this.model.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundException("Promotion not found");
    return { success: true };
  }
}
