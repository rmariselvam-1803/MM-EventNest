import type {
  Seat,
  SeatZone,
  ServiceItem,
} from '../types';

export const IMAGES = {
  heroGala: '/src/assets/images/hero_luxury_gala_1796882841312.jpg',
  wedding: '/src/assets/images/service_wedding_decor_1796882842968.jpg',
  travel: '/src/assets/images/service_travel_retreat_1796882842571.jpg',
  concert: '/src/assets/images/service_music_concert_1796882845092.jpg',
  party: '/src/assets/images/service_corporate_party_1796882845202.jpg',
  photography: '/src/assets/images/service_photography_cinema_1796882845518.jpg',
};

export const INITIAL_SERVICES: ServiceItem[] = [
  {
    id: 'wedding',
    title: 'Wedding Event Decoration',
    shortTitle: 'Wedding Decoration',
    category: 'Weddings',
    tagline: 'Timeless floral architecture & regal mandap artistry',
    description:
      'Bespoke floral mandaps, candlelit reception stages, and luxury banquet styling crafted for unforgettable ceremonies.',
    longDescription:
      'From intimate heritage courtyards to grand five-star ballrooms, our floral architects and lighting directors transform wedding venues into living works of art. Every detail—from hand-strung jasmine canopies to crystal chandelier rigs—is managed end to end.',
    image: IMAGES.wedding,
    iconName: 'Heart',
    startingPrice: 30000,
    plans: [
      {
        id: 'wed-basic',
        name: 'Basic',
        subtitle: 'Intimate Ceremonies',
        price: 30000,
        unitLabel: 'per event',
        description: 'Refined floral backdrop and warm ambient lighting for close-knit gatherings.',
        features: [
          'Custom 16ft floral stage backdrop',
          'Fresh marigold & rose entrance arch',
          'Warm LED ambient uplighting',
          'Bride & groom plush seating set',
          'On-site decor coordinator',
        ],
      },
      {
        id: 'wed-premium',
        name: 'Premium',
        subtitle: 'Signature Grandeur',
        price: 80000,
        unitLabel: 'per event',
        isPopular: true,
        description: 'Full-venue designer styling with cascading blooms, chandelier accents, and walkway decor.',
        features: [
          'Designer floral mandap or reception stage',
          'Candlelit floral aisle & photo-booth wall',
          'Crystal chandelier & fairy-light canopy',
          '20 VIP table floral centerpieces',
          'Dedicated 6-member styling crew',
        ],
      },
      {
        id: 'wed-royal',
        name: 'Royal',
        subtitle: 'Palatial Bespoke Edition',
        price: 200000,
        unitLabel: 'per event',
        description: 'Complete palace-grade architectural transformation with imported orchids and bespoke lighting design.',
        features: [
          '3D custom architectural mandap & grand stage',
          'Imported Dutch roses, orchids & silk drapery',
          'Full venue intelligent mood lighting & chandeliers',
          'Lounge furniture, dining styling & floral tunnel',
          'Multi-day wedding creative director',
        ],
      },
    ],
  },
  {
    id: 'travel',
    title: 'Travelling Package',
    shortTitle: 'Curated Travel',
    category: 'Travel',
    tagline: 'Handcrafted hill-station, backwater & coastal escapes',
    description:
      'All-inclusive leisure and group getaways across Ooty, Kodaikanal, Kerala backwaters, and luxury coastal Goa.',
    longDescription:
      'Whether planning a destination pre-wedding retreat, corporate offsite, or family holiday, our curated itineraries blend boutique resorts, private transfers, and insider local experiences with transparent per-person pricing.',
    image: IMAGES.travel,
    iconName: 'Compass',
    isPerPerson: true,
    startingPrice: 4500,
    plans: [
      {
        id: 'trv-economy',
        name: 'Economy',
        subtitle: 'Ooty / Kodaikanal · 3 Days',
        price: 4500,
        unitLabel: 'per person',
        description: 'Misty hill-station getaway with cozy resort stays, sightseeing, and bonfire evenings.',
        features: [
          '2 nights in curated Ooty or Kodaikanal resort',
          'Daily breakfast & evening campfire dinner',
          'AC coach sightseeing & tea-estate visit',
          'Botanical garden & lake boating passes',
          '24/7 trip captain assistance',
        ],
      },
      {
        id: 'trv-standard',
        name: 'Standard',
        subtitle: 'Kerala Backwaters · 4 Days',
        price: 12500,
        unitLabel: 'per person',
        isPopular: true,
        description: 'Private houseboat cruise in Alleppey paired with Munnar tea-hills boutique hospitality.',
        features: [
          '3 nights: Munnar hillside resort + Alleppey houseboat',
          'Private AC sedan transfers & chauffeur',
          'Traditional Kerala Sadhya & candlelit cruise dinner',
          'Guided spice plantation & waterfall excursion',
          'Dedicated concierge & flexible itinerary',
        ],
      },
      {
        id: 'trv-luxury',
        name: 'Luxury',
        subtitle: 'Goa Coastal Retreat · 5 Days',
        price: 24000,
        unitLabel: 'per person',
        description: 'Five-star beachfront resort escape in Goa with private yacht sundowner and fine dining.',
        features: [
          '4 nights at 5-star beachfront resort in South Goa',
          'Private sunset yacht charter with curated menu',
          'Chauffeured airport pickup & luxury SUV transit',
          'Couple or group spa session & beach cabana',
          'VIP club & gourmet dining reservations',
        ],
      },
    ],
  },
  {
    id: 'concert',
    title: 'Music Concert',
    shortTitle: 'Music Concerts',
    category: 'Concerts',
    tagline: 'Arena-grade sound, lighting & live audience ticketing',
    description:
      'Turnkey concert production for organizers plus seamless reserved-seat ticketing for live music fans.',
    longDescription:
      'From college festivals to 15,000-seat stadium tours, MM EventNest engineers concert-grade line-array acoustics, kinetic stage lighting, artist hospitality, and real-time QR ticket management.',
    image: IMAGES.concert,
    iconName: 'Music',
    startingPrice: 25000,
    plans: [
      {
        id: 'con-basic',
        name: 'Basic',
        subtitle: 'Acoustic & Club Show',
        price: 25000,
        unitLabel: 'organizer plan',
        description: 'Crisp live sound and stage lighting tailored for intimate auditoriums and indie showcases.',
        features: [
          'Line-array PA system (up to 400 guests)',
          '12-channel digital mixer & stage monitors',
          'LED par lights & warm stage wash rig',
          'On-site audio & lighting technician',
          'Digital QR ticketing portal setup',
        ],
      },
      {
        id: 'con-premium',
        name: 'Premium',
        subtitle: 'Festival & College Arena',
        price: 75000,
        unitLabel: 'organizer plan',
        isPopular: true,
        description: 'Full truss stage, moving-head beam show, LED backdrop, and managed entry gates.',
        features: [
          'Concert truss stage with 24ft LED video wall',
          'Pro concert sound rig (up to 2,500 guests)',
          'Synchronized moving-head beam & haze FX',
          'Artist green room & backstage hospitality',
          '4 QR gate scanners & crowd marshal team',
        ],
      },
      {
        id: 'con-royal',
        name: 'Royal',
        subtitle: 'Stadium Mega Production',
        price: 200000,
        unitLabel: 'organizer plan',
        description: 'Broadcast-grade stadium concert engineering with pyrotechnics, VIP lounges, and full promotion.',
        features: [
          '60ft festival main stage with dual IMAG LED screens',
          'Arena-class acoustic array (10,000+ audience)',
          'Cold-spark pyrotechnics, CO2 jets & laser array',
          'VIP hospitality lounge & multi-gate QR entry',
          'End-to-end artist management & show direction',
        ],
      },
    ],
    audienceTiers: [
      {
        zone: 'vip',
        name: 'VIP Front Stage',
        price: 1500,
        perks: [
          'Front rows A–B directly facing main stage',
          'Express VIP red-carpet gate entry',
          'Complimentary lounge refreshment voucher',
        ],
      },
      {
        zone: 'gold',
        name: 'Gold Enclosure',
        price: 800,
        perks: [
          'Prime centered acoustics in rows C–E',
          'Dedicated Gold arena seating & sightlines',
          'Priority merchandise counter access',
        ],
      },
      {
        zone: 'regular',
        name: 'Regular Gallery',
        price: 499,
        perks: [
          'Reserved arena seating in rows F–H',
          'Full view of main stage & IMAG LED screens',
          'Instant digital QR pass delivery',
        ],
      },
    ],
  },
  {
    id: 'party',
    title: 'Birthday & Corporate Party Planning',
    shortTitle: 'Birthday & Corporate',
    category: 'Parties',
    tagline: 'Milestone soirées, executive galas & themed celebrations',
    description:
      'Polished milestone birthday parties, annual corporate awards nights, and product launch celebrations.',
    longDescription:
      'Whether hosting an intimate 50th milestone celebration or a 500-guest executive summit dinner, we orchestrate bespoke theming, live entertainment, gourmet catering coordination, and flawless run-of-show execution.',
    image: IMAGES.party,
    iconName: 'Sparkles',
    startingPrice: 15000,
    plans: [
      {
        id: 'pty-basic',
        name: 'Basic',
        subtitle: 'Private Celebration',
        price: 15000,
        unitLabel: 'per event',
        description: 'Chic themed decor, custom welcome signage, and curated music for intimate parties.',
        features: [
          'Custom balloon & floral arch backdrop',
          'Personalized acrylic welcome easel',
          'Ambient table centerpieces & cake table styling',
          'Curated playlist & Bluetooth PA speaker setup',
          'Event host coordination (4 hours)',
        ],
      },
      {
        id: 'pty-premium',
        name: 'Premium',
        subtitle: 'Signature Gala & DJ Night',
        price: 45000,
        unitLabel: 'per event',
        isPopular: true,
        description: 'Complete themed lounge styling, live DJ console, interactive photo booth, and emcee.',
        features: [
          'Designer themed stage, lounge & banquet decor',
          'Professional live DJ with intelligent dance lighting',
          '360° interactive glam photo booth',
          'Bilingual emcee & curated party games',
          'Dedicated hospitality & vendor manager',
        ],
      },
      {
        id: 'pty-royal',
        name: 'Royal',
        subtitle: 'Executive & Grand Milestone',
        price: 120000,
        unitLabel: 'per event',
        description: 'Five-star ballroom production with live band, LED stage branding, and full concierge hospitality.',
        features: [
          'Bespoke ballroom transformation & LED backdrop',
          'Live 5-piece jazz/fusion band + after-party DJ',
          'Red-carpet arrival, valet & VIP guest concierge',
          'Custom return gifts & gourmet bar styling',
          'Full show-calling production team',
        ],
      },
    ],
  },
  {
    id: 'photography',
    title: 'Photography & Videography',
    shortTitle: 'Photo & Cinema',
    category: 'Photography',
    tagline: 'Editorial candid stills, 4K films & aerial drone storytelling',
    description:
      'Documentary-grade wedding photography, cinematic highlight reels, and licensed 4K aerial drone coverage.',
    longDescription:
      'Our visual storytellers capture genuine emotion with cinema-grade optics and natural color grading. Receive fast-turnaround gallery previews alongside heirloom handcrafted albums and theatrical 4K films.',
    image: IMAGES.photography,
    iconName: 'Camera',
    startingPrice: 8000,
    plans: [
      {
        id: 'pho-only',
        name: 'Photo Only',
        subtitle: 'Candid & Editorial Stills',
        price: 8000,
        unitLabel: 'per session',
        description: 'Crisp candid and portrait photography ideal for birthdays, engagements, and corporate mixers.',
        features: [
          '1 senior candid photographer (up to 6 hours)',
          '250+ color-graded high-resolution digital photos',
          'Private cloud gallery delivered in 5 days',
          'Same-day 15-photo social highlight preview',
          'Full personal print & share rights',
        ],
      },
      {
        id: 'pho-video',
        name: 'Photo + Video',
        subtitle: 'Stills & 4K Highlight Film',
        price: 20000,
        unitLabel: 'per event',
        isPopular: true,
        description: 'Dual-crew candid photography paired with stabilized 4K cinematic highlight storytelling.',
        features: [
          '2-member crew: candid photographer + filmmaker',
          '500+ edited stills & handcrafted 30-page album',
          '4–6 min cinematic 4K highlight film with music',
          'Full-length documentary event edit',
          'Priority 7-day cloud & USB delivery',
        ],
      },
      {
        id: 'pho-drone',
        name: 'Drone + Cinematic',
        subtitle: 'Signature Cinema Production',
        price: 50000,
        unitLabel: 'full coverage',
        description: 'Multi-camera cinema production with licensed 4K aerial drone sweeps and same-day reel.',
        features: [
          '4-member cinema crew (2 photo, 2 cinema rigs)',
          'Licensed 4K aerial drone venue & baraat sweeps',
          'Same-day edited 60-second celebration teaser',
          'Theatrical 12-min wedding/event film + raw archive',
          '2 luxury Italian-bound heirloom photo albums',
        ],
      },
    ],
  },
];

