// src/modules/auth/auth.controller.ts
import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  Res,
  Req,
} from "@nestjs/common";
import { Response, Request } from "express";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { AuthService } from "./auth.service";
import {
  RegisterDto,
  LoginDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  VerifyOtpDto,
  RefreshTokenDto,
  ResendOtpDto,
  SocialLoginDto,
  AcceptInvitationDto,
  ChangePasswordDto,
} from "./dto/auth.dto";
import { Public } from "../../common/decorators/public.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { AuthGuard } from "@nestjs/passport";
import { ConfigService } from "@nestjs/config";

@ApiTags("Authentication")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  private setTokenCookies(
    res: Response,
    tokens: { accessToken: string; refreshToken: string },
  ) {
    const isProd = this.configService.get("NODE_ENV") === "production";

    // These SPAs (user, agent, admin, vip) read the access token from a
    // JS-readable cookie to build the `Authorization: Bearer …` header, and
    // their own `persistSession`/`setUser` helpers write these same cookie
    // names. A cookie written with `httpOnly: true` CANNOT be read or
    // overwritten from JavaScript, so the browser silently discarded the
    // client's write and the client saw no token at all — which bounced every
    // freshly logged-in user straight back to the sign-in page. Keep the
    // cookies script-readable so the intended flow works.
    //
    // `sameSite: 'lax'` (rather than 'strict') keeps the tokens usable on the
    // cross-site API calls these portals make; `secure` still applies in
    // production so the cookie never travels over plain HTTP.
    const cookieOptions = {
      httpOnly: false,
      secure: isProd,
      sameSite: "lax" as const,
      path: "/",
    };

    res.cookie("accessToken", tokens.accessToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000, // align with the 7-day client cookie
    });

    res.cookie("refreshToken", tokens.refreshToken, {
      ...cookieOptions,
      maxAge: 30 * 24 * 60 * 60 * 1000, // align with the 30-day client cookie
    });
  }

  private clearTokenCookies(res: Response) {
    res.clearCookie("accessToken", { path: "/" });
    res.clearCookie("refreshToken", { path: "/" });
  }

  @Public()
  @Post("register")
  @ApiOperation({ summary: "Register a new user" })
  register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Public()
  @Post("accept-invite")
  @ApiOperation({ summary: "Accept a team invitation" })
  acceptInvitation(@Body() dto: AcceptInvitationDto) {
    return this.authService.acceptInvitation(dto);
  }

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Login with email and password" })
  async login(
    @Body() loginDto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result: any = await this.authService.login(loginDto);
    if (result.data?.accessToken && result.data?.refreshToken) {
      this.setTokenCookies(res, {
        accessToken: result.data.accessToken,
        refreshToken: result.data.refreshToken,
      });
    } else if (result.accessToken && result.refreshToken) {
      this.setTokenCookies(res, {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      });
    }
    return result;
  }

  @Public()
  @Post("social-login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Login with social provider (Firebase)" })
  async socialLogin(
    @Body() socialLoginDto: SocialLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.socialLogin(socialLoginDto);
    if (result.accessToken && result.refreshToken) {
      this.setTokenCookies(res, {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      });
    }
    return result;
  }

  @Public()
  @Post("refresh")
  @UseGuards(AuthGuard("jwt-refresh"))
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Refresh access token" })
  async refreshToken(
    @CurrentUser("_id") userId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.authService.refreshToken(userId);
    this.setTokenCookies(res, tokens);
    return {
      message: "Token refreshed successfully",
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  @Public()
  @Post("forgot-password")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Request password reset" })
  forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto) {
    return this.authService.forgotPassword(forgotPasswordDto);
  }

  @Public()
  @Post("reset-password")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Reset password with token" })
  resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    return this.authService.resetPassword(resetPasswordDto);
  }

  @Patch("change-password")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Change password for the signed-in user" })
  changePassword(@Req() req: any, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(req.user.id, dto.currentPassword, dto.newPassword);
  }

  @Public()
  @Post("verify-otp")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Verify email with OTP" })
  async verifyOtp(
    @Body() verifyOtpDto: VerifyOtpDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.verifyOtp(verifyOtpDto);
    if (result.accessToken && result.refreshToken) {
      this.setTokenCookies(res, {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      });

      // Tokens are preserved in response body to support explicit Bearer headers
      // delete (result as any).accessToken;
      // delete (result as any).refreshToken;
    }
    return result;
  }

  @Public()
  @Post("resend-otp")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Resend verification OTP" })
  resendOtp(@Body() resendOtpDto: ResendOtpDto) {
    return this.authService.resendOtp(resendOtpDto);
  }

  @Post("logout")
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Logout current user" })
  async logout(
    @CurrentUser("_id") userId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.clearTokenCookies(res);
    return this.authService.logout(userId);
  }
}
