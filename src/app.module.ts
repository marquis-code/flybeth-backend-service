// src/app.module.ts
import {
  Module,
  NestModule,
  MiddlewareConsumer,
  RequestMethod,
} from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { CacheModule } from "@nestjs/cache-manager";
import { ThrottlerModule } from "@nestjs/throttler";
import { AppThrottlerGuard } from "./common/guards/app-throttler.guard";
import { APP_GUARD, APP_FILTER, APP_INTERCEPTOR } from "@nestjs/core";
import { I18nModule, AcceptLanguageResolver, QueryResolver, HeaderResolver } from 'nestjs-i18n';
import * as path from 'path';

// Config
import appConfig from "./config/app.config";
import { databaseConfig } from "./config/database.config";
import { cacheConfig } from "./config/redis.config";

// Common
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";
import { TransformInterceptor } from "./common/interceptors/transform.interceptor";
import { LoggingInterceptor } from "./common/interceptors/logging.interceptor";
import { TimeoutInterceptor } from "./common/interceptors/timeout.interceptor";
import { JwtAuthGuard } from "./modules/auth/guards/jwt-auth.guard";
import { RolesGuard } from "./common/guards/roles.guard";
import { BotGuardMiddleware } from "./common/middleware/bot-guard.middleware";

// Feature Modules
import { AuthModule } from "./modules/auth/auth.module";

import { EsimsModule } from "./modules/esims/esims.module";
import { UsersModule } from "./modules/users/users.module";
import { TenantsModule } from "./modules/tenants/tenants.module";
import { FlightsModule } from "./modules/flights/flights.module";
import { BookingsModule } from "./modules/bookings/bookings.module";
import { PaymentsModule } from "./modules/payments/payments.module";
import { PassengersModule } from "./modules/passengers/passengers.module";
import { AirportsModule } from "./modules/airports/airports.module";
import { CurrencyModule } from "./modules/currency/currency.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { UploadModule } from "./modules/upload/upload.module";
import { AdminModule } from "./modules/admin/admin.module";
import { AnalyticsModule } from "./modules/analytics/analytics.module";
import { SchedulerModule } from "./modules/scheduler/scheduler.module";
import { SeedModule } from "./modules/seed/seed.module";

import { ChatModule } from "./modules/chat/chat.module";
import { StaysModule } from "./modules/stays/stays.module";
import { TrackingModule } from "./modules/tracking/tracking.module";
import { IntegrationsModule } from "./modules/integrations/integrations.module";
import { PackagesModule } from "./modules/packages/packages.module";
import { PromotionsModule } from "./modules/promotions/promotions.module";
import { DealBookingsModule } from "./modules/deal-bookings/deal-bookings.module";
import { DealOptionsModule } from "./modules/deal-options/deal-options.module";
import { SiteContentModule } from "./modules/site-content/site-content.module";
import { CarsModule } from "./modules/cars/cars.module";
import { CruisesModule } from "./modules/cruises/cruises.module";
import { StaffModule } from "./modules/staff/staff.module";
import { TransfersModule } from "./modules/transfers/transfers.module";
import { ExperiencesModule } from "./modules/experiences/experiences.module";
import { AuditModule } from "./modules/audit/audit.module";
import { AuditInterceptor } from "./modules/audit/audit.interceptor";
import { VoiceAgentModule } from "./modules/voice-agent/voice-agent.module";
import { QueueModule } from "./modules/queue/queue.module";
import { FraudModule } from "./modules/fraud/fraud.module";
import { SystemConfigModule } from "./modules/system-config/system-config.module";
import { AccessControlModule } from "./modules/access-control/access-control.module";
import { MarketingModule } from "./modules/marketing/marketing.module";
import { FinanceModule } from "./modules/finance/finance.module";
import { ItinerariesModule } from "./modules/itineraries/itineraries.module";
import { SupportModule } from "./modules/support/support.module";
import { CouponsModule } from "./modules/coupons/coupons.module";
import { TestimonialsModule } from "./modules/testimonials/testimonials.module";
import { AppController } from "./app.controller";

