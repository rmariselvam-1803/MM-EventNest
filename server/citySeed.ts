import type { CityRecord } from '../src/types.ts';

export const INITIAL_CITIES: CityRecord[] = [
  {
    id: 'city-chennai',
    name: 'Chennai',
    state: 'Tamil Nadu',
    venues: [
      { id: 'ven-ch-1', name: 'ITC Grand Chola', type: 'Luxury Hotel & Ballroom', address: 'Guindy, Chennai' },
      { id: 'ven-ch-2', name: 'Taj Coromandel', type: 'Five-Star Heritage Hotel', address: 'Nungambakkam, Chennai' },
      { id: 'ven-ch-3', name: 'The Leela Palace Chennai', type: 'Seafront Luxury Palace', address: 'Adyar Seaface, Chennai' },
      { id: 'ven-ch-4', name: 'Chennai Trade Centre', type: 'Grand Convention Centre', address: 'Nandambakkam, Chennai' },
      { id: 'ven-ch-5', name: 'Nehru Indoor Stadium', type: 'Concert & Arena Venue', address: 'Periyamet, Chennai' },
      { id: 'ven-ch-6', name: 'Confluence Banquets & Resort', type: 'Wedding & Resort Lawn', address: 'ECR, Chennai' },
    ],
  },
  {
    id: 'city-coimbatore',
    name: 'Coimbatore',
    state: 'Tamil Nadu',
    venues: [
      { id: 'ven-cb-1', name: 'Le Meridien Coimbatore', type: 'Luxury Hotel & Convention', address: 'Neelambur, Coimbatore' },
      { id: 'ven-cb-2', name: 'Vivanta Coimbatore', type: 'Upscale Hotel & Banquet', address: 'Race Course Road, Coimbatore' },
      { id: 'ven-cb-3', name: 'CODISSIA Trade Fair Complex', type: 'Mega Exhibition & Concert Hall', address: 'Avinashi Road, Coimbatore' },
      { id: 'ven-cb-4', name: 'The Residency Towers', type: 'Ballroom & Corporate Gala', address: 'Avinashi Road, Coimbatore' },
      { id: 'ven-cb-5', name: 'Jenneys Residency', type: 'Wedding & Reception Hall', address: 'Peelamedu, Coimbatore' },
    ],
  },
  {
    id: 'city-bangalore',
    name: 'Bangalore',
    state: 'Karnataka',
    venues: [
      { id: 'ven-bl-1', name: 'Taj West End', type: 'Heritage Garden Luxury', address: 'Race Course Road, Bengaluru' },
      { id: 'ven-bl-2', name: 'The Leela Palace Bengaluru', type: 'Royal Ballroom', address: 'HAL Old Airport Road, Bengaluru' },
      { id: 'ven-bl-3', name: 'Palace Grounds Royal Pavilions', type: 'Grand Wedding & Music Grounds', address: 'Sadashivanagar, Bengaluru' },
      { id: 'ven-bl-4', name: 'Sheraton Grand Whitefield', type: 'Convention & Gala Centre', address: 'Whitefield, Bengaluru' },
      { id: 'ven-bl-5', name: 'Jayamahal Palace Hotel', type: 'Heritage Lawn & Celebrations', address: 'Jayamahal Road, Bengaluru' },
    ],
  },
  {
    id: 'city-hyderabad',
    name: 'Hyderabad',
    state: 'Telangana',
    venues: [
      { id: 'ven-hy-1', name: 'Taj Falaknuma Palace', type: 'Royal Heritage Palace', address: 'Falaknuma, Hyderabad' },
      { id: 'ven-hy-2', name: 'HICC Novotel Convention Centre', type: 'International Arena & Gala', address: 'Madhapur, Hyderabad' },
      { id: 'ven-hy-3', name: 'Park Hyatt Hyderabad', type: 'Luxury Ballroom', address: 'Banjara Hills, Hyderabad' },
      { id: 'ven-hy-4', name: 'The Golkonda Resorts & Spa', type: 'Outdoor Garden Resort', address: 'Gandipet, Hyderabad' },
      { id: 'ven-hy-5', name: 'Hitex Exhibition Centre', type: 'Large Concert & Trade Venue', address: 'Izzat Nagar, Hyderabad' },
    ],
  },
  {
    id: 'city-mumbai',
    name: 'Mumbai',
    state: 'Maharashtra',
    venues: [
      { id: 'ven-mu-1', name: 'Taj Lands End', type: 'Seafront Luxury Ballroom', address: 'Bandra West, Mumbai' },
      { id: 'ven-mu-2', name: 'Jio World Convention Centre', type: 'Mega Convention & Concert Hall', address: 'BKC, Mumbai' },
      { id: 'ven-mu-3', name: 'The Taj Mahal Palace', type: 'Heritage Luxury Icon', address: 'Colaba, Mumbai' },
      { id: 'ven-mu-4', name: 'Royal Western India Turf Club', type: 'Open-Air Gala Lawns', address: 'Mahalaxmi, Mumbai' },
      { id: 'ven-mu-5', name: 'Four Seasons Hotel Worli', type: 'Intimate Luxury Celebration', address: 'Worli, Mumbai' },
    ],
  },
  {
    id: 'city-delhi',
    name: 'Delhi',
    state: 'Delhi NCR',
    venues: [
      { id: 'ven-dl-1', name: 'Taj Palace New Delhi', type: 'Diplomatic Luxury Ballroom', address: 'Chanakyapuri, New Delhi' },
      { id: 'ven-dl-2', name: 'The Leela Ambience Convention Hotel', type: 'Grand Wedding & Expo Hall', address: 'CBD Shahdara, Delhi' },
      { id: 'ven-dl-3', name: 'Chhatarpur Heritage Farmhouses', type: 'Designer Outdoor Wedding Lawns', address: 'Chhatarpur, New Delhi' },
      { id: 'ven-dl-4', name: 'Indira Gandhi Arena', type: 'Large-Scale Music Concert Arena', address: 'ITO, New Delhi' },
      { id: 'ven-dl-5', name: 'Roseate House Aerocity', type: 'Boutique Ballroom & Rooftop', address: 'Aerocity, New Delhi' },
    ],
  },
  {
    id: 'city-madurai',
    name: 'Madurai',
    state: 'Tamil Nadu',
    venues: [
      { id: 'ven-md-1', name: 'Heritage Madurai', type: 'Luxury Courtyard Resort', address: 'Melakkal Main Road, Madurai' },
      { id: 'ven-md-2', name: 'Courtyard by Marriott Madurai', type: 'Upscale Banquet & Gala', address: 'Alagar Kovil Main Road, Madurai' },
      { id: 'ven-md-3', name: 'Tamukkam Convention Grounds', type: 'Concert & Cultural Grounds', address: 'Tallakulam, Madurai' },
      { id: 'ven-md-4', name: 'Velammal Convention Centre', type: 'Grand Wedding Hall', address: 'Ring Road, Madurai' },
      { id: 'ven-md-5', name: 'Poppys Hotel Convention Hall', type: 'Executive Banquet Hall', address: 'Mattuthavani, Madurai' },
    ],
  },
  {
    id: 'city-trichy',
    name: 'Trichy',
    state: 'Tamil Nadu',
    venues: [
      { id: 'ven-tr-1', name: 'Courtyard by Marriott Tiruchirappalli', type: 'Luxury Hotel & Ballroom', address: 'Collector Office Road, Trichy' },
      { id: 'ven-tr-2', name: 'Sangam Hotel Lawn & Hall', type: 'Classic Heritage Garden Venue', address: 'Cantonment, Trichy' },
      { id: 'ven-tr-3', name: 'SRM Hotel Convention Centre', type: 'Grand Event & Banquet Hall', address: 'Khajamalai, Trichy' },
      { id: 'ven-tr-4', name: 'Kalaiarangam Auditorium', type: 'Concert & Stage Auditorium', address: 'Cantonment, Trichy' },
      { id: 'ven-tr-5', name: 'Grand Gardenia Banquet', type: 'Wedding & Party Hall', address: 'Mannarpuram, Trichy' },
    ],
  },
  {
    id: 'city-kochi',
    name: 'Kochi',
    state: 'Kerala',
    venues: [
      { id: 'ven-ko-1', name: 'Grand Hyatt Kochi Bolgatty', type: 'Backwater Luxury Convention', address: 'Bolgatty Island, Kochi' },
      { id: 'ven-ko-2', name: 'Le Meridien Kochi', type: 'Waterfront Ballroom & Grounds', address: 'Maradu, Kochi' },
      { id: 'ven-ko-3', name: 'Taj Malabar Resort & Spa', type: 'Heritage Harbour Venue', address: 'Willingdon Island, Kochi' },
    ],
  },
  {
    id: 'city-goa',
    name: 'Goa',
    state: 'Goa',
    venues: [
      { id: 'ven-ga-1', name: 'Taj Exotica Resort & Spa', type: 'Beachfront Wedding Resort', address: 'Benaulim, South Goa' },
      { id: 'ven-ga-2', name: 'W Goa Vagator Cliffs', type: 'Sunset Party & Concert Deck', address: 'Vagator, North Goa' },
      { id: 'ven-ga-3', name: 'ITC Grand Goa Resort & Spa', type: 'Coastal Village Luxury Lawns', address: 'Arossim Beach, Goa' },
    ],
  },
];
