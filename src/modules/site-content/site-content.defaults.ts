/**
 * Every editable string on the public site. Values here are the shipped
 * defaults; the admin can override any of them and reset back to these.
 */
export interface ContentField {
  key: string;
  group: string;
  label: string;
  type: "text" | "textarea" | "url" | "image" | "email" | "phone";
  help?: string;
  value: string;
}

export const SITE_CONTENT_DEFAULTS: ContentField[] = [
  // Brand & contact
  { key: "brand.phone", group: "Brand & contact", label: "Support phone (display)", type: "phone", value: "1-844-FLYBETH" },
  { key: "brand.phoneHref", group: "Brand & contact", label: "Support phone (dial)", type: "phone", help: "Used in tel: links", value: "18443592384" },
  { key: "brand.email", group: "Brand & contact", label: "Support email", type: "email", value: "support@flybeth.com" },
  { key: "brand.salesEmail", group: "Brand & contact", label: "Sales email", type: "email", value: "flybethnigerialtd@gmail.com" },
  { key: "brand.whatsapp", group: "Brand & contact", label: "WhatsApp number", type: "phone", value: "+2348028277716" },
  { key: "brand.address", group: "Brand & contact", label: "Office address", type: "textarea", value: "Lagos, Nigeria" },

  // Navigation
  { key: "nav.ctaLabel", group: "Navigation", label: "Header button label", type: "text", value: "Manage Booking" },
  { key: "nav.signInLabel", group: "Navigation", label: "Sign-in label", type: "text", value: "Sign In / Join" },
  { key: "nav.announcement", group: "Navigation", label: "Announcement bar", type: "text", help: "Leave empty to hide", value: "" },

  // Homepage hero
  { key: "hero.title", group: "Homepage hero", label: "Headline", type: "text", value: "Book cheap flights from hundreds of airlines" },
  { key: "hero.subtitle", group: "Homepage hero", label: "Sub-headline", type: "textarea", value: "Compare live fares, then book in one secure checkout." },
  { key: "hero.searchCta", group: "Homepage hero", label: "Search button", type: "text", value: "Search" },
  { key: "hero.backgroundImage", group: "Homepage hero", label: "Background image URL", type: "image", help: "Defaults to the bundled holiday hero; upload to replace", value: "/img/hero-holiday.jpg" },

  // Deals
  { key: "deals.heading", group: "Deals sections", label: "Featured deals heading", type: "text", value: "Today's travel deals" },
  { key: "deals.subheading", group: "Deals sections", label: "Featured deals sub-heading", type: "textarea", value: "Hand-picked fares and packages, updated daily." },
  { key: "deals.cta", group: "Deals sections", label: "Deals link label", type: "text", value: "See all deals" },

  // Deals sections (per product type)
  { key: "deals.flight.title", group: "Deals sections", label: "Flight deals — heading", type: "text", value: "Flight deals" },
  { key: "deals.flight.caption", group: "Deals sections", label: "Flight deals — caption", type: "text", value: "Curated by Flybeth — booked with a real human on call 24/7." },
  { key: "deals.hotel.title", group: "Deals sections", label: "Hotel deals — heading", type: "text", value: "Hotel deals" },
  { key: "deals.hotel.caption", group: "Deals sections", label: "Hotel deals — caption", type: "text", value: "Curated by Flybeth — booked with a real human on call 24/7." },
  { key: "deals.transfer.title", group: "Deals sections", label: "Transfer deals — heading", type: "text", value: "Transfer deals" },
  { key: "deals.transfer.caption", group: "Deals sections", label: "Transfer deals — caption", type: "text", value: "Curated by Flybeth — booked with a real human on call 24/7." },
  { key: "deals.activity.title", group: "Deals sections", label: "Activities & tours — heading", type: "text", value: "Activities & tours deals" },
  { key: "deals.activity.caption", group: "Deals sections", label: "Activities & tours — caption", type: "text", value: "Curated by Flybeth — booked with a real human on call 24/7." },
  { key: "deals.car.title", group: "Deals sections", label: "Car rental deals — heading", type: "text", value: "Car rental deals" },
  { key: "deals.car.caption", group: "Deals sections", label: "Car rental deals — caption", type: "text", value: "Curated by Flybeth — booked with a real human on call 24/7." },
  { key: "deals.package.title", group: "Deals sections", label: "Package deals — heading", type: "text", value: "Holiday package deals" },
  { key: "deals.package.caption", group: "Deals sections", label: "Package deals — caption", type: "text", value: "Curated by Flybeth — booked with a real human on call 24/7." },
  { key: "deals.cruise.title", group: "Deals sections", label: "Cruise deals — heading", type: "text", value: "Cruise deals" },
  { key: "deals.cruise.caption", group: "Deals sections", label: "Cruise deals — caption", type: "text", value: "Curated by Flybeth — booked with a real human on call 24/7." },

  // Promotions strip
  { key: "promo.strip.title", group: "Promotions", label: "Strip heading", type: "text", value: "More ways to save" },
  { key: "promo.strip.caption", group: "Promotions", label: "Strip caption", type: "textarea", value: "Travel deals, app offers and extra rewards." },
  { key: "promo.strip.cta", group: "Promotions", label: "Strip button label", type: "text", value: "Explore all deals" },
  { key: "promo.strip.ctaLink", group: "Promotions", label: "Strip button link", type: "text", value: "/packages" },

  // Trust
  { key: "trust.line", group: "Trust strip", label: "Partner line", type: "text", value: "Powered by trusted travel partners" },
  { key: "trust.iata", group: "Trust strip", label: "Accreditation text", type: "text", value: "IATA-accredited agency" },

  // Footer
  { key: "footer.tagline", group: "Footer", label: "Support callout", type: "textarea", value: "Enjoy personalized planning with real human support. Call Our Travel Experts 24/7." },
  { key: "footer.newsletterHeading", group: "Footer", label: "Newsletter heading", type: "text", value: "Deals in your inbox" },
  { key: "footer.newsletterText", group: "Footer", label: "Newsletter text", type: "textarea", value: "Occasional deal alerts and price drops. No spam, unsubscribe any time." },
  { key: "footer.copyright", group: "Footer", label: "Copyright", type: "text", value: "© 2026 FLYBETH LLC. All rights reserved." },

  // Footer link columns ("Label | /path" per line)
  { key: "footer.bookTitle", group: "Footer links", label: "Column 1 title", type: "text", value: "Book" },
  { key: "footer.bookLinks", group: "Footer links", label: "Column 1 links", type: "textarea", help: "One per line: Label | /path (omit path for no link)", value: "Cheap Flights | /flights\nCheap Hotels | /stays\nCar Rentals | /cars\nVacation Packages | /packages\nGroup Travel | /group-travel\nSave & Earn $ | /rewards" },
  { key: "footer.toolsTitle", group: "Footer links", label: "Column 2 title", type: "text", value: "Traveler Tools" },
  { key: "footer.toolsLinks", group: "Footer links", label: "Column 2 links", type: "textarea", help: "One per line: Label | /path", value: "Check My Booking | /bookings\nCustomer Support | /help\nOnline Check-in | /online-check-in\nAirline Baggage Fees | /baggage-fees\nCheck Flight Status | /flight-status\nTravel Inspiration | /explore" },
  { key: "footer.aboutTitle", group: "Footer links", label: "Column 3 title", type: "text", value: "About Flybeth" },
  { key: "footer.aboutLinks", group: "Footer links", label: "Column 3 links", type: "textarea", help: "One per line: Label | /path", value: "About Us | /contact\nPress Room |\nCareers |\nAffiliate Program |\nClient Testimonial |\nAdvertise with Us |\nNewsletter |" },
  { key: "footer.legalTitle", group: "Footer links", label: "Column 4 title", type: "text", value: "Legal" },
  { key: "footer.legalLinks", group: "Footer links", label: "Column 4 links", type: "textarea", help: "One per line: Label | /path", value: "Privacy Policy | /privacy-policy\nCookie Policy |\nPrice Match Promise |\nTerms & Conditions | /terms\nTaxes & Fees |\nOur Service Fees |\nPost-Ticketing Fees |\nConsumer Health Data Notice |" },

  // Legal pages
  { key: "terms.heading", group: "Legal pages", label: "Terms page heading", type: "text", value: "Terms & conditions" },
  { key: "terms.updated", group: "Legal pages", label: "Terms last updated", type: "text", value: "Last updated: April 2026" },
  { key: "terms.intro", group: "Legal pages", label: "Terms · Introduction", type: "textarea", value: "Welcome to Flybeth. By accessing our website and using our services, you agree to comply with and be bound by the following terms and conditions. Please read them carefully before making any bookings. Our mission is to provide you with a seamless and transparent booking experience." },
  { key: "terms.booking", group: "Legal pages", label: "Terms · Booking policy", type: "textarea", value: "All bookings made through Flybeth are subject to availability and the specific terms of the airline or accommodation provider. Prices are dynamic and may change until the booking is confirmed and paid in full. We act as an intermediary between you and the travel service providers." },
  { key: "privacy.heading", group: "Legal pages", label: "Privacy page heading", type: "text", value: "Privacy Policy" },
  { key: "privacy.intro", group: "Legal pages", label: "Privacy · Introduction", type: "textarea", value: "Your privacy matters to us. This policy explains what we collect, why we collect it and the choices you have." },

  { key: "terms.cancel", group: "Legal pages", label: "Terms · Cancellation & refunds", type: "textarea", value: "Cancellation policies vary by provider. Flybeth acts as an intermediary, and as such, any refund requests are subject to the policies of the respective airlines or hotels. Service charges paid to Flybeth are generally non-refundable unless otherwise stated." },
  { key: "terms.liability", group: "Legal pages", label: "Terms · Liability", type: "textarea", value: "Flybeth is not liable for any delays, cancellations, or disruptions caused by the travel providers. We strongly recommend that all travellers obtain comprehensive travel insurance to cover unexpected changes to their itinerary." },
  { key: "privacy.collectIntro", group: "Legal pages", label: "Privacy · Information we collect (intro)", type: "textarea", value: "We may collect, use, store and transfer different kinds of personal data about you which we have grouped together as follows:" },
  { key: "privacy.collectItems", group: "Legal pages", label: "Privacy · Data categories", type: "textarea", help: "One per line: Label | description", value: "Identity Data | includes first name, last name, username or similar identifier, and title.\nContact Data | includes billing address, delivery address, email address and telephone numbers.\nFinancial Data | includes bank account and payment card details (processed securely via our partners).\nTransaction Data | includes details about payments to and from you and other details of products and services you have purchased from us.\nTechnical Data | includes internet protocol (IP) address, your login data, browser type and version, and device information." },
  { key: "privacy.use", group: "Legal pages", label: "Privacy · How we use your data", type: "textarea", value: "We use your data to facilitate your bookings, manage your account, provide customer support, and, where permitted, send you marketing communications about our latest travel deals. We only process your personal data when we have a legal basis to do so, such as the performance of a contract or your explicit consent." },
  { key: "privacy.thirdParty", group: "Legal pages", label: "Privacy · Third-party providers", type: "textarea", value: "To provide our services, we share your data with trusted partners including verified airlines, accommodation providers, and secure payment processors. These third parties are only allowed to process your data for specified purposes and in accordance with our instructions." },
  { key: "privacy.security", group: "Legal pages", label: "Privacy · Data security", type: "textarea", value: "We have put in place appropriate security measures to prevent your personal data from being accidentally lost, used or accessed in an unauthorised way, altered or disclosed. We limit access to your personal data to those employees, agents, contractors and other third parties who have a business need to know." },
  { key: "privacy.rights", group: "Legal pages", label: "Privacy · Your legal rights", type: "textarea", value: "Under certain circumstances, you have rights under data protection laws in relation to your personal data, including the right to request access, correction, erasure, restriction, transfer, or to object to processing." },

  // Contact page
  { key: "contact.eyebrow", group: "Contact page", label: "Eyebrow label", type: "text", value: "Contact Support" },
  { key: "contact.heading", group: "Contact page", label: "Headline (first line)", type: "text", value: "We're here" },
  { key: "contact.headingAccent", group: "Contact page", label: "Headline (accent line)", type: "text", value: "for you." },
  { key: "contact.intro", group: "Contact page", label: "Intro paragraph", type: "textarea", value: "Have a question about a booking or want to partner with us? Reach out and our team of travel experts will assist you." },
  { key: "contact.email", group: "Contact page", label: "Email shown on card", type: "email", value: "hello@flybeth.com" },
  { key: "contact.phone", group: "Contact page", label: "Phone shown on card", type: "text", value: "+1 (800) FLY-BETH" },
  { key: "contact.phoneHref", group: "Contact page", label: "Phone dial value", type: "phone", value: "+18003592384" },
  { key: "contact.address", group: "Contact page", label: "Corporate office address", type: "textarea", help: "Line breaks are preserved", value: "1500 S Dairy Ashford Road\nSuite 207 # 703\nHouston, TX 77077" },
  { key: "contact.hours", group: "Contact page", label: "Support hours", type: "textarea", help: "Line breaks are preserved", value: "Mon - Fri: 9:00 AM - 6:00 PM (GMT)\nSat: 10:00 AM - 2:00 PM (GMT)" },
  { key: "privacy.email", group: "Legal pages", label: "Privacy contact email", type: "email", value: "privacy@flybeth.com" },

  // Social
  { key: "social.linkedin", group: "Social links", label: "LinkedIn URL", type: "url", value: "https://linkedin.com/company/flybeth" },
  { key: "social.facebook", group: "Social links", label: "Facebook URL", type: "url", value: "https://facebook.com/flybeth" },
  { key: "social.instagram", group: "Social links", label: "Instagram URL", type: "url", value: "https://instagram.com/flybeth" },
  { key: "social.x", group: "Social links", label: "X (Twitter) URL", type: "url", value: "https://x.com/flybeth" },
  { key: "social.tiktok", group: "Social links", label: "TikTok URL", type: "url", value: "https://tiktok.com/@flybeth" },
];
