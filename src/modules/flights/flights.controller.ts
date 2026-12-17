// src/modules/flights/flights.controller.ts
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ForbiddenException,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth } from "@nestjs/swagger";
import { FlightsService } from "./flights.service";
import { Req } from "@nestjs/common";
import {
  CreateFlightDto,
  SearchFlightsDto,
  UpdateFlightDto,
} from "./dto/flight.dto";
import { Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Public } from "../../common/decorators/public.decorator";
import { Role } from "../../common/constants/roles.constant";
import { MongoIdValidationPipe } from "../../common/pipes/mongo-id-validation.pipe";
import { FlightsIntegrationService } from "../integrations/flights-integration.service";
import { LiveFlightSearchDto } from "./dto/live-flight-search.dto";
import { BookFlightDto, CancelFlightBookingDto } from "./dto/book-flight.dto";

@ApiTags("Flights")
@Controller("flights")
export class FlightsController {
  constructor(
    private readonly flightsService: FlightsService,
    private readonly flightsIntegrationService: FlightsIntegrationService,
  ) {}

  // ─── Search Sessions for Secure URLs ────────────────────────
  @Public()
  @Post("search-session")
  @ApiOperation({
    summary: "Create a search session for secure, opaque URLs",
  })
  async createSearchSession(@Body() criteria: any) {
    const sessionId = await this.flightsService.createSearchSession(criteria);
    return { success: true, sessionId, sid: sessionId }; // Add sid for compatibility
  }

  @Public()
  @Get("search-session/:id")
  @ApiOperation({
    summary: "Retrieve search criteria from a session ID",
  })
  async getSearchSession(@Param("id") id: string) {
    const session = await this.flightsService.getSearchSession(id);
    if (!session) return { success: false, message: "Session expired or not found" };
    return { success: true, criteria: session.criteria };
  }

  // ─── Live Provider Search ─────────────────────────────────────
  @Public()
  @Post("search/live")
  @ApiOperation({
    summary: "Search flights from live providers (Amadeus + Duffel)",
    description:
      "Searches all active airline providers concurrently and returns aggregated results sorted by lowest price including commission.",
  })
  searchLive(@Body() searchDto: LiveFlightSearchDto, @Req() req: any) {
    const userRole = req.user?.role || "customer";
    const customerId = req.user?.duffelCustomerId;

    return this.flightsIntegrationService.search({
      origin: searchDto.origin,
      destination: searchDto.destination,
      departureDate: searchDto.departureDate,
      returnDate: searchDto.returnDate,
      slices: searchDto.slices,
      adults: searchDto.adults || 1,
      children: searchDto.children || 0,
      infants: searchDto.infants || 0,
      class: searchDto.cabinClass,
      maxConnections: searchDto.maxStops,
      userRole,
      customerId,
    });
  }

  @Public()
  @Get("providers/health")
  @ApiOperation({
    summary: "Check that each configured flight provider is reachable and authenticated",
    description:
      "Use this when search results drop to suspiciously few airlines. A provider that fails here is contributing zero offers.",
  })
  getProviderHealth() {
    return this.flightsIntegrationService.checkProviders();
  }

  @Public()
  @Get("deals/featured")
  @ApiOperation({
    summary: "Featured live deals for the landing page",
    description:
      "Cheapest real offer per route from the given origin, cached for 3 hours. City names come from our airport reference data.",
  })
  getFeaturedDeals(
    @Query("origin") origin: string = "LOS",
    @Query("tripType") tripType: string = "round-trip",
    @Query("limit") limit?: string,
  ) {
    return this.flightsIntegrationService.getFeaturedDeals(
      origin,
      tripType,
      limit ? Number(limit) : 8,
    );
  }

  @Public()
  @Get("deals/live")
  @ApiOperation({
    summary: "Get live flight deals based on origin (real-time data)",
  })
  getLiveDeals(
    @Query("origin") origin: string = "LOS",
    @Query("tripType") tripType: string = "round-trip",
  ) {
    return this.flightsIntegrationService.getLiveDeals(origin, tripType);
  }

