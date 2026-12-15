// src/modules/seed/seed.module.ts
import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { SeedService } from "./seed.service";
import {
  Airport,
  AirportSchema,
  Airline,
  AirlineSchema,
} from "../airports/schemas/airport.schema";
import {
  BankAccount,
  BankAccountSchema,
} from "../payments/schemas/bank-account.schema";
import { User, UserSchema } from "../users/schemas/user.schema";
import { Department, DepartmentSchema } from "../chat/schemas/department.schema";
import { Package, PackageSchema } from "../packages/schemas/package.schema";
import { Promotion, PromotionSchema } from "../promotions/schemas/promotion.schema";
import { DealOption, DealOptionSchema } from "../deal-options/schemas/deal-option.schema";

import { RoleEntity, RoleSchema } from "../access-control/schemas/role.schema";
import { PermissionEntity, PermissionSchema } from "../access-control/schemas/permission.schema";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Airport.name, schema: AirportSchema },
      { name: Airline.name, schema: AirlineSchema },
      { name: BankAccount.name, schema: BankAccountSchema },
      { name: User.name, schema: UserSchema },
      { name: RoleEntity.name, schema: RoleSchema },
      { name: PermissionEntity.name, schema: PermissionSchema },
      { name: Department.name, schema: DepartmentSchema },
      { name: Package.name, schema: PackageSchema },
      { name: Promotion.name, schema: PromotionSchema },
      { name: DealOption.name, schema: DealOptionSchema },
    ]),
  ],
  providers: [SeedService],
  exports: [SeedService],
})
export class SeedModule {}
