// server.ts
import dotenv from "dotenv";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// server/auth.ts
import crypto from "node:crypto";
var SESSION_COOKIE_NAME = "mm_admin_sid";
var SESSION_TTL_MS = 8 * 60 * 60 * 1e3;
var MAX_LOGIN_ATTEMPTS = 5;
var RATE_LIMIT_WINDOW_MS = 15 * 60 * 1e3;
var DUMMY_PASSWORD_HASH = hashPassword(crypto.randomBytes(24).toString("hex"));
function hashPassword(password, saltHex) {
  const salt = saltHex ?? crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  try {
    const expectedBuf = Buffer.from(expectedHex, "hex");
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (expectedBuf.length === 0 || expectedBuf.length !== derivedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, derivedBuf);
  } catch {
    return false;
  }
}
function constantTimeEqualString(a, b) {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}
function loadAdminAuthConfig(env = process.env) {
  const username = (env.ADMIN_USERNAME ?? "").trim();
  const envHash = (env.ADMIN_PASSWORD_HASH ?? "").trim();
  const envPlain = env.ADMIN_PASSWORD ?? "";
  let passwordHash = "";
  if (envHash.startsWith("scrypt$") && envHash.split("$").length === 3) {
    passwordHash = envHash;
  } else if (envPlain.length > 0) {
    passwordHash = hashPassword(envPlain);
  }
  const rawSecret = (env.ADMIN_SESSION_SECRET ?? "").trim();
  const sessionSecret = rawSecret.length >= 16 ? rawSecret : crypto.randomBytes(32).toString("hex");
  return {
    username,
    passwordHash,
    sessionSecret,
    isConfigured: Boolean(username && passwordHash)
  };
}
function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx <= 0) continue;
    const name = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      cookies[name] = decodeURIComponent(val);
    } catch {
      cookies[name] = val;
    }
  }
  return cookies;
}
function isHttpsRequest(req) {
  if (req.secure) return true;
  const proto = req.headers["x-forwarded-proto"];
  if (typeof proto === "string") {
    return proto.split(",")[0].trim().toLowerCase() === "https";
  }
  return false;
}
var AdminAuthManager = class {
  constructor(config) {
    this.sessions = /* @__PURE__ */ new Map();
    this.loginFailures = /* @__PURE__ */ new Map();
    this.requireAdminAuth = (req, res, next) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
      const session = this.getSessionFromRequest(req);
      if (!session) {
        res.status(401).json({ error: "Authentication required. Please log in as admin." });
        return;
      }
      req.adminSession = session;
      next();
    };
    this.config = config ?? loadAdminAuthConfig();
  }
  get isConfigured() {
    return this.config.isConfigured;
  }
  signSessionId(sessionId) {
    return crypto.createHmac("sha256", this.config.sessionSecret).update(sessionId).digest("hex");
  }
  pruneExpiredSessions(now) {
    for (const [id, session] of this.sessions.entries()) {
      if (session.expiresAt <= now) {
        this.sessions.delete(id);
      }
    }
  }
  checkRateLimit(clientKey, now = Date.now()) {
    const entry = this.loginFailures.get(clientKey);
    if (!entry) {
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if (now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
      this.loginFailures.delete(clientKey);
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if (entry.failures >= MAX_LOGIN_ATTEMPTS) {
      const remainingMs = RATE_LIMIT_WINDOW_MS - (now - entry.windowStart);
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1e3))
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }
  recordLoginFailure(clientKey, now = Date.now()) {
    const existing = this.loginFailures.get(clientKey);
    if (!existing || now - existing.windowStart >= RATE_LIMIT_WINDOW_MS) {
      this.loginFailures.set(clientKey, { failures: 1, windowStart: now });
      return;
    }
    existing.failures += 1;
  }
  clearLoginFailures(clientKey) {
    this.loginFailures.delete(clientKey);
  }
  verifyCredentials(usernameInput, passwordInput) {
    if (!this.config.isConfigured) {
      return { ok: false, reason: "not_configured" };
    }
    const normalizedUser = usernameInput.trim();
    const userMatches = constantTimeEqualString(normalizedUser, this.config.username);
    const hashToCheck = userMatches ? this.config.passwordHash : DUMMY_PASSWORD_HASH;
    const passwordMatches = verifyPassword(passwordInput, hashToCheck);
    if (userMatches && passwordMatches) {
      return { ok: true, username: this.config.username };
    }
    return { ok: false, reason: "invalid" };
  }
  createSession(username, now = Date.now()) {
    this.pruneExpiredSessions(now);
    const id = crypto.randomBytes(32).toString("hex");
    const session = {
      id,
      username,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
      lastSeenAt: now
    };
    this.sessions.set(id, session);
    const token = `${id}.${this.signSessionId(id)}`;
    return { token, session };
  }
  verifySessionToken(token, now = Date.now()) {
    if (!token) return null;
    const dotIndex = token.indexOf(".");
    if (dotIndex <= 0) return null;
    const sessionId = token.slice(0, dotIndex);
    const providedSig = token.slice(dotIndex + 1);
    if (!/^[a-f0-9]{64}$/i.test(sessionId) || !/^[a-f0-9]{64}$/i.test(providedSig)) {
      return null;
    }
    const expectedSig = this.signSessionId(sessionId);
    const expectedBuf = Buffer.from(expectedSig, "hex");
    const providedBuf = Buffer.from(providedSig, "hex");
    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      return null;
    }
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    if (session.expiresAt <= now) {
      this.sessions.delete(sessionId);
      return null;
    }
    session.lastSeenAt = now;
    return session;
  }
  destroySessionToken(token) {
    if (!token) return;
    const dotIndex = token.indexOf(".");
    const sessionId = dotIndex > 0 ? token.slice(0, dotIndex) : token;
    this.sessions.delete(sessionId);
  }
  getSessionFromRequest(req) {
    const cookies = parseCookies(req.headers.cookie);
    return this.verifySessionToken(cookies[SESSION_COOKIE_NAME]);
  }
  setSessionCookie(res, token, req) {
    const maxAgeSec = Math.floor(SESSION_TTL_MS / 1e3);
    const parts = [
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      `Max-Age=${maxAgeSec}`
    ];
    if (isHttpsRequest(req)) {
      parts.push("Secure");
    }
    res.setHeader("Set-Cookie", parts.join("; "));
  }
  clearSessionCookie(res, req) {
    const parts = [
      `${SESSION_COOKIE_NAME}=`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      "Max-Age=0",
      "Expires=Thu, 01 Jan 1970 00:00:00 GMT"
    ];
    if (isHttpsRequest(req)) {
      parts.push("Secure");
    }
    res.setHeader("Set-Cookie", parts.join("; "));
  }
};
function verifySameOrigin(req, res, next) {
  const host = req.headers.host;
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  if (origin && host) {
    try {
      const parsed = new URL(origin);
      if (parsed.host !== host) {
        res.status(403).json({ error: "Cross-origin request rejected." });
        return;
      }
    } catch {
      res.status(403).json({ error: "Invalid origin header." });
      return;
    }
  } else if (referer && host) {
    try {
      const parsed = new URL(referer);
      if (parsed.host !== host) {
        res.status(403).json({ error: "Cross-origin request rejected." });
        return;
      }
    } catch {
      res.status(403).json({ error: "Invalid referer header." });
      return;
    }
  }
  next();
}