  @Public()
  @Post("search/pricing")
  @ApiOperation({
    summary: "Price a flight offer (confirm final fare and taxes)",
  })
  priceOffer(@Body() payload: any, @Req() req: any) {
    // We expect the frontend to pass { flightOffer, provider }
    const { flightOffer, provider } = payload;
    const userRole = req?.user?.role || "customer";
    return this.flightsIntegrationService.priceOffer(flightOffer, provider, userRole);
  }

  @Public()
  @Post("seatmaps")
  @ApiOperation({
    summary: "Get seatmap for a flight offer",
  })
  getSeatmap(@Body() payload: any) {
    // We expect the frontend to pass { flightOffer, provider }
    const { flightOffer, provider } = payload;
    return this.flightsIntegrationService.getSeatmap(flightOffer, provider);
  }

  @Public()
  @Get("offers/:id")
  @ApiOperation({
    summary: "Get detailed info for a specific flight offer",
  })
  getOfferDetails(
    @Param("id") id: string,
    @Query("provider") provider: string,
  ) {
    return this.flightsIntegrationService.getOfferDetails(id, provider);
  }

  @Public()
  @Post("book")
  @ApiOperation({
    summary: "Disabled — flights are ticketed only after verified payment via /bookings",
  })
  bookFlight(@Body() _bookDto: BookFlightDto) {
    throw new ForbiddenException(
      "Direct flight booking is disabled. Use the standard checkout so payment is verified before the ticket is issued.",
    );
  }

  @Public()
  @Post("hold")
  @ApiOperation({
    summary: "Disabled — reservations can no longer be held without a ticket",
  })
  holdFlight(@Body() _bookDto: BookFlightDto) {
    throw new ForbiddenException(
      "Reservation holds are no longer available. Flights must be paid in full at checkout and are ticketed immediately.",
    );
  }

  @Public()
  @Post("pay-hold")
  @ApiOperation({
    summary: "Disabled — hold payments are no longer accepted",
  })
  payForHold(@Body() _payload: { provider: string; orderId: string; payment: any }) {
    throw new ForbiddenException(
      "Reservation holds are no longer available. Use the standard checkout to pay and get ticketed.",
    );
  }

  @Public()
  @Post("payments/cards")
  @ApiOperation({
    summary: "Create a card in the provider's PCI vault",
  })
  createCard(@Body() payload: { provider: string; cardData: any }) {
    return this.flightsIntegrationService.createCard(payload.provider, payload.cardData);
  }

  @Public()
  @Post("payments/3ds")
  @ApiOperation({
    summary: "Create a 3DS secure session for a card",
  })
  create3DSSession(@Body() payload: { provider: string; sessionData: any }) {
    return this.flightsIntegrationService.create3DSSession(payload.provider, payload.sessionData);
  }

  @Public()
  @Delete("payments/cards/:id")
  @ApiOperation({
    summary: "Delete a card from the provider's PCI vault",
  })
  deleteCard(@Param("id") id: string, @Query("provider") provider: string) {
    return this.flightsIntegrationService.deleteCard(provider, id);
  }

  @Public()
  @Post("cancel")
  @ApiOperation({
    summary: "Disabled — use the authenticated booking cancellation flow",
  })
  cancelBooking(@Body() _cancelDto: CancelFlightBookingDto) {
    throw new ForbiddenException(
      "Direct supplier cancellation is disabled. Cancel through the booking record so the customer and finance are notified.",
    );
  }

  @Public()
  @Get("locations")
  @ApiOperation({
    summary: "Search for airports and cities by keyword",
  })
  async searchLocations(
    @Query("keyword") keyword: string,
    @Query("countryCode") countryCode?: string,
  ) {
    const data = await this.flightsIntegrationService.searchLocations(
      keyword,
      countryCode,
    );
    return { success: true, data };
  }

