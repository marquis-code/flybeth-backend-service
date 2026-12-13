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
  { key: "hero.backgroundImage", group: "Homepage hero", label: "Background image URL", type: "image", value: "" },

  // Deals
  { key: "deals.heading", group: "Deals sections", label: "Featured deals heading", type: "text", value: "Today's travel deals" },
  { key: "deals.subheading", group: "Deals sections", label: "Featured deals sub-heading", type: "textarea", value: "Hand-picked fares and packages, updated daily." },
  { key: "deals.cta", group: "Deals sections", label: "Deals link label", type: "text", value: "See all deals" },

  // Trust
  { key: "trust.line", group: "Trust strip", label: "Partner line", type: "text", value: "Powered by trusted travel partners" },
  { key: "trust.iata", group: "Trust strip", label: "Accreditation text", type: "text", value: "IATA-accredited agency" },

  // Footer
  { key: "footer.tagline", group: "Footer", label: "Support callout", type: "textarea", value: "Enjoy personalized planning with real human support. Call Our Travel Experts 24/7." },
  { key: "footer.newsletterHeading", group: "Footer", label: "Newsletter heading", type: "text", value: "Deals in your inbox" },
  { key: "footer.newsletterText", group: "Footer", label: "Newsletter text", type: "textarea", value: "Occasional deal alerts and price drops. No spam, unsubscribe any time." },
  { key: "footer.copyright", group: "Footer", label: "Copyright", type: "text", value: "© 2026 FLYBETH LLC. All rights reserved." },

  // Social
  { key: "social.facebook", group: "Social links", label: "Facebook URL", type: "url", value: "https://facebook.com/flybeth" },
  { key: "social.instagram", group: "Social links", label: "Instagram URL", type: "url", value: "https://instagram.com/flybeth" },
  { key: "social.x", group: "Social links", label: "X (Twitter) URL", type: "url", value: "https://x.com/flybeth" },
  { key: "social.tiktok", group: "Social links", label: "TikTok URL", type: "url", value: "https://tiktok.com/@flybeth" },
];