// src/data/mockData.ts
var IMAGES = {
  heroGala: "/src/assets/images/hero_luxury_gala_1796882841312.jpg",
  wedding: "/src/assets/images/service_wedding_decor_1796882842968.jpg",
  travel: "/src/assets/images/service_travel_retreat_1796882842571.jpg",
  concert: "/src/assets/images/service_music_concert_1796882845092.jpg",
  party: "/src/assets/images/service_corporate_party_1796882845202.jpg",
  photography: "/src/assets/images/service_photography_cinema_1796882845518.jpg"
};
var INITIAL_SERVICES = [
  {
    id: "wedding",
    title: "Wedding Event Decoration",
    shortTitle: "Wedding Decoration",
    category: "Weddings",
    tagline: "Timeless floral architecture & regal mandap artistry",
    description: "Bespoke floral mandaps, candlelit reception stages, and luxury banquet styling crafted for unforgettable ceremonies.",
    longDescription: "From intimate heritage courtyards to grand five-star ballrooms, our floral architects and lighting directors transform wedding venues into living works of art. Every detail\u2014from hand-strung jasmine canopies to crystal chandelier rigs\u2014is managed end to end.",
    image: IMAGES.wedding,
    iconName: "Heart",
    startingPrice: 3e4,
    plans: [
      {
        id: "wed-basic",
        name: "Basic",
        subtitle: "Intimate Ceremonies",
        price: 3e4,
        unitLabel: "per event",
        description: "Refined floral backdrop and warm ambient lighting for close-knit gatherings.",
        features: [
          "Custom 16ft floral stage backdrop",
          "Fresh marigold & rose entrance arch",
          "Warm LED ambient uplighting",
          "Bride & groom plush seating set",
          "On-site decor coordinator"
        ]
      },
      {
        id: "wed-premium",
        name: "Premium",
        subtitle: "Signature Grandeur",
        price: 8e4,
        unitLabel: "per event",
        isPopular: true,
        description: "Full-venue designer styling with cascading blooms, chandelier accents, and walkway decor.",
        features: [
          "Designer floral mandap or reception stage",
          "Candlelit floral aisle & photo-booth wall",
          "Crystal chandelier & fairy-light canopy",
          "20 VIP table floral centerpieces",
          "Dedicated 6-member styling crew"
        ]
      },
      {
        id: "wed-royal",
        name: "Royal",
        subtitle: "Palatial Bespoke Edition",
        price: 2e5,
        unitLabel: "per event",
        description: "Complete palace-grade architectural transformation with imported orchids and bespoke lighting design.",
        features: [
          "3D custom architectural mandap & grand stage",
          "Imported Dutch roses, orchids & silk drapery",
          "Full venue intelligent mood lighting & chandeliers",
          "Lounge furniture, dining styling & floral tunnel",
          "Multi-day wedding creative director"
        ]
      }
    ]
  },
  {
    id: "travel",
    title: "Travelling Package",
    shortTitle: "Curated Travel",
    category: "Travel",
    tagline: "Handcrafted hill-station, backwater & coastal escapes",
    description: "All-inclusive leisure and group getaways across Ooty, Kodaikanal, Kerala backwaters, and luxury coastal Goa.",
    longDescription: "Whether planning a destination pre-wedding retreat, corporate offsite, or family holiday, our curated itineraries blend boutique resorts, private transfers, and insider local experiences with transparent per-person pricing.",
    image: IMAGES.travel,
    iconName: "Compass",
    isPerPerson: true,
    startingPrice: 4500,
    plans: [
      {
        id: "trv-economy",
        name: "Economy",
        subtitle: "Ooty / Kodaikanal \xB7 3 Days",
        price: 4500,
        unitLabel: "per person",
        description: "Misty hill-station getaway with cozy resort stays, sightseeing, and bonfire evenings.",
        features: [
          "2 nights in curated Ooty or Kodaikanal resort",
          "Daily breakfast & evening campfire dinner",
          "AC coach sightseeing & tea-estate visit",
          "Botanical garden & lake boating passes",
          "24/7 trip captain assistance"
        ]
      },
      {
        id: "trv-standard",
        name: "Standard",
        subtitle: "Kerala Backwaters \xB7 4 Days",
        price: 12500,
        unitLabel: "per person",
        isPopular: true,
        description: "Private houseboat cruise in Alleppey paired with Munnar tea-hills boutique hospitality.",
        features: [
          "3 nights: Munnar hillside resort + Alleppey houseboat",
          "Private AC sedan transfers & chauffeur",
          "Traditional Kerala Sadhya & candlelit cruise dinner",
          "Guided spice plantation & waterfall excursion",
          "Dedicated concierge & flexible itinerary"
        ]
      },
      {
        id: "trv-luxury",
        name: "Luxury",
        subtitle: "Goa Coastal Retreat \xB7 5 Days",
        price: 24e3,
        unitLabel: "per person",
        description: "Five-star beachfront resort escape in Goa with private yacht sundowner and fine dining.",
        features: [
          "4 nights at 5-star beachfront resort in South Goa",
          "Private sunset yacht charter with curated menu",
          "Chauffeured airport pickup & luxury SUV transit",
          "Couple or group spa session & beach cabana",
          "VIP club & gourmet dining reservations"
        ]
      }
    ]
  },
  {
    id: "concert",
    title: "Music Concert",
    shortTitle: "Music Concerts",
    category: "Concerts",
    tagline: "Arena-grade sound, lighting & live audience ticketing",
    description: "Turnkey concert production for organizers plus seamless reserved-seat ticketing for live music fans.",
    longDescription: "From college festivals to 15,000-seat stadium tours, MM EventNest engineers concert-grade line-array acoustics, kinetic stage lighting, artist hospitality, and real-time QR ticket management.",
    image: IMAGES.concert,
    iconName: "Music",
    startingPrice: 25e3,
    plans: [
      {
        id: "con-basic",
        name: "Basic",
        subtitle: "Acoustic & Club Show",
        price: 25e3,
        unitLabel: "organizer plan",
        description: "Crisp live sound and stage lighting tailored for intimate auditoriums and indie showcases.",
        features: [
          "Line-array PA system (up to 400 guests)",
          "12-channel digital mixer & stage monitors",
          "LED par lights & warm stage wash rig",
          "On-site audio & lighting technician",
          "Digital QR ticketing portal setup"
        ]
      },
      {
        id: "con-premium",
        name: "Premium",
        subtitle: "Festival & College Arena",
        price: 75e3,
        unitLabel: "organizer plan",
        isPopular: true,
        description: "Full truss stage, moving-head beam show, LED backdrop, and managed entry gates.",
        features: [
          "Concert truss stage with 24ft LED video wall",
          "Pro concert sound rig (up to 2,500 guests)",
          "Synchronized moving-head beam & haze FX",
          "Artist green room & backstage hospitality",
          "4 QR gate scanners & crowd marshal team"
        ]
      },
      {
        id: "con-royal",
        name: "Royal",
        subtitle: "Stadium Mega Production",
        price: 2e5,
        unitLabel: "organizer plan",
        description: "Broadcast-grade stadium concert engineering with pyrotechnics, VIP lounges, and full promotion.",
        features: [
          "60ft festival main stage with dual IMAG LED screens",
          "Arena-class acoustic array (10,000+ audience)",
          "Cold-spark pyrotechnics, CO2 jets & laser array",
          "VIP hospitality lounge & multi-gate QR entry",
          "End-to-end artist management & show direction"
        ]
      }
    ],
    audienceTiers: [
      {
        zone: "vip",
        name: "VIP Front Stage",
        price: 1500,
        perks: [
          "Front rows A\u2013B directly facing main stage",
          "Express VIP red-carpet gate entry",
          "Complimentary lounge refreshment voucher"
        ]
      },
      {
        zone: "gold",
        name: "Gold Enclosure",
        price: 800,
        perks: [
          "Prime centered acoustics in rows C\u2013E",
          "Dedicated Gold arena seating & sightlines",
          "Priority merchandise counter access"
        ]
      },
      {
        zone: "regular",
        name: "Regular Gallery",
        price: 499,
        perks: [
          "Reserved arena seating in rows F\u2013H",
          "Full view of main stage & IMAG LED screens",
          "Instant digital QR pass delivery"
        ]
      }
    ]
  },
  {
    id: "party",
    title: "Birthday & Corporate Party Planning",
    shortTitle: "Birthday & Corporate",
    category: "Parties",
    tagline: "Milestone soir\xE9es, executive galas & themed celebrations",
    description: "Polished milestone birthday parties, annual corporate awards nights, and product launch celebrations.",
    longDescription: "Whether hosting an intimate 50th milestone celebration or a 500-guest executive summit dinner, we orchestrate bespoke theming, live entertainment, gourmet catering coordination, and flawless run-of-show execution.",
    image: IMAGES.party,
    iconName: "Sparkles",
    startingPrice: 15e3,
    plans: [
      {
        id: "pty-basic",
        name: "Basic",
        subtitle: "Private Celebration",
        price: 15e3,
        unitLabel: "per event",
        description: "Chic themed decor, custom welcome signage, and curated music for intimate parties.",
        features: [
          "Custom balloon & floral arch backdrop",
          "Personalized acrylic welcome easel",
          "Ambient table centerpieces & cake table styling",
          "Curated playlist & Bluetooth PA speaker setup",
          "Event host coordination (4 hours)"
        ]
      },
      {
        id: "pty-premium",
        name: "Premium",
        subtitle: "Signature Gala & DJ Night",
        price: 45e3,
        unitLabel: "per event",
        isPopular: true,
        description: "Complete themed lounge styling, live DJ console, interactive photo booth, and emcee.",
        features: [
          "Designer themed stage, lounge & banquet decor",
          "Professional live DJ with intelligent dance lighting",
          "360\xB0 interactive glam photo booth",
          "Bilingual emcee & curated party games",
          "Dedicated hospitality & vendor manager"
        ]
      },
      {
        id: "pty-royal",
        name: "Royal",
        subtitle: "Executive & Grand Milestone",
        price: 12e4,
        unitLabel: "per event",
        description: "Five-star ballroom production with live band, LED stage branding, and full concierge hospitality.",
        features: [
          "Bespoke ballroom transformation & LED backdrop",
          "Live 5-piece jazz/fusion band + after-party DJ",
          "Red-carpet arrival, valet & VIP guest concierge",
          "Custom return gifts & gourmet bar styling",
          "Full show-calling production team"
        ]
      }
    ]
  },
  {
    id: "photography",
    title: "Photography & Videography",
    shortTitle: "Photo & Cinema",
    category: "Photography",
    tagline: "Editorial candid stills, 4K films & aerial drone storytelling",
    description: "Documentary-grade wedding photography, cinematic highlight reels, and licensed 4K aerial drone coverage.",
    longDescription: "Our visual storytellers capture genuine emotion with cinema-grade optics and natural color grading. Receive fast-turnaround gallery previews alongside heirloom handcrafted albums and theatrical 4K films.",
    image: IMAGES.photography,
    iconName: "Camera",
    startingPrice: 8e3,
    plans: [
      {
        id: "pho-only",
        name: "Photo Only",
        subtitle: "Candid & Editorial Stills",
        price: 8e3,
        unitLabel: "per session",
        description: "Crisp candid and portrait photography ideal for birthdays, engagements, and corporate mixers.",
        features: [
          "1 senior candid photographer (up to 6 hours)",
          "250+ color-graded high-resolution digital photos",
          "Private cloud gallery delivered in 5 days",
          "Same-day 15-photo social highlight preview",
          "Full personal print & share rights"
        ]
      },
      {
        id: "pho-video",
        name: "Photo + Video",
        subtitle: "Stills & 4K Highlight Film",
        price: 2e4,
        unitLabel: "per event",
        isPopular: true,
        description: "Dual-crew candid photography paired with stabilized 4K cinematic highlight storytelling.",
        features: [
          "2-member crew: candid photographer + filmmaker",
          "500+ edited stills & handcrafted 30-page album",
          "4\u20136 min cinematic 4K highlight film with music",
          "Full-length documentary event edit",
          "Priority 7-day cloud & USB delivery"
        ]
      },
      {
        id: "pho-drone",
        name: "Drone + Cinematic",
        subtitle: "Signature Cinema Production",
        price: 5e4,
        unitLabel: "full coverage",
        description: "Multi-camera cinema production with licensed 4K aerial drone sweeps and same-day reel.",
        features: [
          "4-member cinema crew (2 photo, 2 cinema rigs)",
          "Licensed 4K aerial drone venue & baraat sweeps",
          "Same-day edited 60-second celebration teaser",
          "Theatrical 12-min wedding/event film + raw archive",
          "2 luxury Italian-bound heirloom photo albums"
        ]
      }
    ]
  }
];
function generateConcertSeats(tierPrices, bookedIds = []) {
  const bookedSet = new Set(bookedIds);
  const rows = [
    { row: "A", zone: "vip" },
    { row: "B", zone: "vip" },
    { row: "C", zone: "gold" },
    { row: "D", zone: "gold" },
    { row: "E", zone: "gold" },
    { row: "F", zone: "regular" },
    { row: "G", zone: "regular" },
    { row: "H", zone: "regular" }
  ];
  const seats = [];
  for (const { row, zone } of rows) {
    for (let num = 1; num <= 10; num++) {
      const id = `${row}${num}`;
      seats.push({
        id,
        row,
        number: num,
        zone,
        price: tierPrices[zone],
        status: bookedSet.has(id) ? "booked" : "available"
      });
    }
  }
  return seats;
}
var GALLERY_ITEMS = [
  {
    id: "g1",
    title: "Royal Gala Courtyard",
    category: "Weddings",
    location: "Bespoke Decor",
    image: IMAGES.heroGala,
    span: "md:col-span-2 md:row-span-2"
  },
  {
    id: "g2",
    title: "Floral Mandap Architecture",
    category: "Wedding Decor",
    location: "Ceremony Styling",
    image: IMAGES.wedding,
    span: ""
  },
  {
    id: "g3",
    title: "Arena Concert Production",
    category: "Music Concerts",
    location: "Live Stage & Lighting",
    image: IMAGES.concert,
    span: ""
  },
  {
    id: "g4",
    title: "Curated Hill & Coastal Retreats",
    category: "Curated Travel",
    location: "Group Packages",
    image: IMAGES.travel,
    span: ""
  },
  {
    id: "g5",
    title: "Executive Ballroom Styling",
    category: "Corporate & Parties",
    location: "Gala Production",
    image: IMAGES.party,
    span: ""
  },
  {
    id: "g6",
    title: "4K Cinema Storytelling",
    category: "Photography & Film",
    location: "Photo & Drone",
    image: IMAGES.photography,
    span: "md:col-span-2"
  }
];

