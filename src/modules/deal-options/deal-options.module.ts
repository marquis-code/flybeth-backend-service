import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { DealOptionsController } from "./deal-options.controller";
import { DealOptionsService } from "./deal-options.service";
import { DealOption, DealOptionSchema } from "./schemas/deal-option.schema";

@Module({
  imports: [MongooseModule.forFeature([{ name: DealOption.name, schema: DealOptionSchema }])],
  controllers: [DealOptionsController],
  providers: [DealOptionsService],
  exports: [DealOptionsService],
})
export class DealOptionsModule {}
