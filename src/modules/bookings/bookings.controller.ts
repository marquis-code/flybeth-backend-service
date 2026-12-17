// src/modules/bookings/bookings.controller.ts
import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  Res,
  BadRequestException,
} from "@nestjs/common";
import { Response } from "express";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { BookingsService } from "./bookings.service";
import {
  CreateBookingDto,
  CancelBookingDto,
  BookingQueryDto,
} from "./dto/booking.dto";
import { PaginationDto } from "../../common/dto/pagination.dto";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { AgentStatusGuard } from "../../common/guards/agent-status.guard";
import { Role } from "../../common/constants/roles.constant";
import { MongoIdValidationPipe } from "../../common/pipes/mongo-id-validation.pipe";

@ApiTags("Bookings")
@ApiBearerAuth()
@Controller("bookings")
@UseGuards(JwtAuthGuard, RolesGuard, AgentStatusGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Public()
  @Post()
  @ApiOperation({ summary: "Create a new booking" })
  async create(
    @CurrentUser("_id") userId: string,
    @Body() createBookingDto: CreateBookingDto,
  ) {
    const booking: any = await this.bookingsService.create(userId, createBookingDto);
    // Never hand out a booking reference before payment. Paid bookings keep
    // their reference; unpaid carts only receive their order id used to start
    // and verify the payment.
    const paid =
      booking?.payment?.status === "success" ||
      ["ticketed", "confirmed"].includes(booking?.status);
    if (paid) return booking;
    const { pnr, ...rest } = booking;
    return { ...rest, pnr: null, referencePending: true };
  }

  @Public()
  @Post("manage")
  @ApiOperation({ summary: "Fetch a booking by PNR and email" })
  async manageBooking(
    @Body() body: { pnr: string; email: string; sendEmail?: boolean },
  ) {
    return this.bookingsService.findByPnrAndEmail(body.pnr, body.email, body.sendEmail);
  }

  @Public()
  @Post("email-capture")
  @ApiOperation({ summary: "Capture email for early booking flow" })
  async emailCapture(
    @Body()
    body: {
      email: string;
      firstName: string;
      destination: string;
      checkoutUrl: string;
      tenantId?: string;
    },
  ) {
    await this.bookingsService.emailCapture(body);
    return { success: true };
  }

  @Get()
  @ApiOperation({ summary: "Get current user bookings" })
  findMyBookings(
    @CurrentUser() user: any,
    @Query() paginationDto: PaginationDto,
    @Query() queryDto: BookingQueryDto,
  ) {
    return this.bookingsService.findUserBookings(
      user,
      paginationDto,
      queryDto,
    );
  }

  @Get("all")
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: "Get all bookings (Super Admin)" })
  findAll(
    @Query() paginationDto: PaginationDto,
    @Query() queryDto: BookingQueryDto,
  ) {
    return this.bookingsService.getAllBookings(paginationDto, queryDto);
  }

  @Get("stats")
  @Roles(Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: "Get booking statistics" })
  getStats(@Query("tenantId") tenantId?: string) {
    return this.bookingsService.getStats(tenantId);
  }

  @Public()
  @Get("order/:id")
  @ApiOperation({ summary: "Get booking status by order id (paid bookings only expose details)" })
  findByOrder(@Param("id") id: string) {
    return this.bookingsService.findByOrderForConfirmation(id);
  }

  @Public()
  @Get("reference/:pnr")
  @ApiOperation({ summary: "Get booking by PNR reference" })
  findByPNR(@Param("pnr") pnr: string) {
    return this.bookingsService.findByPNR(pnr);
  }

  @Public()
  @Get("reference/:pnr/receipt")
  @ApiOperation({ summary: "Download booking receipt PDF by PNR" })
  async downloadReceipt(@Param("pnr") pnr: string, @Res() res: Response) {
    try {
      const pdfBuffer = await this.bookingsService.generateReceiptPdf(pnr);
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="Receipt_${pnr}.pdf"`,
        'Content-Length': pdfBuffer.length,
      });
      return res.send(pdfBuffer);
    } catch (err: any) {
      // Graceful fallback: render high-fidelity print-ready HTML receipt
      const html = await this.bookingsService.generateReceiptHtml(pnr);
      res.set({
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': `inline; filename="Receipt_${pnr}.html"`,
      });
      return res.send(html);
    }
  }

  @Public()
  @Get("reference/:pnr/receipt/html")
  @ApiOperation({ summary: "View booking receipt HTML by PNR" })
  async getReceiptHtml(@Param("pnr") pnr: string, @Res() res: Response) {
    const html = await this.bookingsService.generateReceiptHtml(pnr);
    res.set({
      'Content-Type': 'text/html; charset=utf-8',
    });
    return res.send(html);
  }

  @Get("tenant/:tenantId")
  @Roles(Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.AGENT)
  @ApiOperation({ summary: "Get bookings for a tenant" })
  findTenantBookings(
    @Param("tenantId", MongoIdValidationPipe) tenantId: string,
    @Query() paginationDto: PaginationDto,
    @Query() queryDto: BookingQueryDto,
  ) {
    return this.bookingsService.findTenantBookings(
      tenantId,
      paginationDto,
      queryDto,
    );
  }

  @Post(":id/pay")
  @Roles(Role.SUPER_ADMIN, Role.STAFF, Role.TENANT_ADMIN)
  @ApiOperation({ summary: "Record an offline payment and issue the ticket" })
  payForHeldOrder(
    @Param("id", MongoIdValidationPipe) id: string,
    @Body() paymentDto: any,
  ) {
    return this.bookingsService.payForHeldOrder(id, paymentDto);
  }

  @Patch(":id/confirm")
  @Roles(Role.SUPER_ADMIN, Role.STAFF)
  @ApiOperation({ summary: "Confirm booking payment and dispatch ticket to customer" })
  confirmBooking(@Param("id", MongoIdValidationPipe) _id: string) {
    throw new BadRequestException(
      "Manual confirmation without fulfillment is disabled. Use 'Record payment' (POST /bookings/:id/pay) so the supplier ticket is issued before the customer receives a confirmation.",
    );
  }

  @Get(":id")
  @Roles(Role.SUPER_ADMIN, Role.STAFF, Role.TENANT_ADMIN, Role.AGENT)
  @ApiOperation({ summary: "Get booking by ID (staff/agent only)" })
  findOne(@Param("id", MongoIdValidationPipe) id: string) {
    return this.bookingsService.findById(id);
  }

  @Patch(":id/cancel")
  @Roles(Role.SUPER_ADMIN, Role.STAFF, Role.TENANT_ADMIN)
  @ApiOperation({ summary: "Cancel a booking (staff only)" })
  cancel(
    @Param("id", MongoIdValidationPipe) id: string,
    @CurrentUser("_id") userId: string,
    @Body() cancelDto: CancelBookingDto,
  ) {
    return this.bookingsService.cancelBooking(id, userId, cancelDto);
  }
}
