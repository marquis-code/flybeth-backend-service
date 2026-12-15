// src/modules/seed/seed.service.ts
import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  Airport,
  AirportDocument,
  Airline,
  AirlineDocument,
} from "../airports/schemas/airport.schema";
import {
  BankAccount,
  BankAccountDocument,
} from "../payments/schemas/bank-account.schema";
import { User, UserDocument } from "../users/schemas/user.schema";
import { Role } from "../../common/constants/roles.constant";
import { hashPassword } from "../../common/utils/crypto.util";

import { RoleEntity, RoleDocument } from "../access-control/schemas/role.schema";
import { PermissionEntity, PermissionDocument } from "../access-control/schemas/permission.schema";
import { Department, DepartmentDocument } from "../chat/schemas/department.schema";
import { Package, PackageDocument } from "../packages/schemas/package.schema";
import { DEAL_SEEDS } from "../packages/deals.seed";
import { Promotion, PromotionDocument } from "../promotions/schemas/promotion.schema";
import { PROMOTION_SAMPLES } from "../promotions/promotions.samples";
import { DealOption, DealOptionDocument } from "../deal-options/schemas/deal-option.schema";
import { DEAL_OPTION_SAMPLES } from "../deal-options/deal-options.samples";

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectModel(Airport.name) private airportModel: Model<AirportDocument>,
    @InjectModel(Airline.name) private airlineModel: Model<AirlineDocument>,
    @InjectModel(BankAccount.name)
    private bankAccountModel: Model<BankAccountDocument>,
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @InjectModel(RoleEntity.name) private roleModel: Model<RoleDocument>,
    @InjectModel(PermissionEntity.name)
    private permissionModel: Model<PermissionDocument>,
    @InjectModel(Department.name) private departmentModel: Model<DepartmentDocument>,
    @InjectModel(Package.name) private packageModel: Model<PackageDocument>,
    @InjectModel(Promotion.name) private promotionModel: Model<PromotionDocument>,
    @InjectModel(DealOption.name) private dealOptionModel: Model<DealOptionDocument>,
  ) {}

  async onModuleInit() {
    // Ops scripts (e.g. refreshing email templates) bootstrap the app context,
    // which would otherwise re-run every seed — including resetting the
    // super-admin password. SKIP_SEED lets those scripts run safely.
    if (String(process.env.SKIP_SEED).toLowerCase() === 'true') {
      this.logger.warn('SKIP_SEED=true — automatic seeding skipped');
      return;
    }
    await this.seedPermissions();
    await this.seedRoles();
    await this.seedAirports();
    await this.seedAirlines();
    await this.seedBankAccounts();
    await this.seedAdminUser();
    await this.seedSecondaryAdmin();
    await this.seedDeals();
    await this.seedPromotions();
    await this.seedDealOptions();
    await this.seedSocialManager();
    await this.seedDepartments();
  }

  private async seedDepartments() {
    const count = await this.departmentModel.countDocuments().exec();
    if (count > 0) return;

    const departments = [
      { name: "Flight Booking", slug: "flight_booking", description: "Assistance with flight reservations and ticketing", isActive: true, members: [] },
      { name: "Hotel & Stays", slug: "hotel_booking", description: "Assistance with hotel and accommodation bookings", isActive: true, members: [] },
      { name: "Cancellations & Refunds", slug: "cancellations", description: "Processing of cancellations and refund requests", isActive: true, members: [] },
      { name: "Visa & Advisory", slug: "visa_advisory", description: "Visa processing and travel advisory services", isActive: true, members: [] },
      { name: "Tour Packages", slug: "tour_packages", description: "Assistance with holiday packages and tours", isActive: true, members: [] },
      { name: "Billing & Finance", slug: "billing", description: "Payment issues, invoices, and billing inquiries", isActive: true, members: [] },
      { name: "Technical Support", slug: "technical_support", description: "Platform bugs, account access, and tech issues", isActive: true, members: [] },
      { name: "General Inquiries", slug: "general", description: "General travel questions and support", isActive: true, members: [] },
    ];

    await this.departmentModel.insertMany(departments);
    this.logger.log(`Seeded ${departments.length} support departments`);
  }

  private async seedPermissions() {
    const permissions = [
      { name: 'View Dashboard', key: 'view_dashboard', category: 'General', description: 'Access to system overview and metrics' },
      { name: 'Manage Agents', key: 'manage_agents', category: 'Infrastructure', description: 'Create, edit and suspend agency accounts' },
      { name: 'Manage Tenants', key: 'manage_tenants', category: 'Infrastructure', description: 'Control multi-tenant white-label portals' },
      { name: 'Manage Team', key: 'manage_team', category: 'Security', description: 'Manage internal admin and staff accounts' },
      { name: 'View Bookings', key: 'view_bookings', category: 'Operations', description: 'Monitor and search platform-wide transactions' },
      { name: 'Audit Revenue', key: 'audit_revenue', category: 'Finance', description: 'Access financial ledgers and settlement tools' },
      { name: 'Manage Storage', key: 'manage_storage', category: 'General', description: 'Manage asset library and file uploads' },
      { name: 'Manage Emails', key: 'manage_emails', category: 'Marketing', description: 'Edit system notification blueprints' },
      { name: 'Manage Campaigns', key: 'manage_campaigns', category: 'Marketing', description: 'Orchestrate marketing email blasts' },
      { name: 'Manage Fraud', key: 'manage_fraud', category: 'Security', description: 'Access security signals and risk modules' },
      { name: 'Manage Roles', key: 'manage_roles', category: 'Security', description: 'Define security tiers and permissions' },
      { name: 'Manage Settings', key: 'manage_settings', category: 'General', description: 'Configure global platform parameters' },
      { name: 'Invite Members', key: 'invite_members', category: 'Security', description: 'Trigger team invitation logic' },
      { name: 'Manage Commissions', key: 'manage_commissions', category: 'Finance', description: 'Set airline pricing overrides' },
      { name: 'Manage Packages', key: 'manage_packages', category: 'Marketing', description: 'Create, edit and share holiday packages' },
    ];

    // Upsert so newly added permissions reach existing databases.
    for (const permission of permissions) {
      await this.permissionModel.updateOne(
        { key: permission.key },
        { $set: permission },
        { upsert: true },
      );
    }
    this.logger.log(`Synchronized ${permissions.length} granular permissions`);
  }

  private async seedRoles() {
    const allPerms = await this.permissionModel.find().exec();
    const allKeys = allPerms.map(p => p.key);

    const roles = [
      {
        name: Role.SUPER_ADMIN,
        description: 'Ultimate system control. Unrestricted access to all modules.',
        permissions: allKeys,
        isDefault: true,
      },
      {
        name: Role.STAFF,
        description: 'Standard operational access for platform employees.',
        permissions: ['access_admin_panel', 'view_dashboard', 'view_bookings', 'manage_agents', 'manage_emails'],
        isDefault: true,
      },
      {
        name: Role.AGENT,
        description: 'Agency account for travel professionals.',
        permissions: ['view_dashboard', 'view_bookings'],
        isDefault: true,
      },
      {
        name: Role.CUSTOMER,
        description: 'Standard end-user account for travel bookings.',
        permissions: [],
        isDefault: true,
      },
      {
        name: 'travel_consultant',
        description: 'Expert advisor for travel itineraries, bookings, and customer inquiries.',
        permissions: ['access_admin_panel', 'view_dashboard', 'view_bookings', 'invite_members'],
        isDefault: true,
      },
      {
        name: 'ticketing_officer',
        description: 'Handles issuance, reissues, and refunds for flight tickets.',
        permissions: ['access_admin_panel', 'view_dashboard', 'view_bookings'],
        isDefault: true,
      },
      {
        name: 'accountant',
        description: 'Manages financial records, commissions, and revenue auditing.',
        permissions: ['access_admin_panel', 'view_dashboard', 'audit_revenue', 'manage_commissions'],
        isDefault: true,
      },
      {
        name: 'marketing_manager',
        description: 'Orchestrates email campaigns and promotions.',
        permissions: ['access_admin_panel', 'view_dashboard', 'manage_emails', 'manage_campaigns'],
        isDefault: true,
      },
      {
        name: 'support_representative',
        description: 'Resolves customer and agent disputes, refunds, and support tickets.',
        permissions: ['access_admin_panel', 'view_dashboard', 'view_bookings'],
        isDefault: true,
      },
      {
        name: 'social_media_manager',
        description: 'Creates and manages holiday packages and shares them across social media.',
        permissions: ['access_admin_panel', 'manage_packages'],
        isDefault: true,
      },
      {
        name: 'b2b_sales_executive',
        description: 'Onboards and manages sub-agents and B2B corporate clients.',
        permissions: ['access_admin_panel', 'view_dashboard', 'manage_agents', 'manage_tenants'],
        isDefault: true,
      }
    ];

    for (const r of roles) {
      await this.roleModel.updateOne({ name: r.name }, { $set: r }, { upsert: true });
    }
    this.logger.log(`Synchronized ${roles.length} system roles`);
    
    // Remediation: Fix existing users with string roles
    const usersWithLegacyRoles = await this.userModel.find({ role: { $type: 'string' } }).exec();
    for (const user of usersWithLegacyRoles) {
      const roleName = user.role as any;
      const roleEntity = await this.roleModel.findOne({ name: roleName }).exec();
      if (roleEntity) {
        await this.userModel.updateOne({ _id: user._id }, { role: roleEntity._id });
        this.logger.log(`Remediated legacy role for ${user.email}: ${roleName} -> ${roleEntity._id}`);
      }
    }
  }

  private async seedAirports() {
    const count = await this.airportModel.countDocuments().exec();
    if (count > 0) return;

    const airports = [
      {
        code: "LOS",
        name: "Murtala Muhammed International Airport",
        city: "Lagos",
        country: "Nigeria",
        lat: 6.5774,
        lng: 3.3214,
        timezone: "Africa/Lagos",
      },
      {
        code: "ABV",
        name: "Nnamdi Azikiwe International Airport",
        city: "Abuja",
        country: "Nigeria",
        lat: 9.0069,
        lng: 7.2632,
        timezone: "Africa/Lagos",
      },
      {
        code: "LHR",
        name: "London Heathrow Airport",
        city: "London",
        country: "United Kingdom",
        lat: 51.47,
        lng: -0.4543,
        timezone: "Europe/London",
      },
      {
        code: "JFK",
        name: "John F. Kennedy International Airport",
        city: "New York",
        country: "United States",
        lat: 40.6413,
        lng: -73.7781,
        timezone: "America/New_York",
      },
      {
        code: "DXB",
        name: "Dubai International Airport",
        city: "Dubai",
        country: "UAE",
        lat: 25.2528,
        lng: 55.3644,
        timezone: "Asia/Dubai",
      },
      {
        code: "CDG",
        name: "Charles de Gaulle Airport",
        city: "Paris",
        country: "France",
        lat: 49.0097,
        lng: 2.5479,
        timezone: "Europe/Paris",
      },
      {
        code: "AMS",
        name: "Amsterdam Schiphol Airport",
        city: "Amsterdam",
        country: "Netherlands",
        lat: 52.3105,
        lng: 4.7683,
        timezone: "Europe/Amsterdam",
      },
      {
        code: "FRA",
        name: "Frankfurt Airport",
        city: "Frankfurt",
        country: "Germany",
        lat: 50.0379,
        lng: 8.5622,
        timezone: "Europe/Berlin",
      },
      {
        code: "SIN",
        name: "Singapore Changi Airport",
        city: "Singapore",
        country: "Singapore",
        lat: 1.3644,
        lng: 103.9915,
        timezone: "Asia/Singapore",
      },
      {
        code: "NBO",
        name: "Jomo Kenyatta International Airport",
        city: "Nairobi",
        country: "Kenya",
        lat: -1.3192,
        lng: 36.9278,
        timezone: "Africa/Nairobi",
      },
      {
        code: "ACC",
        name: "Kotoka International Airport",
        city: "Accra",
        country: "Ghana",
        lat: 5.6052,
        lng: -0.1668,
        timezone: "Africa/Accra",
      },
      {
        code: "CPT",
        name: "Cape Town International Airport",
        city: "Cape Town",
        country: "South Africa",
        lat: -33.9649,
        lng: 18.6017,
        timezone: "Africa/Johannesburg",
      },
      {
        code: "JNB",
        name: "O.R. Tambo International Airport",
        city: "Johannesburg",
        country: "South Africa",
        lat: -26.1392,
        lng: 28.246,
        timezone: "Africa/Johannesburg",
      },
      {
        code: "CAI",
        name: "Cairo International Airport",
        city: "Cairo",
        country: "Egypt",
        lat: 30.1219,
        lng: 31.4056,
        timezone: "Africa/Cairo",
      },
      {
        code: "IST",
        name: "Istanbul Airport",
        city: "Istanbul",
        country: "Turkey",
        lat: 41.2753,
        lng: 28.7519,
        timezone: "Europe/Istanbul",
      },
      {
        code: "ADD",
        name: "Bole International Airport",
        city: "Addis Ababa",
        country: "Ethiopia",
        lat: 8.9779,
        lng: 38.7993,
        timezone: "Africa/Addis_Ababa",
      },
      {
        code: "LAX",
        name: "Los Angeles International Airport",
        city: "Los Angeles",
        country: "United States",
        lat: 33.9425,
        lng: -118.4081,
        timezone: "America/Los_Angeles",
      },
      {
        code: "ORD",
        name: "O'Hare International Airport",
        city: "Chicago",
        country: "United States",
        lat: 41.9742,
        lng: -87.9073,
        timezone: "America/Chicago",
      },
      {
        code: "HND",
        name: "Haneda Airport",
        city: "Tokyo",
        country: "Japan",
        lat: 35.5494,
        lng: 139.7798,
        timezone: "Asia/Tokyo",
      },
      {
        code: "PEK",
        name: "Beijing Capital International Airport",
        city: "Beijing",
        country: "China",
        lat: 40.0799,
        lng: 116.6031,
        timezone: "Asia/Shanghai",
      },
      {
        code: "BOM",
        name: "Chhatrapati Shivaji Maharaj International Airport",
        city: "Mumbai",
        country: "India",
        lat: 19.0896,
        lng: 72.8656,
        timezone: "Asia/Kolkata",
      },
      {
        code: "PHC",
        name: "Port Harcourt International Airport",
        city: "Port Harcourt",
        country: "Nigeria",
        lat: 5.0151,
        lng: 6.9496,
        timezone: "Africa/Lagos",
      },
      {
        code: "KAN",
        name: "Mallam Aminu Kano International Airport",
        city: "Kano",
        country: "Nigeria",
        lat: 12.0476,
        lng: 8.5247,
        timezone: "Africa/Lagos",
      },
      {
        code: "ENU",
        name: "Akanu Ibiam International Airport",
        city: "Enugu",
        country: "Nigeria",
        lat: 6.4743,
        lng: 7.562,
        timezone: "Africa/Lagos",
      },
      {
        code: "ATL",
        name: "Hartsfield-Jackson Atlanta International Airport",
        city: "Atlanta",
        country: "United States",
        lat: 33.6407,
        lng: -84.4277,
        timezone: "America/New_York",
      },
    ];

    await this.airportModel.insertMany(airports);
    this.logger.log(`Seeded ${airports.length} airports`);
  }

  private async seedAirlines() {
    const count = await this.airlineModel.countDocuments().exec();
    if (count > 0) return;

    const airlines = [
      { code: "W3", name: "Arik Air", country: "Nigeria", isActive: true },
      { code: "P4", name: "Air Peace", country: "Nigeria", isActive: true },
      { code: "VK", name: "Value Jet", country: "Nigeria", isActive: true },
      {
        code: "QR",
        name: "Green Africa Airways",
        country: "Nigeria",
        isActive: true,
      },
      {
        code: "ET",
        name: "Ethiopian Airlines",
        country: "Ethiopia",
        isActive: true,
      },
      { code: "KQ", name: "Kenya Airways", country: "Kenya", isActive: true },
      {
        code: "SA",
        name: "South African Airways",
        country: "South Africa",
        isActive: true,
      },
      { code: "MS", name: "EgyptAir", country: "Egypt", isActive: true },
      {
        code: "AT",
        name: "Royal Air Maroc",
        country: "Morocco",
        isActive: true,
      },
      {
        code: "BA",
        name: "British Airways",
        country: "United Kingdom",
        isActive: true,
      },
      { code: "EK", name: "Emirates", country: "UAE", isActive: true },
      { code: "QR2", name: "Qatar Airways", country: "Qatar", isActive: true },
      {
        code: "TK",
        name: "Turkish Airlines",
        country: "Turkey",
        isActive: true,
      },
      {
        code: "KL",
        name: "KLM Royal Dutch Airlines",
        country: "Netherlands",
        isActive: true,
      },
      { code: "AF", name: "Air France", country: "France", isActive: true },
      { code: "LH", name: "Lufthansa", country: "Germany", isActive: true },
      {
        code: "AA",
        name: "American Airlines",
        country: "United States",
        isActive: true,
      },
      {
        code: "DL",
        name: "Delta Air Lines",
        country: "United States",
        isActive: true,
      },
      {
        code: "UA",
        name: "United Airlines",
        country: "United States",
        isActive: true,
      },
      {
        code: "SQ",
        name: "Singapore Airlines",
        country: "Singapore",
        isActive: true,
      },
    ];

    await this.airlineModel.insertMany(airlines);
    this.logger.log(`Seeded ${airlines.length} airlines`);
  }
  private async seedBankAccounts() {
    const count = await this.bankAccountModel.countDocuments().exec();
    if (count > 0) return;

    const accounts = [
      {
        bankName: "Access Bank",
        accountNumber: "1810000001",
        accountName: "FLYBETH TRAVELS LIMITED",
        beneficiaryName: "Flybeth Travels",
        currency: "NGN",
        isActive: true,
        logo: "https://companieslogo.com/img/orig/ACCESS.LG-38c3664d.png",
      },
      {
        bankName: "GTBank",
        accountNumber: "1810000002",
        accountName: "FLYBETH COLLECTIONS",
        beneficiaryName: "Flybeth Collections",
        currency: "NGN",
        isActive: true,
        logo: "https://vantagepay.io/wp-content/uploads/2022/01/GTBank-Logo.png",
      },
      {
        bankName: "Wema Bank",
        accountNumber: "1810000003",
        accountName: "FLYBETH COLLECTIONS",
        beneficiaryName: "Flybeth Collections",
        currency: "NGN",
        isActive: true,
        logo: "https://upload.wikimedia.org/wikipedia/en/2/2a/Wema_Bank_Logo.png",
      },
      {
        bankName: "Wells Fargo",
        accountNumber: "7288447936",
        accountName: "FLYBETH LLC",
        beneficiaryName: "Flybeth LLC",
        currency: "USD",
        isActive: true,
        logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b3/Wells_Fargo_Bank.svg/1200px-Wells_Fargo_Bank.svg.png",
      },
    ];

    await this.bankAccountModel.insertMany(accounts);
    this.logger.log(`Seeded ${accounts.length} bank accounts`);
  }

  /**
   * Extra super admin for the platform owner. Created only when missing so a
   * password changed in the UI is never overwritten by a reseed.
   */
  /**
   * Inserts the curated launch deals once. Matched on slug so admin edits are
   * never overwritten and deleted deals are not resurrected once edited.
   */
  /** Inserts the launch promotions once (matched on placement + title). */
  /** Inserts the sample checkout options once. */
  private async seedDealOptions() {
    const existing = await this.dealOptionModel.find({}, { group: 1, label: 1 }).lean().exec();
    const have = new Set(existing.map((o: any) => `${o.group}::${o.label}`));
    let inserted = 0;
    for (const sample of DEAL_OPTION_SAMPLES) {
      if (have.has(`${sample.group}::${sample.label}`)) continue;
      await this.dealOptionModel.create(sample);
      inserted += 1;
    }
    if (inserted) this.logger.log(`Seeded ${inserted} deal options`);
  }

  private async seedPromotions() {
    const existing = await this.promotionModel.find({}, { placement: 1, title: 1 }).lean().exec();
    const have = new Set(existing.map((p: any) => `${p.placement}::${p.title}`));
    let inserted = 0;
    for (const sample of PROMOTION_SAMPLES) {
      if (have.has(`${sample.placement}::${sample.title}`)) continue;
      await this.promotionModel.create(sample);
      inserted += 1;
    }
    if (inserted) this.logger.log(`Seeded ${inserted} sample promotions`);
  }

  private async seedDeals() {
    const existing = await this.packageModel
      .find({ slug: { $in: DEAL_SEEDS.map((d: any) => d.slug) } }, { slug: 1 })
      .lean()
      .exec();
    const have = new Set(existing.map((d: any) => d.slug));

    let inserted = 0;
    for (const deal of DEAL_SEEDS) {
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
    if (inserted) this.logger.log(`Seeded ${inserted} curated deals`);
  }

  private async seedSecondaryAdmin() {
    const email = 'markeyz.code@gmail.com';
    const role = await this.roleModel.findOne({ name: Role.SUPER_ADMIN }).exec();
    if (!role) return;

    const existing = await this.userModel.findOne({ email }).exec();
    if (existing) {
      await this.userModel.updateOne(
        { _id: existing._id },
        { $set: { role: role._id, isVerified: true, isActive: true } },
      ).exec();
      return;
    }

    await this.userModel.create({
      email,
      password: await hashPassword('Flybeth2026@'),
      firstName: 'Markeyz',
      lastName: 'Code',
      phone: '',
      role: role._id,
      isVerified: true,
      isActive: true,
      firstLogin: true,
    });
    this.logger.log(`Seeded secondary super admin: ${email}`);
  }

  private async seedSocialManager() {
    const email = 'media.flybeth@gmail.com';
    const existing = await this.userModel.findOne({ email }).exec();
    const role = await this.roleModel.findOne({ name: 'social_media_manager' }).exec();
    if (!role) {
      this.logger.warn('social_media_manager role missing — skipping social manager seed');
      return;
    }
    if (existing) {
      await this.userModel.updateOne({ _id: existing._id }, { role: role._id }).exec();
      return;
    }
    await this.userModel.create({
      email,
      password: await hashPassword('Social@2026!'),
      firstName: 'Social Media',
      lastName: 'Manager',
      phone: '',
      role: role._id,
      isVerified: true,
      isActive: true,
      firstLogin: false,
    });
    this.logger.log('Seeded social media manager: media.flybeth@gmail.com');
  }

  private async seedAgentUser() {
    const existingAgent = await this.userModel
      .findOne({ email: "agent@flybeth.com" })
      .exec();
    if (existingAgent) return;

    const agentRole = await this.roleModel.findOne({ name: Role.AGENT }).exec();
    const hashedPassword = await hashPassword("Agent@2026!");

    const agent = new this.userModel({
      email: "agent@flybeth.com",
      password: hashedPassword,
      firstName: "Flybeth",
      lastName: "Agent",
      phone: "+2348000000000",
      role: agentRole?._id,
      isVerified: true,
      isActive: true,
      firstLogin: false,
      preferences: {
        currency: "NGN",
        language: "en",
        emailNotifications: true,
        pushNotifications: true,
      },
    });

    await agent.save();
    this.logger.log("Seeded default agent user: agent@flybeth.com");
  }

  private async seedAdminUser() {
    const email = "abahmarquis@gmail.com";
    const existingAdmin = await this.userModel.findOne({ email }).exec();
    
    if (existingAdmin) {
      this.logger.log(`Admin user ${email} already exists. Updating password.`);
      const hashedPassword = await hashPassword("Miles1999@");
      await this.userModel.updateOne({ _id: existingAdmin._id }, { password: hashedPassword });
      return;
    }

    const adminRole = await this.roleModel.findOne({ name: Role.SUPER_ADMIN }).exec();
    const hashedPassword = await hashPassword("Miles1999@");

    const admin = new this.userModel({
      email,
      password: hashedPassword,
      firstName: "Abah",
      lastName: "Marquis",
      phone: "+2348000000001",
      role: adminRole?._id,
      isVerified: true,
      isActive: true,
      firstLogin: false,
      preferences: {
        currency: "NGN",
        language: "en",
        emailNotifications: true,
        pushNotifications: true,
      },
    });

    await admin.save();
    this.logger.log(`Seeded default admin user: ${email}`);
  }

  private async seedCustomerUser() {
    const existingUser = await this.userModel
      .findOne({ email: "user@flybeth.com" })
      .exec();
    if (existingUser) return;

    const customerRole = await this.roleModel.findOne({ name: Role.CUSTOMER }).exec();
    const hashedPassword = await hashPassword("User@2026!");

    const user = new this.userModel({
      email: "user@flybeth.com",
      password: hashedPassword,
      firstName: "Flybeth",
      lastName: "User",
      phone: "+2348000000002",
      role: customerRole?._id,
      isVerified: true,
      isActive: true,
      firstLogin: false,
      preferences: {
        currency: "NGN",
        language: "en",
        emailNotifications: true,
        pushNotifications: true,
      },
    });

    await user.save();
    this.logger.log("Seeded default customer user: user@flybeth.com");
  }

  private async seedTestUser() {
    const email = "markeyz.code@gmail.com";
    const existingUser = await this.userModel.findOne({ email }).exec();
    
    if (existingUser) {
      this.logger.log(`Test user ${email} already exists. Updating password.`);
      const hashedPassword = await hashPassword("Miles1999@");
      await this.userModel.updateOne({ _id: existingUser._id }, { password: hashedPassword, isVerified: true, isActive: true });
      return;
    }

    const customerRole = await this.roleModel.findOne({ name: Role.CUSTOMER }).exec();
    const hashedPassword = await hashPassword("Miles1999@");

    const user = new this.userModel({
      email,
      password: hashedPassword,
      firstName: "Markeyz",
      lastName: "Code",
      phone: "+2348000000003",
      role: customerRole?._id,
      isVerified: true,
      isActive: true,
      firstLogin: false,
      preferences: {
        currency: "USD",
        language: "en",
        emailNotifications: true,
        pushNotifications: true,
      },
    });

    await user.save();
    this.logger.log(`Seeded test customer user: ${email}`);
  }
}