  @Public()
  @Get("airports/nearest")
  @ApiOperation({
    summary: "Get nearest airports for a set of coordinates",
  })
  async getNearestAirports(
    @Query("lat") lat: number,
    @Query("lng") lng: number,
  ) {
    const data = await this.flightsIntegrationService.getNearestAirports(
      lat,
      lng,
    );
    return { success: true, data };
  }

  @Public()
  @Get("predict-purpose")
  @ApiOperation({
    summary: "Predict if a flight is for business or leisure",
  })
  async predictTripPurpose(
    @Query("origin") origin: string,
    @Query("destination") destination: string,
    @Query("departureDate") departureDate: string,
    @Query("returnDate") returnDate: string,
  ) {
    const data = await this.flightsIntegrationService.predictTripPurpose(
      origin,
      destination,
      departureDate,
      returnDate,
    );
    return { success: true, data };
  }


  // ─── Recent Searches ─────────────────────────────────────────
  @Post("recent")
  @ApiOperation({ summary: "Save a recent search" })
  async saveRecent(@Body() criteria: any, @Req() req: any) {
    const userId = req.user?.id || null;
    await this.flightsService.saveRecentSearch(userId, criteria);
    return { success: true };
  }

  @Get("recent")
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @ApiOperation({ summary: "Get user's recent searches" })
  async getRecent(@Req() req: any) {
    const userId = req.user.id;
    const data = await this.flightsService.getRecentSearches(userId);
    return { success: true, data };
  }

  @Delete("recent/:id")
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @ApiOperation({ summary: "Delete a recent search" })
  async deleteRecent(@Param("id") id: string, @Req() req: any) {
    const userId = req.user.id;
    return this.flightsService.deleteRecentSearch(userId, id);
  }

  // ─── Internal DB Search ───────────────────────────────────────
  @Public()
  @Post("search")
  @ApiOperation({ summary: "Search flights from internal database" })
  search(@Body() searchDto: SearchFlightsDto, @Req() req: any) {
    const userRole = req.user?.role || 'customer';
    return this.flightsService.search({...searchDto, userRole });
  }

  @Public()
  @Get("popular")
  @ApiOperation({ summary: "Get popular/featured flights" })
  getPopular(@Query("limit") limit?: number) {
    return this.flightsService.getPopularFlights(limit);
  }

  @Public()
  @Get("deals")
  @ApiOperation({ summary: "Get flight deals (cheapest)" })
  getDeals(@Query("limit") limit?: number) {
    return this.flightsService.getDeals(limit);
  }

  @Public()
  @Get("inspiration")
  @ApiOperation({ summary: "Get flight inspiration/cheapest destinations" })
  async getFlightInspiration(
    @Query("origin") origin: string,
    @Query("departureDate") departureDate?: string,
  ) {
    const data = await this.flightsIntegrationService.getFlightInspiration(
      origin,
      departureDate,
    );
    return { success: true, data };
  }

  @Public()
  @Get(":id")
  @ApiOperation({ summary: "Get flight by ID" })
  findOne(@Param("id", MongoIdValidationPipe) id: string) {
    return this.flightsService.findById(id);
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.AGENT)
  @ApiOperation({ summary: "Create a new flight (Admin/Agent)" })
  create(@Body() createFlightDto: CreateFlightDto) {
    return this.flightsService.create(createFlightDto);
  }

  @Patch(":id")
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.TENANT_ADMIN, Role.AGENT)
  @ApiOperation({ summary: "Update flight details" })
  update(
    @Param("id", MongoIdValidationPipe) id: string,
    @Body() updateFlightDto: UpdateFlightDto,
  ) {
    return this.flightsService.update(id, updateFlightDto);
  }

  @Delete(":id")
  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.TENANT_ADMIN)
  @ApiOperation({ summary: "Delete a flight" })
  remove(@Param("id", MongoIdValidationPipe) id: string) {
    return this.flightsService.delete(id);
  }
}
