import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { DealBookingsController } from "./deal-bookings.controller";
import { DealBookingsService } from "./deal-bookings.service";
import { DealBooking, DealBookingSchema } from "./schemas/deal-booking.schema";
import { Package, PackageSchema } from "../packages/schemas/package.schema";
import { PaymentsModule } from "../payments/payments.module";
import { DealOptionsModule } from "../deal-options/deal-options.module";
import { CurrencyModule } from "../currency/currency.module";
import { CouponsModule } from "../coupons/coupons.module";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DealBooking.name, schema: DealBookingSchema },
      { name: Package.name, schema: PackageSchema },
    ]),
    PaymentsModule,
    DealOptionsModule,
    CurrencyModule,
    CouponsModule,
  ],
  controllers: [DealBookingsController],
  providers: [DealBookingsService],
  exports: [DealBookingsService],
})
export class DealBookingsModule {}
