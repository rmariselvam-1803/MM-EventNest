import type { TravelDestination } from '../src/types.ts';

export const INITIAL_TRAVEL_DESTINATIONS: TravelDestination[] = [
  {
    id: 'dest-ooty',
    name: 'Ooty',
    duration: '3 Days / 2 Nights',
    region: 'Tamil Nadu',
    tagline: 'Queen of the Nilgiris, heritage toy train & emerald tea estates',
    description:
      'Unwind amidst cool Nilgiri eucalyptus slopes, heritage railway bridges, misty Doddabetta viewpoints, and tranquil botanical gardens.',
    image: '/src/assets/images/destinations/ooty.jpg',
    packages: [
      {
        id: 'ooty-economy',
        name: 'Economy',
        subtitle: 'Cozy Hill Stay · 3 Days / 2 Nights',
        price: 5500,
        duration: '3 Days / 2 Nights',
        description:
          'Comfortable hill-view cottage stay near Ooty Lake with daily breakfast and guided Nilgiri sightseeing.',
        features: [
          '2 nights in curated Ooty budget resort',
          'Daily South Indian & continental breakfast',
          'Shared AC coach sightseeing (Ooty Lake, Botanical Garden)',
          'Rose Garden & Tea Factory visit passes',
          'Dedicated trip coordinator support',
        ],
      },
      {
        id: 'ooty-standard',
        name: 'Standard',
        subtitle: 'Tea Hills & Toy Train · 3 Days / 2 Nights',
        price: 10500,
        duration: '3 Days / 2 Nights',
        isPopular: true,
        description:
          '3-star hillside tea-estate resort with private AC sedan, Nilgiri Mountain Railway ride, and evening bonfire.',
        features: [
          '2 nights at 3-star estate resort with valley balcony',
          'Daily breakfast & bonfire buffet dinner',
          'Private AC sedan transfers & local chauffeur',
          'Nilgiri Toy Train experience & Doddabetta Peak tour',
          'Pykara Lake & waterfalls excursion',
        ],
      },
      {
        id: 'ooty-luxury',
        name: 'Luxury',
        subtitle: 'Heritage Manor Retreat · 3 Days / 2 Nights',
        price: 19500,
        duration: '3 Days / 2 Nights',
        description:
          'Five-star colonial heritage manor stay with chauffeured luxury SUV, private tea-tasting, and curated gourmet dining.',
        features: [
          '2 nights in 5-star heritage suite / luxury tea bungalow',
          'All-inclusive breakfast, high tea & chef-curated dinners',
          'Chauffeured luxury SUV throughout the itinerary',
          'Private Nilgiri tea-estate tasting & Coonoor heritage tour',
          'Private boat ride & couple/family spa session',
        ],
      },
    ],
  },
  {
    id: 'dest-kodaikanal',
    name: 'Kodaikanal',
    duration: '3 Days / 2 Nights',
    region: 'Tamil Nadu',
    tagline: 'Misty pine forests, star-shaped lake & dramatic valley cliffs',
    description:
      'Escape to serene Kodaikanal Lake, fragrant pine woods, Coaker’s Walk cloud views, and tranquil hillside resorts.',
    image: '/src/assets/images/destinations/kodaikanal.jpg',
    packages: [
      {
        id: 'kodaikanal-economy',
        name: 'Economy',
        subtitle: 'Pine Valley Stay · 3 Days / 2 Nights',
        price: 5200,
        duration: '3 Days / 2 Nights',
        description:
          'Clean valley-facing hotel near Kodai Lake with daily breakfast and scenic lakefront sightseeing.',
        features: [
          '2 nights in comfortable Kodai valley hotel',
          'Daily breakfast & evening tea',
          'Shared AC sightseeing (Coaker’s Walk, Bryant Park)',
          'Kodaikanal Lake rowboat pass',
          '24/7 trip assistance',
        ],
      },
      {
        id: 'kodaikanal-standard',
        name: 'Standard',
        subtitle: 'Misty Lake Escape · 3 Days / 2 Nights',
        price: 9800,
        duration: '3 Days / 2 Nights',
        isPopular: true,
        description:
          'Boutique pine-forest resort with private AC cab, Pillar Rocks excursion, and cozy campfire dinners.',
        features: [
          '2 nights in boutique hillside resort',
          'Daily breakfast & campfire dinner',
          'Private AC sedan transfers & local sightseeing',
          'Pillar Rocks, Pine Forest & Guna Caves circuit',
          'Silver Cascade Falls & cycling by the lake',
        ],
      },
      {
        id: 'kodaikanal-luxury',
        name: 'Luxury',
        subtitle: 'Cliffside Luxury Villa · 3 Days / 2 Nights',
        price: 18500,
        duration: '3 Days / 2 Nights',
        description:
          'Luxury cliffside cottage suite overlooking the Palani hills with gourmet dining, SUV transfers, and wellness spa.',
        features: [
          '2 nights in 5-star cliffside luxury villa',
          'All meals with private terrace candlelit dinner',
          'Chauffeured luxury SUV & express check-in',
          'Private guided valley trek & Berijam forest permit tour',
          'Rejuvenating mountain spa & bonfire lounge',
        ],
      },
    ],
  },
  {
    id: 'dest-munnar',
    name: 'Munnar',
    duration: '4 Days / 3 Nights',
    region: 'Kerala',
    tagline: 'Rolling emerald tea carpets, misty peaks & spice valleys',
    description:
      'Spend four refreshing days amid velvety Munnar tea plantations, cascading waterfalls, and cloud-kissed mountain passes.',
    image: '/src/assets/images/destinations/munnar.jpg',
    packages: [
      {
        id: 'munnar-economy',
        name: 'Economy',
        subtitle: 'Tea Garden Budget · 4 Days / 3 Nights',
        price: 7500,
        duration: '4 Days / 3 Nights',
        description:
          'Scenic hill homestay and budget resort stay with breakfast and key Munnar tea-country highlights.',
        features: [
          '3 nights in curated Munnar hill resort',
          'Daily breakfast',
          'Shared coach sightseeing (Tea Museum, Mattupetty Dam)',
          'Echo Point & Blossom Park entry passes',
          'Trip captain coordination',
        ],
      },
      {
        id: 'munnar-standard',
        name: 'Standard',
        subtitle: 'Emerald Estates Retreat · 4 Days / 3 Nights',
        price: 14200,
        duration: '4 Days / 3 Nights',
        isPopular: true,
        description:
          '4-star tea-valley resort with private AC cab, spice garden tour, Eravikulam National Park, and daily dinner.',
        features: [
          '3 nights at 4-star plantation-view resort',
          'Daily breakfast & Kerala-style dinner',
          'Private AC sedan with chauffeur from Kochi/Coimbatore',
          'Eravikulam National Park, Kundala Lake & Top Station',
          'Guided spice plantation & waterfall walk',
        ],
      },
      {
        id: 'munnar-luxury',
        name: 'Luxury',
        subtitle: 'Mist Canopy Luxury · 4 Days / 3 Nights',
        price: 26000,
        duration: '4 Days / 3 Nights',
        description:
          'Five-star mountain sanctuary with infinity valley views, Kolukkumalai sunrise jeep safari, and Ayurvedic spa.',
        features: [
          '3 nights in 5-star luxury tea-estate pool villa',
          'All meals including private estate candlelit dinner',
          'Chauffeured luxury SUV transfers',
          'Kolukkumalai world’s highest tea-estate sunrise 4x4 safari',
          'Traditional Ayurvedic spa therapy & private tea sommelier',
        ],
      },
    ],
  },
  {
    id: 'dest-alleppey',
    name: 'Alleppey',
    duration: '3 Days / 2 Nights',
    region: 'Kerala',
    tagline: 'Iconic Kettuvallam houseboats & palm-fringed backwaters',
    description:
      'Glide across tranquil Vembanad lagoons aboard handcrafted wooden houseboats paired with authentic Kerala hospitality.',
    image: '/src/assets/images/destinations/alleppey.jpg',
    packages: [
      {
        id: 'alleppey-economy',
        name: 'Economy',
        subtitle: 'Backwater Classic · 3 Days / 2 Nights',
        price: 6500,
        duration: '3 Days / 2 Nights',
        description:
          'Canal-side boutique stay paired with a scenic daytime shikara cruise through narrow Alleppey backwaters.',
        features: [
          '2 nights in Alleppey canal-side resort',
          'Daily traditional Kerala breakfast',
          '3-hour guided daytime shikara backwater cruise',
          'Alleppey Beach sunset & lighthouse visit',
          'Local coordinator support',
        ],
      },
      {
        id: 'alleppey-standard',
        name: 'Standard',
        subtitle: 'Private Houseboat Cruise · 3 Days / 2 Nights',
        price: 13500,
        duration: '3 Days / 2 Nights',
        isPopular: true,
        description:
          'One night aboard a private AC Kettuvallam houseboat plus one night at a serene backwater resort.',
        features: [
          '1 night private AC Deluxe Houseboat + 1 night lagoon resort',
          'All meals on houseboat including authentic Kerala Sadhya',
          'Private AC sedan pickup & drop transfers',
          'Evening sunset tea & village canal walk',
          'Coir village & Kuttanad paddy-field tour',
        ],
      },
      {
        id: 'alleppey-luxury',
        name: 'Luxury',
        subtitle: 'Royal Lake Houseboat · 3 Days / 2 Nights',
        price: 24500,
        duration: '3 Days / 2 Nights',
        description:
          'Ultra-luxury upper-deck suite houseboat and 5-star Vembanad lakefront resort with onboard private chef.',
        features: [
          '1 night Premium Glass-Front Suite Houseboat + 1 night 5-star lake resort',
          'Private onboard chef with coastal seafood & gourmet menu',
          'Chauffeured luxury SUV transfers from Kochi airport',
          'Private sunrise kayaking & cultural Kathakali evening',
          'Couple/guest Ayurvedic massage at lakefront spa',
        ],
      },
    ],
  },
  {
    id: 'dest-goa',
    name: 'Goa',
    duration: '5 Days / 4 Nights',
    region: 'Goa',
    tagline: 'Golden sunset beaches, Portuguese heritage & coastal luxury',
    description:
      'Five sun-soaked days balancing vibrant North Goa beaches, historic Old Goa churches, Mandovi cruises, and serene South Goa resorts.',
    image: '/src/assets/images/destinations/goa.jpg',
    packages: [
      {
        id: 'goa-economy',
        name: 'Economy',
        subtitle: 'Coastal Essential · 5 Days / 4 Nights',
        price: 9500,
        duration: '5 Days / 4 Nights',
        description:
          'Welcoming beach-lane hotel near Calangute/Baga with daily breakfast and North & South Goa sightseeing.',
        features: [
          '4 nights in clean beach-access hotel',
          'Daily breakfast',
          'AC coach North Goa & South Goa full-day tours',
          'Fort Aguada, Baga, Calangute & Basilica of Bom Jesus',
          'Airport/station group transfer',
        ],
      },
      {
        id: 'goa-standard',
        name: 'Standard',
        subtitle: 'Sun & Shore Boutique · 5 Days / 4 Nights',
        price: 18000,
        duration: '5 Days / 4 Nights',
        isPopular: true,
        description:
          '4-star boutique beach resort with private AC cab transfers, Mandovi sunset river cruise, and Fontainhas walk.',
        features: [
          '4 nights in 4-star boutique beach resort with pool',
          'Daily breakfast & dinner',
          'Private AC sedan airport transfers & sightseeing',
          'Mandovi River sunset cruise & Old Goa heritage trail',
          'Dudhsagar spice plantation excursion option',
        ],
      },
      {
        id: 'goa-luxury',
        name: 'Luxury',
        subtitle: 'South Goa 5-Star Villa · 5 Days / 4 Nights',
        price: 34000,
        duration: '5 Days / 4 Nights',
        description:
          'Five-star beachfront resort in South Goa featuring a private sunset yacht charter, luxury SUV, and beach cabana dining.',
        features: [
          '4 nights at 5-star beachfront resort in South Goa',
          'All-inclusive gourmet breakfast, dining & sunset cocktails',
          'Chauffeured luxury SUV airport & private sightseeing transit',
          'Private 2-hour sunset yacht charter with curated menu',
          'Luxury spa session & reserved beachfront cabana',
        ],
      },
    ],
  },
  {
    id: 'dest-coorg',
    name: 'Coorg',
    duration: '3 Days / 2 Nights',
    region: 'Karnataka',
    tagline: 'Misty coffee plantations, Abbey Falls & Kodava hospitality',
    description:
      'Breathe in aromatic arabica coffee estates, roaring rainforest waterfalls, and golden viewpoints across Karnataka’s Scotland.',
    image: '/src/assets/images/destinations/coorg.jpg',
    packages: [
      {
        id: 'coorg-economy',
        name: 'Economy',
        subtitle: 'Coffee Trail Stay · 3 Days / 2 Nights',
        price: 5800,
        duration: '3 Days / 2 Nights',
        description:
          'Authentic Coorg coffee-estate homestay in Madikeri with home-style Kodava breakfast and local sightseeing.',
        features: [
          '2 nights in scenic Madikeri estate stay',
          'Daily home-cooked Kodava breakfast',
          'Shared sightseeing (Raja’s Seat, Abbey Falls, Madikeri Fort)',
          'Omkareshwara Temple & local spice market visit',
          'Trip coordinator assistance',
        ],
      },
      {
        id: 'coorg-standard',
        name: 'Standard',
        subtitle: 'Plantation Mist Resort · 3 Days / 2 Nights',
        price: 11200,
        duration: '3 Days / 2 Nights',
        isPopular: true,
        description:
          'Boutique coffee-plantation resort with private AC cab, Dubare Elephant Camp, Talacauvery, and bonfire evenings.',
        features: [
          '2 nights in boutique plantation resort',
          'Daily breakfast & Kodava bonfire dinner',
          'Private AC sedan transfers & chauffeur',
          'Dubare Elephant Camp, Namdroling Monastery & Abbey Falls',
          'Guided coffee-estate & pepper-vine walk',
        ],
      },
      {
        id: 'coorg-luxury',
        name: 'Luxury',
        subtitle: 'Kodagu Luxury Pool Villa · 3 Days / 2 Nights',
        price: 21500,
        duration: '3 Days / 2 Nights',
        description:
          'Five-star rainforest & coffee estate pool villa with private Mandalpatti 4x4 jeep expedition and wellness spa.',
        features: [
          '2 nights in 5-star coffee-estate private pool villa',
          'All-inclusive gourmet Kodava & continental dining',
          'Chauffeured luxury SUV transit',
          'Mandalpatti ridge 4x4 sunrise expedition & private plantation tour',
          'Signature wellness spa therapy & riverside picnic',
        ],
      },
    ],
  },
  {
    id: 'dest-wayanad',
    name: 'Wayanad',
    duration: '3 Days / 2 Nights',
    region: 'Kerala',
    tagline: 'Emerald rainforest peaks, ancient caves & mist-filled valleys',
    description:
      'Discover Chembra’s misty heights, prehistoric Edakkal Caves, Soochipara waterfalls, and serene forest hideaways.',
    image: '/src/assets/images/destinations/wayanad.jpg',
    packages: [
      {
        id: 'wayanad-economy',
        name: 'Economy',
        subtitle: 'Forest Foothills Stay · 3 Days / 2 Nights',
        price: 5600,
        duration: '3 Days / 2 Nights',
        description:
          'Cozy green eco-lodge near Kalpetta with daily breakfast and Wayanad’s signature lakes and viewpoints.',
        features: [
          '2 nights in curated Wayanad eco-lodge',
          'Daily Kerala breakfast',
          'Shared sightseeing (Pookode Lake, Banasura Sagar Dam)',
          'Lakkidi Viewpoint sunset stop',
          'Dedicated trip support',
        ],
      },
      {
        id: 'wayanad-standard',
        name: 'Standard',
        subtitle: 'Chembra Valley Resort · 3 Days / 2 Nights',
        price: 10800,
        duration: '3 Days / 2 Nights',
        isPopular: true,
        description:
          'Boutique valley-view resort with private AC cab, Edakkal Caves heritage trek, Soochipara Falls, and dinner.',
        features: [
          '2 nights in boutique mountain-view resort',
          'Daily breakfast & regional dinner',
          'Private AC sedan transfers & local sightseeing',
          'Edakkal Caves, Soochipara Waterfalls & Banasura boating',
          'Tea & spice garden guided visit',
        ],
      },
      {
        id: 'wayanad-luxury',
        name: 'Luxury',
        subtitle: 'Rainforest Treehouse Villa · 3 Days / 2 Nights',
        price: 20500,
        duration: '3 Days / 2 Nights',
        description:
          'Five-star forest treehouse / infinity valley resort with wildlife safari, guided peak trek, and Ayurvedic spa.',
        features: [
          '2 nights in 5-star luxury rainforest treehouse or pool villa',
          'All meals with private lantern forest dining',
          'Chauffeured luxury SUV transfers',
          'Muthanga Wildlife Sanctuary safari & guided nature trail',
          'Private Ayurvedic spa & mist-deck yoga session',
        ],
      },
    ],
  },
  {
    id: 'dest-mysore',
    name: 'Mysore',
    duration: '2 Days / 1 Night',
    region: 'Karnataka',
    tagline: 'Illuminated royal palaces, silk heritage & musical fountains',
    description:
      'Step into royal Wodeyar grandeur with the illuminated Mysore Palace, Chamundi Hills panorama, and Brindavan Gardens.',
    image: '/src/assets/images/destinations/mysore.jpg',
    packages: [
      {
        id: 'mysore-economy',
        name: 'Economy',
        subtitle: 'Heritage City Essential · 2 Days / 1 Night',
        price: 3800,
        duration: '2 Days / 1 Night',
        description:
          'Clean central hotel stay near Mysore Palace with breakfast and essential royal heritage sightseeing.',
        features: [
          '1 night in central Mysore heritage-zone hotel',
          'Daily South Indian breakfast',
          'Mysore Palace & Chamundi Hill Temple tour',
          'St. Philomena’s Cathedral & Devaraja Market walk',
          'Local coordinator support',
        ],
      },
      {
        id: 'mysore-standard',
        name: 'Standard',
        subtitle: 'Royal Palace & Brindavan · 2 Days / 1 Night',
        price: 7200,
        duration: '2 Days / 1 Night',
        isPopular: true,
        description:
          '4-star boutique stay with private AC cab, illuminated Palace evening tour, Mysore Zoo, and Brindavan Gardens.',
        features: [
          '1 night in 4-star boutique hotel',
          'Breakfast & royal Mysore thali dinner',
          'Private AC sedan for full 2-day heritage circuit',
          'Mysore Palace, Brindavan Musical Fountains & Mysore Zoo',
          'Mysore silk & sandalwood craft showroom visit',
        ],
      },
      {
        id: 'mysore-luxury',
        name: 'Luxury',
        subtitle: 'Maharaja Pavilion Stay · 2 Days / 1 Night',
        price: 14500,
        duration: '2 Days / 1 Night',
        description:
          'Heritage luxury palace-hotel suite with private historian guide, chauffeured SUV, and Srirangapatna royal excursion.',
        features: [
          '1 night in 5-star heritage palace hotel',
          'Royal gourmet dining & high tea overlooking palace lawns',
          'Chauffeured luxury SUV throughout stay',
          'Private licensed heritage curator at Mysore Palace & Srirangapatna',
          'VIP seating at Brindavan evening fountain show',
        ],
      },
    ],
  },
  {
    id: 'dest-rameswaram',
    name: 'Rameswaram',
    duration: '2 Days / 1 Night',
    region: 'Tamil Nadu',
    tagline: 'Sacred temple corridors, Pamban sea bridge & Dhanushkodi sands',
    description:
      'Journey across the iconic Pamban sea bridge to sacred Ramanathaswamy corridors, tranquil lagoons, and Land’s End at Dhanushkodi.',
    image: '/src/assets/images/destinations/rameswaram.jpg',
    packages: [
      {
        id: 'rameswaram-economy',
        name: 'Economy',
        subtitle: 'Pilgrim Comfort Stay · 2 Days / 1 Night',
        price: 3900,
        duration: '2 Days / 1 Night',
        description:
          'Clean pilgrim-friendly hotel near the temple with morning breakfast and guided temple & Pamban visit.',
        features: [
          '1 night near Ramanathaswamy Temple',
          'Daily pure vegetarian breakfast',
          'Agni Theertham & 22-well temple visit assistance',
          'Pamban Bridge photo-point & Dr. Kalam Memorial transfer',
          'Local trip captain support',
        ],
      },
      {
        id: 'rameswaram-standard',
        name: 'Standard',
        subtitle: 'Pamban & Dhanushkodi · 2 Days / 1 Night',
        price: 7500,
        duration: '2 Days / 1 Night',
        isPopular: true,
        description:
          '3-star sea-view hotel with private AC cab, Dhanushkodi Ram Setu sunset excursion, and comfortable temple darshan.',
        features: [
          '1 night in 3-star sea-breeze hotel',
          'Daily breakfast & regional dinner',
          'Private AC sedan transfers & local sightseeing',
          'Dhanushkodi Arichal Munai excursion & Pamban Bridge tour',
          'Ramanathaswamy Temple, Gandhamadhana Parvatham & Kalam Memorial',
        ],
      },
      {
        id: 'rameswaram-luxury',
        name: 'Luxury',
        subtitle: 'Coastal Sanctuary Retreat · 2 Days / 1 Night',
        price: 14800,
        duration: '2 Days / 1 Night',
        description:
          'Luxury oceanfront island resort with VIP temple escort, private luxury SUV, and serene Gulf of Mannar sunset dining.',
        features: [
          '1 night in luxury beachfront island resort',
          'All meals with bespoke coastal & satvik dining options',
          'Chauffeured luxury SUV transfers',
          'Dedicated priority darshan coordinator & temple historian',
          'Private sunrise/sunset Dhanushkodi & coral-coast tour',
        ],
      },
    ],
  },
  {
    id: 'dest-kanyakumari',
    name: 'Kanyakumari',
    duration: '2 Days / 1 Night',
    region: 'Tamil Nadu',
    tagline: 'Tri-ocean sunrise confluence, Vivekananda Rock & coastal forts',
    description:
      'Witness sunrise and sunset over the confluence of three seas, ferry to Vivekananda Rock Memorial, and explore coastal heritage.',
    image: '/src/assets/images/destinations/kanyakumari.jpg',
    packages: [
      {
        id: 'kanyakumari-economy',
        name: 'Economy',
        subtitle: 'Sunrise Shore Stay · 2 Days / 1 Night',
        price: 3900,
        duration: '2 Days / 1 Night',
        description:
          'Coastal hotel within walking distance of Triveni Sangam sunrise point with breakfast and ferry assistance.',
        features: [
          '1 night in clean coastal hotel near Sunrise Point',
          'Daily South Indian breakfast',
          'Vivekananda Rock Memorial & Thiruvalluvar Statue ferry guidance',
          'Triveni Sangam, Gandhi Mandapam & Sunset Point visit',
          'Trip support desk',
        ],
      },
      {
        id: 'kanyakumari-standard',
        name: 'Standard',
        subtitle: 'Oceanfront Confluence · 2 Days / 1 Night',
        price: 7600,
        duration: '2 Days / 1 Night',
        isPopular: true,
        description:
          'Sea-facing boutique hotel with private AC cab, Padmanabhapuram wooden palace tour, and sunrise sea-deck breakfast.',
        features: [
          '1 night in sea-facing boutique hotel',
          'Daily breakfast & coastal dinner',
          'Private AC sedan transfers & sightseeing',
          'Vivekananda Rock ferry + Padmanabhapuram Palace & Vattakottai Fort',
          'Sunset Viewpoint & Suchindram Temple excursion',
        ],
      },
      {
        id: 'kanyakumari-luxury',
        name: 'Luxury',
        subtitle: 'Cape Comorin Luxury Suite · 2 Days / 1 Night',
        price: 15200,
        duration: '2 Days / 1 Night',
        description:
          'Oceanfront luxury suite overlooking the Indian Ocean with chauffeured SUV, priority ferry, and private sunrise dining.',
        features: [
          '1 night in luxury oceanfront suite',
          'All meals with private sunrise sea-terrace breakfast',
          'Chauffeured luxury SUV transfers',
          'Priority Vivekananda Rock boat tickets & private heritage guide',
          'Vattakottai coastal fort & Muttom beach sunset experience',
        ],
      },
    ],
  },
];