// src/utils/bookingLogic.ts
function verifyTicketScan(rawCode, tickets) {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) {
    return {
      status: "not_found",
      message: "Please enter or scan a ticket code."
    };
  }
  const found = tickets.find(
    (t) => t.ticketCode.toUpperCase() === normalized || t.id.toUpperCase() === normalized
  );
  if (!found) {
    return {
      status: "not_found",
      message: `No valid concert ticket matches "${normalized}".`
    };
  }
  if (found.scanned) {
    return {
      status: "already_used",
      ticket: found,
      message: `Already Used \u2014 Checked in at ${found.scannedAt ?? "earlier today"}.`
    };
  }
  return {
    status: "allowed",
    ticket: found,
    message: "Entry Allowed \u2014 Valid ticket verified for gate admission."
  };
}

// server/store.ts
function cloneData(value) {
  return structuredClone(value);
}
var EventNestStore = class {
  constructor() {
    this.services = cloneData(INITIAL_SERVICES);
    this.concerts = [];
    this.bookings = [];
    this.tickets = [];
    this.inquiries = [];
    this.scanLogs = [];
  }
  getPublicStorefront() {
    return {
      services: cloneData(this.services),
      concerts: cloneData(this.concerts),
      bookings: this.bookings.map((b) => ({
        ...b,
        customerEmail: "",
        customerPhone: "",
        notes: void 0
      })),
      tickets: this.tickets.map((t) => ({
        ...t,
        holderEmail: ""
      }))
    };
  }
  getAdminDashboard() {
    return {
      services: cloneData(this.services),
      concerts: cloneData(this.concerts),
      bookings: cloneData(this.bookings),
      tickets: cloneData(this.tickets),
      inquiries: cloneData(this.inquiries),
      scanLogs: cloneData(this.scanLogs)
    };
  }
  addBooking(input) {
    if (!input || !input.serviceId || !input.planId || !input.customerName?.trim()) {
      return { ok: false, error: "Invalid booking payload." };
    }
    const service = this.services.find((s) => s.id === input.serviceId);
    if (!service) {
      return { ok: false, error: "Selected service does not exist." };
    }
    const plan = service.plans.find((p) => p.id === input.planId);
    if (!plan) {
      return { ok: false, error: "Selected service plan does not exist." };
    }
    const guestCount = Math.max(1, Math.floor(Number(input.guestCount) || 1));
    const totalAmount = service.isPerPerson ? plan.price * guestCount : plan.price;
    const advanceAmount = Math.round(totalAmount * 0.3);
    const booking = {
      id: input.id || `MMB-${(/* @__PURE__ */ new Date()).getFullYear()}-${Math.floor(4200 + Math.random() * 5700)}`,
      serviceId: service.id,
      serviceTitle: service.title,
      planId: plan.id,
      planName: input.planName || plan.name,
      eventDate: input.eventDate,
      city: input.city.trim(),
      venue: input.venue.trim(),
      guestCount,
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail.trim(),
      customerPhone: input.customerPhone.trim(),
      notes: input.notes?.trim() || void 0,
      totalAmount,
      advanceAmount,
      status: "pending",
      createdAt: input.createdAt || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
    };
    this.bookings = [booking, ...this.bookings];
    return { ok: true, booking: cloneData(booking) };
  }
  cancelCustomerBooking(bookingId) {
    const target = this.bookings.find((b) => b.id === bookingId);
    if (!target) {
      return { ok: false, error: "Booking not found.", statusCode: 404 };
    }
    if (target.status !== "pending") {
      return {
        ok: false,
        error: "Only pending bookings can be cancelled by customer.",
        statusCode: 400
      };
    }
    target.status = "cancelled";
    return { ok: true, booking: cloneData(target) };
  }
  updateBookingStatus(bookingId, status) {
    const target = this.bookings.find((b) => b.id === bookingId);
    if (!target) return null;
    target.status = status;
    return cloneData(target);
  }
  deleteBooking(bookingId) {
    const prevLen = this.bookings.length;
    this.bookings = this.bookings.filter((b) => b.id !== bookingId);
    return this.bookings.length < prevLen;
  }
  addTicketOrder(input) {
    if (!input || !input.concertId || !Array.isArray(input.seatIds) || input.seatIds.length === 0) {
      return { ok: false, error: "Invalid ticket order payload.", statusCode: 400 };
    }
    const concert = this.concerts.find((c) => c.id === input.concertId);
    if (!concert) {
      return { ok: false, error: "Concert not found.", statusCode: 404 };
    }
    const seatMap = new Map(concert.seats.map((s) => [s.id, s]));
    const requested = Array.from(new Set(input.seatIds));
    let subtotal = 0;
    const zones = /* @__PURE__ */ new Set();
    for (const seatId of requested) {
      const seat = seatMap.get(seatId);
      if (!seat) {
        return { ok: false, error: `Seat ${seatId} does not exist.`, statusCode: 400 };
      }
      if (seat.status === "booked") {
        return { ok: false, error: `Seat ${seatId} is already booked.`, statusCode: 409 };
      }
      subtotal += seat.price;
      zones.add(seat.zone);
    }
    const convenienceFee = Math.round(subtotal * 0.05);
    const totalPaid = subtotal + convenienceFee;
    const bookedSet = new Set(requested);
    concert.seats = concert.seats.map(
      (s) => bookedSet.has(s.id) ? { ...s, status: "booked" } : s
    );
    const order = {
      id: input.id || `TKT-${Date.now().toString().slice(-4)}`,
      ticketCode: input.ticketCode || `MMT-${(/* @__PURE__ */ new Date()).getFullYear()}-${Math.floor(1e3 + Math.random() * 8999)}`,
      concertId: concert.id,
      concertTitle: concert.title,
      artist: concert.artist,
      concertDate: concert.date,
      concertTime: concert.time,
      venue: concert.venue,
      city: concert.city,
      image: concert.image,
      seatIds: requested,
      zones: Array.from(zones),
      holderName: input.holderName.trim(),
      holderEmail: input.holderEmail.trim(),
      paymentMethod: input.paymentMethod === "card" ? "card" : "upi",
      totalPaid,
      purchasedAt: input.purchasedAt || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
      scanned: false
    };
    this.tickets = [order, ...this.tickets];
    return { ok: true, order: cloneData(order), concert: cloneData(concert) };
  }
  addServicePlan(serviceId, input) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc || !input.name?.trim()) return null;
    const newPlan = {
      id: `${serviceId.slice(0, 3)}-${Date.now().toString().slice(-5)}`,
      name: input.name.trim(),
      subtitle: input.subtitle?.trim() || void 0,
      price: Math.max(500, Math.round(Number(input.price) || 5e3)),
      unitLabel: input.unitLabel?.trim() || (svc.isPerPerson ? "per person" : "per event"),
      isPopular: Boolean(input.isPopular),
      description: input.description?.trim() || `${input.name.trim()} event package.`,
      features: Array.isArray(input.features) && input.features.length > 0 ? input.features.map((f) => f.trim()).filter(Boolean) : ["Dedicated event coordinator", "Transparent INR pricing"]
    };
    if (newPlan.isPopular) {
      svc.plans = svc.plans.map((p) => ({ ...p, isPopular: false }));
    }
    svc.plans = [...svc.plans, newPlan];
    svc.startingPrice = Math.min(...svc.plans.map((p) => p.price));
    return cloneData(svc);
  }
  updateServicePlan(serviceId, planId, updates) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    const exists = svc.plans.some((p) => p.id === planId);
    if (!exists) return null;
    svc.plans = svc.plans.map((p) => {
      if (p.id === planId) {
        return {
          ...p,
          name: typeof updates.name === "string" && updates.name.trim() ? updates.name.trim() : p.name,
          subtitle: typeof updates.subtitle === "string" ? updates.subtitle.trim() || void 0 : p.subtitle,
          price: typeof updates.price === "number" && Number.isFinite(updates.price) ? Math.max(500, Math.round(updates.price)) : p.price,
          description: typeof updates.description === "string" && updates.description.trim() ? updates.description.trim() : p.description,
          isPopular: typeof updates.isPopular === "boolean" ? updates.isPopular : p.isPopular
        };
      }
      return updates.isPopular ? { ...p, isPopular: false } : p;
    });
    svc.startingPrice = Math.min(...svc.plans.map((p) => p.price));
    return cloneData(svc);
  }
  deleteServicePlan(serviceId, planId) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    const prevLen = svc.plans.length;
    svc.plans = svc.plans.filter((p) => p.id !== planId);
    if (svc.plans.length === prevLen) return null;
    svc.startingPrice = svc.plans.length > 0 ? Math.min(...svc.plans.map((p) => p.price)) : 0;
    return cloneData(svc);
  }
  updateConcertPrices(concertId, tierPrices) {
    const concert = this.concerts.find((c) => c.id === concertId);
    if (!concert) return null;
    const sanitized = {
      vip: Math.max(100, Math.round(Number(tierPrices.vip) || concert.tierPrices.vip)),
      gold: Math.max(100, Math.round(Number(tierPrices.gold) || concert.tierPrices.gold)),
      regular: Math.max(100, Math.round(Number(tierPrices.regular) || concert.tierPrices.regular))
    };
    concert.tierPrices = sanitized;
    concert.seats = concert.seats.map((s) => ({
      ...s,
      price: sanitized[s.zone]
    }));
    return cloneData(concert);
  }
  updateConcert(concertId, updates) {
    const concert = this.concerts.find((c) => c.id === concertId);
    if (!concert) return null;
    if (typeof updates.title === "string" && updates.title.trim()) {
      concert.title = updates.title.trim();
    }
    if (typeof updates.artist === "string" && updates.artist.trim()) {
      concert.artist = updates.artist.trim();
    }
    if (typeof updates.genre === "string" && updates.genre.trim()) {
      concert.genre = updates.genre.trim();
    }
    if (typeof updates.date === "string" && updates.date.trim()) {
      concert.date = updates.date.trim();
    }
    if (typeof updates.time === "string" && updates.time.trim()) {
      concert.time = updates.time.trim();
    }
    if (typeof updates.city === "string" && updates.city.trim()) {
      concert.city = updates.city.trim();
    }
    if (typeof updates.venue === "string" && updates.venue.trim()) {
      concert.venue = updates.venue.trim();
    }
    if (typeof updates.description === "string" && updates.description.trim()) {
      concert.description = updates.description.trim();
    }
    if (typeof updates.isFeatured === "boolean") {
      if (updates.isFeatured) {
        this.concerts = this.concerts.map((c) => ({ ...c, isFeatured: c.id === concertId }));
      } else {
        concert.isFeatured = false;
      }
    }
    return cloneData(concert);
  }
  deleteConcert(concertId) {
    const prevLen = this.concerts.length;
    this.concerts = this.concerts.filter((c) => c.id !== concertId);
    return this.concerts.length < prevLen;
  }
  addConcert(input) {
    if (!input.title?.trim() || !input.artist?.trim() || !input.venue?.trim()) {
      return null;
    }
    const tierPrices = {
      vip: Math.max(100, Math.round(Number(input.tierPrices?.vip) || 1500)),
      gold: Math.max(100, Math.round(Number(input.tierPrices?.gold) || 800)),
      regular: Math.max(100, Math.round(Number(input.tierPrices?.regular) || 499))
    };
    const isFeatured = Boolean(input.isFeatured ?? this.concerts.length === 0);
    if (isFeatured) {
      this.concerts = this.concerts.map((c) => ({ ...c, isFeatured: false }));
    }
    const created = {
      id: `con-${Date.now().toString().slice(-5)}`,
      title: input.title.trim(),
      artist: input.artist.trim(),
      genre: input.genre?.trim() || "Live Arena Concert",
      date: input.date?.trim() || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
      time: input.time?.trim() || "7:00 PM",
      venue: input.venue.trim(),
      city: input.city?.trim() || "Chennai",
      image: IMAGES.concert,
      description: input.description?.trim() || "Live arena performance with VIP, Gold, and Regular reserved seating.",
      isFeatured,
      tierPrices,
      seats: generateConcertSeats(tierPrices, [])
    };
    this.concerts = [created, ...this.concerts];
    return cloneData(created);
  }
  verifyAndScanTicket(rawCode) {
    const result = verifyTicketScan(rawCode, this.tickets);
    const nowTime = (/* @__PURE__ */ new Date()).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit"
    });
    if (result.status === "allowed" && result.ticket) {
      const targetId = result.ticket.id;
      this.tickets = this.tickets.map(
        (t) => t.id === targetId ? { ...t, scanned: true, scannedAt: nowTime } : t
      );
    }
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ticketCode: rawCode.trim().toUpperCase() || "EMPTY",
      status: result.status,
      holderName: result.ticket?.holderName,
      concertTitle: result.ticket?.concertTitle,
      seats: result.ticket?.seatIds.join(", "),
      timestamp: nowTime
    };
    this.scanLogs = [entry, ...this.scanLogs];
    return {
      result: cloneData(result),
      tickets: cloneData(this.tickets),
      scanLogs: cloneData(this.scanLogs)
    };
  }
  addInquiry(input) {
    if (!input?.name?.trim() || !input?.email?.trim() || !input?.message?.trim()) {
      return { ok: false, error: "Name, email, and message are required." };
    }
    const inquiry = {
      id: `INQ-${Date.now().toString().slice(-5)}`,
      name: input.name.trim(),
      email: input.email.trim(),
      phone: input.phone?.trim() || "",
      topic: input.topic?.trim() || "General Inquiry",
      message: input.message.trim(),
      status: "new",
      createdAt: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
    };
    this.inquiries = [inquiry, ...this.inquiries];
    return { ok: true, inquiry: cloneData(inquiry) };
  }
  updateInquiryStatus(id, status) {
    const target = this.inquiries.find((i) => i.id === id);
    if (!target) return null;
    target.status = status;
    return cloneData(target);
  }
  deleteInquiry(id) {
    const prevLen = this.inquiries.length;
    this.inquiries = this.inquiries.filter((i) => i.id !== id);
    return this.inquiries.length < prevLen;
  }
};

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, ".env") });
function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}
async function createServerApp(options = {}) {
  const app = express();
  const auth = options.authManager ?? new AdminAuthManager(loadAdminAuthConfig(process.env));
  const store = options.store ?? new EventNestStore();
  const isProd = options.isProduction ?? (process.env.NODE_ENV === "production" || process.argv.includes("--prod"));
  const enableVite = options.enableVite ?? !isProd;
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "same-origin");
    next();
  });
  app.use(express.json({ limit: "1mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });
  app.get("/api/storefront", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(store.getPublicStorefront());
  });
  app.post("/api/bookings", (req, res) => {
    const result = store.addBooking(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ booking: result.booking });
  });
  app.post("/api/bookings/:id/cancel", (req, res) => {
    const result = store.cancelCustomerBooking(req.params.id);
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.json({ booking: result.booking });
  });
  app.post("/api/tickets", (req, res) => {
    const result = store.addTicketOrder(req.body);
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.status(201).json({ order: result.order, concert: result.concert });
  });
  app.post("/api/inquiries", (req, res) => {
    const result = store.addInquiry(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ inquiry: result.inquiry });
  });
  app.get("/api/admin/session", (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const session = auth.getSessionFromRequest(req);
    if (!session) {
      res.json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      username: session.username
    });
  });
  app.post("/api/admin/login", verifySameOrigin, (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    if (!auth.isConfigured) {
      res.status(503).json({
        error: "Admin credentials are not configured on the server."
      });
      return;
    }
    const clientIp = getClientIp(req);
    const rateCheck = auth.checkRateLimit(clientIp);
    if (!rateCheck.allowed) {
      res.setHeader("Retry-After", String(rateCheck.retryAfterSeconds));
      res.status(429).json({
        error: `Too many failed login attempts. Please wait ${Math.ceil(
          rateCheck.retryAfterSeconds / 60
        )} minute(s) before trying again.`
      });
      return;
    }
    const username = typeof req.body?.username === "string" ? req.body.username : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!username.trim() || !password) {
      res.status(400).json({ error: "Please enter both username and password." });
      return;
    }
    const verification = auth.verifyCredentials(username, password);
    if (!verification.ok) {
      auth.recordLoginFailure(clientIp);
      res.status(401).json({ error: "Invalid username or password." });
      return;
    }
    auth.clearLoginFailures(clientIp);
    const { token, session } = auth.createSession(verification.username);
    auth.setSessionCookie(res, token, req);
    res.json({
      authenticated: true,
      username: session.username
    });
  });
  app.post("/api/admin/logout", verifySameOrigin, (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const cookies = parseCookies(req.headers.cookie);
    auth.destroySessionToken(cookies[SESSION_COOKIE_NAME]);
    auth.clearSessionCookie(res, req);
    res.json({ authenticated: false });
  });
  app.get("/api/admin/dashboard", auth.requireAdminAuth, (_req, res) => {
    res.json(store.getAdminDashboard());
  });
  app.patch(
    "/api/admin/bookings/:id/status",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const status = req.body?.status;
      if (status !== "confirmed" && status !== "cancelled" && status !== "pending") {
        res.status(400).json({ error: "Invalid booking status." });
        return;
      }
      const updated = store.updateBookingStatus(req.params.id, status);
      if (!updated) {
        res.status(404).json({ error: "Booking not found." });
        return;
      }
      res.json({ booking: updated });
    }
  );
  app.delete(
    "/api/admin/bookings/:id",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const deleted = store.deleteBooking(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: "Booking not found." });
        return;
      }
      res.json({ deleted: true, id: req.params.id });
    }
  );
  app.post(
    "/api/admin/services/:serviceId/plans",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const serviceId = req.params.serviceId;
      const updated = store.addServicePlan(serviceId, req.body);
      if (!updated) {
        res.status(400).json({ error: "Unable to add service plan." });
        return;
      }
      res.status(201).json({ service: updated });
    }
  );
  app.patch(
    "/api/admin/services/:serviceId/plans/:planId",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const serviceId = req.params.serviceId;
      const planId = req.params.planId;
      const updated = store.updateServicePlan(serviceId, planId, {
        name: req.body?.name,
        subtitle: req.body?.subtitle,
        price: req.body?.price,
        description: req.body?.description,
        isPopular: req.body?.isPopular
      });
      if (!updated) {
        res.status(404).json({ error: "Service or plan not found." });
        return;
      }
      res.json({ service: updated });
    }
  );
  app.delete(
    "/api/admin/services/:serviceId/plans/:planId",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const serviceId = req.params.serviceId;
      const planId = req.params.planId;
      const updated = store.deleteServicePlan(serviceId, planId);
      if (!updated) {
        res.status(404).json({ error: "Service or plan not found." });
        return;
      }
      res.json({ service: updated });
    }
  );
  app.patch(
    "/api/admin/concerts/:concertId",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const updated = store.updateConcert(req.params.concertId, req.body);
      if (!updated) {
        res.status(404).json({ error: "Concert not found." });
        return;
      }
      res.json({ concert: updated });
    }
  );
  app.delete(
    "/api/admin/concerts/:concertId",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const deleted = store.deleteConcert(req.params.concertId);
      if (!deleted) {
        res.status(404).json({ error: "Concert not found." });
        return;
      }
      res.json({ deleted: true, id: req.params.concertId });
    }
  );
  app.patch(
    "/api/admin/concerts/:concertId/prices",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const tierPrices = req.body?.tierPrices;
      if (!tierPrices) {
        res.status(400).json({ error: "Missing tierPrices payload." });
        return;
      }
      const updated = store.updateConcertPrices(req.params.concertId, tierPrices);
      if (!updated) {
        res.status(404).json({ error: "Concert not found." });
        return;
      }
      res.json({ concert: updated });
    }
  );
  app.post(
    "/api/admin/concerts",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const created = store.addConcert(req.body);
      if (!created) {
        res.status(400).json({ error: "Concert title, artist, and venue are required." });
        return;
      }
      res.status(201).json({ concert: created });
    }
  );
  app.post(
    "/api/admin/tickets/verify",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const code = typeof req.body?.code === "string" ? req.body.code : "";
      const outcome = store.verifyAndScanTicket(code);
      res.json(outcome);
    }
  );
  app.patch(
    "/api/admin/inquiries/:id/status",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const status = req.body?.status;
      if (status !== "new" && status !== "resolved") {
        res.status(400).json({ error: "Invalid inquiry status." });
        return;
      }
      const updated = store.updateInquiryStatus(req.params.id, status);
      if (!updated) {
        res.status(404).json({ error: "Inquiry not found." });
        return;
      }
      res.json({ inquiry: updated });
    }
  );
  app.delete(
    "/api/admin/inquiries/:id",
    auth.requireAdminAuth,
    verifySameOrigin,
    (req, res) => {
      const deleted = store.deleteInquiry(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: "Inquiry not found." });
        return;
      }
      res.json({ deleted: true, id: req.params.id });
    }
  );
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  app.use("/admin", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    const session = auth.getSessionFromRequest(req);
    const subPath = req.path.replace(/\/+$/, "") || "/";
    if (subPath === "/login") {
      if (session && (req.method === "GET" || req.method === "HEAD")) {
        res.redirect(302, "/admin");
        return;
      }
      next();
      return;
    }
    if (!session) {
      if (req.method === "GET" || req.method === "HEAD") {
        res.redirect(302, "/admin/login");
        return;
      }
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    next();
  });
  if (enableVite) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      root: __dirname,
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    const indexHtml = path.join(distDir, "index.html");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { index: false }));
      app.get("*", (_req, res) => {
        res.sendFile(indexHtml);
      });
    } else {
      app.get("*", (_req, res) => {
        res.status(503).send("Application build not found. Run npm run build first.");
      });
    }
  }
  return app;
}
var isMainEntry = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainEntry) {
  const port = Number(process.env.PORT) || 3e3;
  const host = process.env.HOST || "0.0.0.0";
  createServerApp().then((app) => {
    app.listen(port, host, () => {
      console.log(`MM EventNest server running at http://localhost:${port}`);
    });
  }).catch((err) => {
    console.error("Failed to start MM EventNest server:", err);
    process.exit(1);
  });
}
export {
  createServerApp
};