export function generateConcertSeats(
  tierPrices: Record<SeatZone, number>,
  bookedIds: string[] = []
): Seat[] {
  const bookedSet = new Set(bookedIds);
  const rows: { row: string; zone: SeatZone }[] = [
    { row: 'A', zone: 'vip' },
    { row: 'B', zone: 'vip' },
    { row: 'C', zone: 'gold' },
    { row: 'D', zone: 'gold' },
    { row: 'E', zone: 'gold' },
    { row: 'F', zone: 'regular' },
    { row: 'G', zone: 'regular' },
    { row: 'H', zone: 'regular' },
  ];

  const seats: Seat[] = [];
  for (const { row, zone } of rows) {
    for (let num = 1; num <= 10; num++) {
      const id = `${row}${num}`;
      seats.push({
        id,
        row,
        number: num,
        zone,
        price: tierPrices[zone],
        status: bookedSet.has(id) ? 'booked' : 'available',
      });
    }
  }
  return seats;
}

export const GALLERY_ITEMS = [
  {
    id: 'g1',
    title: 'Royal Gala Courtyard',
    category: 'Weddings',
    location: 'Bespoke Decor',
    image: IMAGES.heroGala,
    span: 'md:col-span-2 md:row-span-2',
  },
  {
    id: 'g2',
    title: 'Floral Mandap Architecture',
    category: 'Wedding Decor',
    location: 'Ceremony Styling',
    image: IMAGES.wedding,
    span: '',
  },
  {
    id: 'g3',
    title: 'Arena Concert Production',
    category: 'Music Concerts',
    location: 'Live Stage & Lighting',
    image: IMAGES.concert,
    span: '',
  },
  {
    id: 'g4',
    title: 'Curated Hill & Coastal Retreats',
    category: 'Curated Travel',
    location: 'Group Packages',
    image: IMAGES.travel,
    span: '',
  },
  {
    id: 'g5',
    title: 'Executive Ballroom Styling',
    category: 'Corporate & Parties',
    location: 'Gala Production',
    image: IMAGES.party,
    span: '',
  },
  {
    id: 'g6',
    title: '4K Cinema Storytelling',
    category: 'Photography & Film',
    location: 'Photo & Drone',
    image: IMAGES.photography,
    span: 'md:col-span-2',
  },
];
