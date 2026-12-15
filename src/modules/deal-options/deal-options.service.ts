import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { DealOption, DealOptionDocument } from "./schemas/deal-option.schema";
import { DEAL_OPTION_SAMPLES } from "./deal-options.samples";

@Injectable()
export class DealOptionsService {
  constructor(@InjectModel(DealOption.name) private model: Model<DealOptionDocument>) {}

  async publicList(group?: string) {
    const filter: any = { isActive: true };
    if (group) filter.group = group;
    return this.model.find(filter).sort({ group: 1, order: 1, createdAt: 1 }).lean().exec();
  }

  async adminList(group?: string) {
    const filter: any = {};
    if (group && group !== "all") filter.group = group;
    return this.model.find(filter).sort({ group: 1, order: 1, createdAt: 1 }).lean().exec();
  }

  async create(data: any) {
    if (!data?.label?.trim()) throw new NotFoundException("An option needs a label");
    return this.model.create({
      ...data,
      group: data.group === "protect" ? "protect" : "customise",
      price: Math.max(0, Number(data.price) || 0),
      per: data.per === "booking" ? "booking" : "person",
      order: Number(data.order) || 0,
      isActive: data.isActive !== false,
    });
  }

  async update(id: string, data: any) {
    const updated = await this.model
      .findByIdAndUpdate(
        id,
        {
          $set: {
            ...data,
            group: data.group === "protect" ? "protect" : "customise",
            price: Math.max(0, Number(data.price) || 0),
            per: data.per === "booking" ? "booking" : "person",
            order: Number(data.order) || 0,
          },
        },
        { new: true },
      )
      .exec();
    if (!updated) throw new NotFoundException("Option not found");
    return updated;
  }

  async remove(id: string) {
    const deleted = await this.model.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundException("Option not found");
    return { success: true };
  }

  async seedSamples() {
    const existing = await this.model.find({}, { label: 1, group: 1 }).lean().exec();
    const have = new Set(existing.map((o: any) => `${o.group}::${o.label}`));
    let inserted = 0;
    for (const sample of DEAL_OPTION_SAMPLES) {
      if (have.has(`${sample.group}::${sample.label}`)) continue;
      await this.model.create(sample);
      inserted += 1;
    }
    return { inserted, skipped: DEAL_OPTION_SAMPLES.length - inserted };
  }

  async removeSamples() {
    const labels = DEAL_OPTION_SAMPLES.map((s: any) => s.label);
    const res = await this.model.deleteMany({ label: { $in: labels } }).exec();
    return { removed: res.deletedCount || 0 };
  }
}
