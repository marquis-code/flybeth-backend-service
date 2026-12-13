import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { SiteContent, SiteContentDocument } from "./site-content.schema";
import { SITE_CONTENT_DEFAULTS } from "./site-content.defaults";

@Injectable()
export class SiteContentService implements OnModuleInit {
  private readonly logger = new Logger(SiteContentService.name);

  constructor(
    @InjectModel(SiteContent.name)
    private readonly model: Model<SiteContentDocument>,
  ) {}

  /** Adds any newly shipped keys without touching edited values. */
  async onModuleInit() {
    for (const field of SITE_CONTENT_DEFAULTS) {
      await this.model
        .updateOne(
          { key: field.key },
          {
            $setOnInsert: {
              key: field.key,
              group: field.group,
              label: field.label,
              type: field.type,
              help: field.help || "",
              value: field.value,
              defaultValue: field.value,
              isPublic: true,
            },
          },
          { upsert: true },
        )
        .exec();
    }
    this.logger.log(`Site content keys ready (${SITE_CONTENT_DEFAULTS.length})`);
  }

  /** Public map of key → value, used by the website. */
  async publicMap(): Promise<Record<string, any>> {
    const rows = await this.model.find({ isPublic: true }).lean().exec();
    return rows.reduce((acc: Record<string, any>, row: any) => {
      acc[row.key] = row.value;
      return acc;
    }, {});
  }

  /** Grouped list with labels so the admin can render a form. */
  async adminList() {
    const rows = await this.model.find().sort({ group: 1, label: 1 }).lean().exec();
    const groups: Record<string, any[]> = {};
    for (const row of rows as any[]) {
      if (!groups[row.group]) groups[row.group] = [];
      groups[row.group].push({
        key: row.key,
        label: row.label,
        type: row.type,
        help: row.help,
        value: row.value,
        defaultValue: row.defaultValue,
        updatedAt: row.updatedAt,
      });
    }
    return Object.entries(groups).map(([group, fields]) => ({ group, fields }));
  }

  async bulkUpdate(entries: Array<{ key: string; value: any }>) {
    const allowed = new Set(SITE_CONTENT_DEFAULTS.map((field) => field.key));
    let updated = 0;
    for (const entry of entries) {
      if (!entry || !allowed.has(entry.key)) continue;
      await this.model.updateOne({ key: entry.key }, { $set: { value: entry.value } }).exec();
      updated += 1;
    }
    return { updated };
  }

  async reset(keys?: string[]) {
    const targets = keys && keys.length ? keys : SITE_CONTENT_DEFAULTS.map((f) => f.key);
    for (const key of targets) {
      const field = SITE_CONTENT_DEFAULTS.find((f) => f.key === key);
      if (!field) continue;
      await this.model.updateOne({ key }, { $set: { value: field.value } }).exec();
    }
    return { reset: targets.length };
  }
}
