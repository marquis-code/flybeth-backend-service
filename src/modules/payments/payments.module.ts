// src/modules/payments/payments.module.ts
import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { PaypalProvider } from "./providers/paypal.provider";
import { PaystackProvider } from "./providers/paystack.provider";
import { StripeProvider } from "./providers/stripe.provider";
import { CashAppProvider } from "./providers/cashapp.provider";
import { Payment, PaymentSchema } from "./schemas/payment.schema";
import { BankAccount, BankAccountSchema } from "./schemas/bank-account.schema";
import { BookingsModule } from "../bookings/bookings.module";
import { FinanceModule } from "../finance/finance.module";
import { SystemConfigModule } from "../system-config/system-config.module";

import { BnplFactory } from "./bnpl/bnpl.factory";
import { CredpalService } from "./bnpl/services/credpal.service";
import { AffirmService } from "./bnpl/services/affirm.service";
import { KlarnaService } from "./bnpl/services/klarna.service";
import { PaypalFourService } from "./bnpl/services/paypal-four.service";
import { AfterpayService } from "./bnpl/services/afterpay.service";
import { SezzleService } from "./bnpl/services/sezzle.service";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Payment.name, schema: PaymentSchema },
      { name: BankAccount.name, schema: BankAccountSchema },
    ]),
    BookingsModule,
    FinanceModule,
    SystemConfigModule,
  ],
  controllers: [PaymentsController],
  providers: [
    PaymentsService, 
    PaypalProvider, 
    PaystackProvider,
    StripeProvider,
    CashAppProvider,
    BnplFactory,
    CredpalService,
    AffirmService,
    KlarnaService,
    PaypalFourService,
    AfterpayService,
    SezzleService
  ],
  exports: [PaymentsService, BnplFactory, PaystackProvider, StripeProvider, PaypalProvider],
})
export class PaymentsModule {}
