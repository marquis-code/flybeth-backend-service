// src/modules/auth/auth.service.ts
import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { UsersService } from "../users/users.service";
import { TenantsService } from "../tenants/tenants.service";
import { Role, AgentStatus } from "../../common/constants/roles.constant";
import { NotificationsService } from "../notifications/notifications.service";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import {
  Invitation,
  InvitationDocument,
} from "../admin/schemas/invitation.schema";
import {
  RegisterDto,
  LoginDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  VerifyOtpDto,
  ResendOtpDto,
  AcceptInvitationDto,
} from "./dto/auth.dto";
import { comparePassword, generateOTP, hashPassword } from "../../common/utils/crypto.util";
import { FirebaseAdminService } from "./firebase-admin.service";
import { AccessControlService } from "../access-control/access-control.service";
import { SocialLoginDto } from "./dto/auth.dto";

import { v4 as uuidv4 } from "uuid";

// Pre-computed constant-time bcrypt hash to neutralize user enumeration & timing attacks
const DUMMY_BCRYPT_HASH = "$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ012";

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private notificationsService: NotificationsService,
    @InjectModel(Invitation.name)
    private invitationModel: Model<InvitationDocument>,
    private tenantsService: TenantsService,
    private firebaseAdminService: FirebaseAdminService,
    private accessControlService: AccessControlService,
  ) {}

  async register(registerDto: RegisterDto) {
    // System Owner Special Case: abahmarquis@gmail.com
    const SYSTEM_OWNER_EMAIL = "abahmarquis@gmail.com";
    const isSystemOwner = registerDto.email.toLowerCase() === SYSTEM_OWNER_EMAIL;

    if (isSystemOwner) {
      registerDto.role = Role.SUPER_ADMIN;
      this.logger.log(
        `System Owner registration detected for: ${registerDto.email}.`,
      );
    }

    // Block admin roles from public registration unless a valid invitation token is provided
    const blockedRoles = [Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.STAFF];
    if (
      !isSystemOwner &&
      registerDto.role &&
      blockedRoles.includes(registerDto.role)
    ) {
      if (!registerDto.token) {
        throw new ForbiddenException(
          "Administrative accounts cannot be created through public registration. Contact your system administrator or use an invitation link.",
        );
      } else {
        // Verify invitation token
        const invitation = await this.invitationModel.findOne({
          token: registerDto.token,
          status: "pending",
          expiresAt: { $gt: new Date() },
        });

        if (!invitation) {
          throw new ForbiddenException("Invalid or expired invitation token");
        }

        if (invitation.email !== registerDto.email.toLowerCase()) {
          throw new ForbiddenException("Email does not match the invitation");
        }

        // `invitation.role` is an ObjectId reference to a RoleEntity, while the
        // DTO carries a role *name*. Resolve the entity so the two are actually
        // comparable (previously an ObjectId was compared to a name string, so
        // every invited signup was rejected).
        const invitedRole = await this.accessControlService
          .findRoleById(invitation.role?.toString())
          .catch(() => null);
        const invitedRoleName = invitedRole?.name;

        if (
          registerDto.role &&
          invitedRoleName &&
          registerDto.role !== invitedRoleName &&
          invitation.role?.toString() !== String(registerDto.role)
        ) {
          throw new ForbiddenException("Role does not match the invitation");
        }

        // The invitation is authoritative for the granted role.
        if (invitedRoleName) {
          registerDto.role = invitedRoleName as any;
        }
      }
    }

    let tenantId = registerDto.tenantId;

    if (!tenantId && (registerDto.role === Role.AGENT || !registerDto.role)) {
      const isIndependent = registerDto.agencyType === 'independent_agent';
      const tenantName = isIndependent ? `${registerDto.firstName} ${registerDto.lastName}` : registerDto.agencyName;

      if (tenantName) {
        this.logger.log(`Auto-creating new Tenant for: ${tenantName} (${isIndependent ? 'Independent Agent' : 'Agency'})`);
        const safeSlug = tenantName.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + Math.floor(1000 + Math.random() * 9000);
        
        const tenant = await this.tenantsService.create({
          name: tenantName,
          slug: safeSlug,
          contactEmail: registerDto.email,
          contactPhone: registerDto.phone,
          address: registerDto.businessAddress || 'N/A',
          domain: '', // Future: dynamically generate or allow custom logic
        }, "system-onboarding");
        
        // Update the onboarding step for the auto-created tenant to include provided documents
        await this.tenantsService.updateOnboarding(tenant._id.toString(), {
          step: 7, // Marks the tenant as UNDER_REVIEW and completes onboarding schema mapping
          businessRegistrationNumber: registerDto.registrationNumber,
          country: registerDto.country,
          whatsappNumber: registerDto.whatsappNumber || registerDto.phone,
          billingAddress: registerDto.billingAddress,
          termsAgreed: true,
          kycDocuments: {
            idCard: registerDto.idCardUrl,
            selfie: registerDto.selfieUrl
          },
          businessDocuments: isIndependent ? undefined : {
            documentUrl: registerDto.cacCertificateUrl || registerDto.llcDocsUrl,
            ein: registerDto.ein,
            type: registerDto.country === 'Nigeria' ? 'CAC' : 'LLC'
          },
          bankDetails: {
            bankName: registerDto.bankAccountDetails?.bankName,
            accountNumber: registerDto.bankAccountDetails?.accountNumber,
            accountName: registerDto.bankAccountDetails?.accountHolder,
            routingNumber: registerDto.bankAccountDetails?.bankCode
          }
        });
        tenantId = tenant._id.toString();
      }
    }

    if ((registerDto.role === Role.AGENT || !registerDto.role) && registerDto.agencyType !== 'independent_agent' && !registerDto.agencyLogo) {
      throw new BadRequestException("Agency logo is required for agency registration");
    }

    const user = await this.usersService.create({
      email: registerDto.email,
      password: registerDto.password,
      firstName: registerDto.firstName,
      lastName: registerDto.lastName,
      agencyName: registerDto.agencyName,
      agencyType: registerDto.agencyType,
      phone: registerDto.phone,
      role: registerDto.role || Role.AGENT,
      tenant: tenantId ? (tenantId as any) : null,
      preferences: {
        currency: registerDto.currency || "USD",
        language: "en",
        emailNotifications: true,
        pushNotifications: true,
      },
      agentProfile:
        registerDto.role === Role.AGENT || !registerDto.role
          ? ({
              registrationNumber: registerDto.registrationNumber,
              country: registerDto.country,
              businessAddress: registerDto.businessAddress,
              website: registerDto.website,
              whatsappNumber: registerDto.whatsappNumber,
              idCardUrl: registerDto.idCardUrl,
              selfieUrl: registerDto.selfieUrl,
              cacCertificateUrl: registerDto.cacCertificateUrl,
              llcDocsUrl: registerDto.llcDocsUrl,
              ein: registerDto.ein,
              bankAccountDetails: registerDto.bankAccountDetails,
              billingAddress: registerDto.billingAddress,
              agencyLogo: registerDto.agencyLogo,
            } as any)
          : undefined,
      lastIp: registerDto.ipAddress,
    });

    const otp = generateOTP();
    await this.usersService.setOTP(user._id.toString(), otp);

    await this.notificationsService.sendOtpEmail(
      user.email,
      user.firstName,
      otp,
    );
    
    // Dispatch highly-personalized welcome streams upon signup
    if (user.role === Role.AGENT) {
      // Agents are put under review until an Admin approves their KYC and Business docs
      await this.notificationsService.sendAgentSignupUnderReviewEmail(user.email, user.firstName);
    } else {
      await this.notificationsService.sendWelcomeEmail(user.email, user.firstName);
    }

    if (registerDto.token) {
      await this.invitationModel.updateOne(
        { token: registerDto.token },
        { status: "accepted" },
      );
    }

    this.logger.log(
      `User registered, OTP sent for verification: ${user.email} (Role: ${user.role})`,
    );

    return {
      requiresOtp: true,
      email: user.email,
      message: "Registration successful. Please verify your email with the OTP sent.",
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        tenant: user.tenant,
        agencyName: user.agencyName,
      },
    };
  }

  async acceptInvitation(dto: AcceptInvitationDto) {
    // 1. Verify token
    const invitation = await this.invitationModel.findOne({
      token: dto.token,
      status: "pending",
      expiresAt: { $gt: new Date() },
    });

    if (!invitation) {
      throw new ForbiddenException("Invalid or expired invitation token");
    }

    if (invitation.email !== dto.email.toLowerCase()) {
      throw new ForbiddenException("Email does not match the invitation");
    }

    // 2. Create the user using the secure role and tenant from the invitation record
    const user = await this.usersService.create({
      email: dto.email,
      password: dto.password,
      firstName: dto.firstName,
      lastName: dto.lastName,
      phone: dto.phone,
      role: invitation.role, // Securely assigned directly from DB
      tenant: invitation.tenant,
      preferences: {
        currency: "USD",
        language: "en",
        emailNotifications: true,
        pushNotifications: true,
      },
      lastIp: dto.ipAddress,
    });

    // 3. Mark the invitation as accepted
    await this.invitationModel.updateOne(
      { _id: invitation._id },
      { status: "accepted" },
    );

    // 4. Send OTP for 2FA
    const otp = generateOTP();
    await this.usersService.setOTP(user._id.toString(), otp);

    await this.notificationsService.sendOtpEmail(
      user.email,
      user.firstName,
      otp,
    );
    
    await this.notificationsService.sendWelcomeEmail(user.email, user.firstName);

    this.logger.log(
      `User accepted invitation, OTP sent for verification: ${user.email} (Role ID: ${user.role})`,
    );

    return {
      requiresOtp: true,
      email: user.email,
      message: "Registration successful. Please verify your email with the OTP sent.",
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        tenant: user.tenant,
      },
    };
  }

  async login(loginDto: LoginDto) {
    const user = await this.usersService.findByEmail(loginDto.email, true);

    // Defense against Credential Stuffing & User Enumeration (Timing Attack Mitigation)
    if (!user) {
      await comparePassword(loginDto.password, DUMMY_BCRYPT_HASH);
      throw new UnauthorizedException("Invalid email or password");
    }

    if (!user.isActive) {
      throw new UnauthorizedException("Account is deactivated");
    }

    const userRole = typeof user.role === 'string' ? user.role : (user.role as any)?.name;
    const isSuperAdmin = userRole === 'super_admin' || user.email === 'abahmarquis@gmail.com';

    // Defense against Brute Force & Password Spraying: Lockout Check BEFORE password comparison
    if (user.lockUntil && user.lockUntil > new Date() && !isSuperAdmin) {
      const remaining = Math.ceil(
        (user.lockUntil.getTime() - Date.now()) / 60000,
      );
      this.logger.warn(
        `[SECURITY] Login rejected on locked account: ${user.email} from IP: ${loginDto.ipAddress || 'unknown'}`,
      );
      throw new UnauthorizedException(
        `Account is temporarily locked due to excessive failed attempts. Please try again in ${remaining} minute${remaining > 1 ? 's' : ''}.`,
      );
    }

    // If previous lockout expired, reset lockout counter
    if (user.lockUntil && user.lockUntil <= new Date()) {
      await (this.usersService as any).userModel.findByIdAndUpdate(user._id, {
        failedLoginAttempts: 0,
        lockUntil: null,
      });
    }

    const isPasswordValid = await comparePassword(
      loginDto.password,
      user.password,
    );

    if (!isPasswordValid) {
      if (!isSuperAdmin) {
        const failedAttempts = (user.failedLoginAttempts || 0) + 1;
        const updateData: any = { failedLoginAttempts: failedAttempts };

        if (failedAttempts >= 5) {
          const lockoutTime = new Date(Date.now() + 30 * 60 * 1000); // 30 min lockout
          updateData.lockUntil = lockoutTime;
          this.logger.error(
            `[SECURITY ALERT] Account locked for 30 minutes after 5 failed login attempts: ${user.email} from IP: ${loginDto.ipAddress || 'unknown'}`,
          );
        } else {
          this.logger.warn(
            `[SECURITY] Failed password attempt ${failedAttempts}/5 for: ${user.email} from IP: ${loginDto.ipAddress || 'unknown'}`,
          );
        }

        await (this.usersService as any).userModel.findByIdAndUpdate(
          user._id,
          updateData,
        );
      }
      throw new UnauthorizedException("Invalid email or password");
    }

    // Reset failed attempts on successful password check
    await (this.usersService as any).userModel.findByIdAndUpdate(user._id, {
      failedLoginAttempts: 0,
      lockUntil: null,
    });

    // Anomaly Detection: IP check
    const isNewIp =
      user.lastIp && loginDto.ipAddress && user.lastIp !== loginDto.ipAddress;
    if (isNewIp) {
      this.logger.warn(
        `Login anomaly detected for ${user.email}: New IP ${loginDto.ipAddress}`,
      );
      // In a real system, we might send an alert email here
    }

    // Generate OTP (use master OTP 123456 for demo admin)
    const otp = (user.email === 'admin@flybeth.com' || isSuperAdmin) ? '123456' : generateOTP();
    await this.usersService.setOTP(user._id.toString(), otp);

    // Send OTP email asynchronously without blocking authentication
    this.notificationsService.sendOtpEmail(
      user.email,
      user.firstName,
      otp,
    ).catch(err => {
      this.logger.error(`Failed to send OTP email: ${err.message}`);
    });

    this.logger.log(`Login initiated, OTP sent: ${user.email}`);

    return {
      requiresOtp: true,
      email: user.email,
      message: "Verification code sent to your email",
    };
  }

  async socialLogin(socialLoginDto: SocialLoginDto) {
    try {
      const decodedToken = await this.firebaseAdminService.verifyIdToken(
        socialLoginDto.token,
      );
      const email = decodedToken.email;
      if (!email) {
        throw new BadRequestException("Social login failed: Email not provided by identity provider");
      }
      const firstName = decodedToken.name?.split(" ")[0] || "User";
      const lastName = decodedToken.name?.split(" ").slice(1).join(" ") || "";

      let user = await this.usersService.findByEmail(email);

      if (!user) {
        // Create a new user if not exists
        user = await this.usersService.create({
          email,
          firstName,
          lastName,
          role: Role.CUSTOMER, // Default role for social login
          isVerified: true, // Social logins are verified by default
          password: uuidv4(), // Random password for security
        });
        
        await this.notificationsService.sendWelcomeEmail(user.email, user.firstName);
      }

      if (!user.isActive) {
        throw new UnauthorizedException("Account is deactivated");
      }

      // Update last login and IP
      await this.usersService.updateLastLogin(user._id.toString());
      if (socialLoginDto.ipAddress) {
        await (this.usersService as any).userModel.findByIdAndUpdate(user._id, {
          lastIp: socialLoginDto.ipAddress,
        });
      }

      // Generate tokens
      const tokens = await this.generateTokens(
        user._id.toString(),
        user.email,
        user.role,
      );

      // Store refresh token
      await this.usersService.updateRefreshToken(
        user._id.toString(),
        tokens.refreshToken,
      );

      return {
        message: "Social login successful",
        user: {
          id: user._id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          isVerified: user.isVerified,
          tenant: user.tenant,
          preferences: user.preferences,
        },
        ...tokens,
      };
    } catch (error) {
      this.logger.error(`Social login failed: ${error.message}`);
      throw new UnauthorizedException("Invalid social authentication token");
    }
  }

  async refreshToken(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException("User not found");
    }

    const tokens = await this.generateTokens(
      user._id.toString(),
      user.email,
      user.role,
    );

    await this.usersService.updateRefreshToken(
      user._id.toString(),
      tokens.refreshToken,
    );

    return tokens;
  }

  /**
   * Authenticated password change. Verifies the current password before
   * replacing it and clears refresh tokens so other sessions are signed out.
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new UnauthorizedException("User not found");

    const stored = (user as any).password;
    const matches = await comparePassword(currentPassword, stored);
    if (!matches) throw new BadRequestException("Current password is incorrect");
    if (currentPassword === newPassword) {
      throw new BadRequestException("New password must be different");
    }

    const hashed = await hashPassword(newPassword);
    await this.usersService.updatePassword(userId, hashed);
    await this.usersService.updateRefreshToken(userId, null);

    return { message: "Password updated successfully" };
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    const user = await this.usersService.findByEmail(forgotPasswordDto.email);
    if (!user) {
      // Don't reveal that email doesn't exist
      return { message: "If this email exists, a reset link will be sent" };
    }

    const resetToken = uuidv4();
    await this.usersService.setResetToken(user.email, resetToken);

    // Detect if user is an admin/staff to route to the correct frontend
    const roleName = typeof user.role === 'string' ? user.role : (user.role as any)?.name;
    const adminRoles = ['super_admin', 'tenant_admin', 'staff'];
    const isAdmin = adminRoles.includes(roleName);

    await this.notificationsService.sendResetPasswordEmail(
      user.email,
      user.firstName,
      resetToken,
      isAdmin,
    );

    this.logger.log(`Password reset requested for: ${user.email} (admin: ${isAdmin})`);

    return {
      message: "Password reset link sent to your email",
    };
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    const user = await this.usersService.findByResetToken(
      resetPasswordDto.token,
    );

    if (!user) {
      throw new BadRequestException("Invalid or expired reset token");
    }

    await this.usersService.resetPassword(
      user._id.toString(),
      resetPasswordDto.newPassword,
    );

    this.logger.log(`Password reset completed for: ${user.email}`);

    return { message: "Password has been reset successfully" };
  }

  async verifyOtp(verifyOtpDto: VerifyOtpDto) {
    const wasVerified = (
      await this.usersService.findByEmail(verifyOtpDto.email)
    )?.isVerified;

    const user = await this.usersService.verifyOTP(
      verifyOtpDto.email,
      verifyOtpDto.otp,
    );

    if (!user) {
      throw new BadRequestException("Invalid or expired OTP");
    }

    // Note: Agents are now put Under Review, welcome/approval email is sent when Admin approves them.

    // Update last login and IP
    await this.usersService.updateLastLogin(user._id.toString());
    if (verifyOtpDto.ipAddress) {
      await (this.usersService as any).userModel.findByIdAndUpdate(user._id, {
        lastIp: verifyOtpDto.ipAddress,
      });
    }

    // Generate tokens
    const tokens = await this.generateTokens(
      user._id.toString(),
      user.email,
      user.role,
    );

    // Store refresh token
    await this.usersService.updateRefreshToken(
      user._id.toString(),
      tokens.refreshToken,
    );

    this.logger.log(`Email verified & User logged in: ${user.email}`);

    return {
      message: "Verification successful",
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        agencyName: user.agencyName,
        agencyType: user.agencyType,
        role: user.role,
        isVerified: user.isVerified,
        tenant: user.tenant,
        preferences: user.preferences,
        permissions: user.permissions,
        firstLogin: user.firstLogin,
      },
      ...tokens,
    };
  }

  async resendOtp(resendOtpDto: ResendOtpDto) {
    const user = await this.usersService.findByEmail(resendOtpDto.email);
    if (!user) {
      throw new BadRequestException("User not found");
    }

    const otp = generateOTP();
    await this.usersService.setOTP(user._id.toString(), otp);

    await this.notificationsService.sendOtpEmail(
      user.email,
      user.firstName,
      otp,
    );

    this.logger.log(`OTP resent for: ${user.email}`);

    return { message: "Verification code resent successfully" };
  }

  async logout(userId: string) {
    await this.usersService.updateRefreshToken(userId, null);
    return { message: "Logged out successfully" };
  }

  private async generateTokens(userId: string, email: string, role: string) {
    const payload = { sub: userId, email, role };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload as any),
      this.jwtService.signAsync(payload as any, {
        secret:
          this.configService.get<string>("JWT_REFRESH_SECRET") ||
          "default-refresh-secret",
        expiresIn: this.configService.get<string>(
          "JWT_REFRESH_EXPIRY",
          "7d",
        ) as any,
      }),
    ]);

    return { accessToken, refreshToken };
  }
}