@Module({
  controllers: [AppController],
  imports: [
    // Global Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig],
      envFilePath: ".env",
    }),

    // Database (MongoDB)
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: databaseConfig,
    }),

    // Caching (Redis)
    CacheModule.registerAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: cacheConfig,
    }),

    // Rate Limiting (Aggressive multi-tier protection)
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const rawTtl = configService.get<number>("app.throttle.ttl", 60000);
        const defaultTtl = rawTtl <= 1000 ? rawTtl * 1000 : rawTtl;
        const defaultLimit = configService.get<number>("app.throttle.limit", 100);
        const authLimit = configService.get<number>("app.throttle.authLimit", 10);
        const searchLimit = configService.get<number>("app.throttle.searchLimit", 30);
        const paymentLimit = configService.get<number>("app.throttle.paymentLimit", 15);

        return {
          throttlers: [
            {
              name: "default",
              ttl: defaultTtl,
              limit: defaultLimit,
            },
            {
              name: "auth",
              ttl: 60000,
              limit: authLimit,
              skipIf: (ctx) => {
                const req = ctx.switchToHttp().getRequest();
                const path = (req?.path || req?.url || "").toLowerCase();
                return !path.includes("/auth/");
              },
            },
            {
              name: "search",
              ttl: 60000,
              limit: searchLimit,
              skipIf: (ctx) => {
                const req = ctx.switchToHttp().getRequest();
                const path = (req?.path || req?.url || "").toLowerCase();
                return !path.includes("/search");
              },
            },
            {
              name: "payment",
              ttl: 60000,
              limit: paymentLimit,
              skipIf: (ctx) => {
                const req = ctx.switchToHttp().getRequest();
                const path = (req?.path || req?.url || "").toLowerCase();
                if (path.includes("webhook")) return true;
                return !path.includes("/payments/") && !path.includes("/bookings");
              },
            },
          ],
          errorMessage:
            "Too many requests. For security reasons, please slow down and try again in a few moments.",
        };
      },
    }),

    // Feature Modules
    AuthModule,
    UsersModule,
    TenantsModule,
    FlightsModule,
    BookingsModule,
    PaymentsModule,
    PassengersModule,
    AirportsModule,
    CurrencyModule,
    NotificationsModule,
    UploadModule,
    AdminModule,
    AnalyticsModule,
    ChatModule,
    StaysModule,
    TrackingModule,
    EsimsModule,
    IntegrationsModule,
    PackagesModule,
    PromotionsModule,
    DealBookingsModule,
    DealOptionsModule,
    SiteContentModule,
    CarsModule,
    CruisesModule,
    StaffModule,
    TransfersModule,
    ExperiencesModule,
    AuditModule,
    VoiceAgentModule,
    FraudModule,
    SystemConfigModule,
    AccessControlModule,
    MarketingModule,
    FinanceModule,
    ItinerariesModule,
    SupportModule,
    CouponsModule,
    TestimonialsModule,

    // Infrastructure
    QueueModule,
    SchedulerModule,
    SeedModule,

    // I18n
    I18nModule.forRoot({
      fallbackLanguage: 'en',
      loaderOptions: {
        path: path.join(__dirname, '/i18n/'),
        watch: true,
      },
      resolvers: [
        { use: QueryResolver, options: ['lang'] },
        AcceptLanguageResolver,
        new HeaderResolver(['x-custom-lang']),
      ],
    }),
  ],
  providers: [
    // Global JWT guard (applies to all routes, @Public() decorator skips)
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // Global rate limiting (Enterprise IP extraction + webhook safety)
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    // Global roles guard
    { provide: APP_GUARD, useClass: RolesGuard },
    // Global exception filter
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    // Global interceptors
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: TimeoutInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(BotGuardMiddleware)
      .forRoutes({ path: "*", method: RequestMethod.ALL });
  }
}
