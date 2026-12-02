/* MinDaan: weather-guided travel map for Mindanao
   Event-driven design: every step is an event with a handler.

   pageload            -> map starts, user location found
   weather:update      -> weather loaded or refreshed for every destination
   weather:change      -> a destination's weather condition changed
   recommendation:ready-> destinations rated, map and list redraw
   destination:select  -> user picks a destination
   route:calculated    -> route drawn, minutes to arrive known
   nearby:found        -> closest attractions to the destination listed
   mapstyle:change     -> user switches the map style (saved for next visit)
*/

// ---------- Configuration ----------
const DEFAULT_START = {
  lat: 8.3694,
  lng: 124.865,
  name: "Manolo Fortich (default start)",
};
const REFRESH_MINUTES = 10;
const FALLBACK_SPEED_KMH = 40; // used only if the routing service is unreachable
const NEARBY_DESTINATION_RADIUS_KM = 25;
const ALL_DESTINATIONS_ZOOM = 9;

// Places close together share one weather request (one per ~28 km grid cell).
// With 100+ places this keeps us under OpenWeather's free limit of 60 calls/minute.
const WEATHER_CELL_DEG = 0.25;
const WEATHER_CACHE_KEY = "mindaan-weather-cache";

// "Recommended" shows only a few famous places that suit today's weather.
// Other places are available on the map when zoomed in, or through search and All.
// Most famous first: the list shows the first MAX_RECOMMENDED that are not "avoid".
const MAX_RECOMMENDED = 8;
const RECOMMENDED_IDS = [
  "apo",
  "cloud9",
  "enchanted",
  "mariacristina",
  "dahilayan",
  "lakesebu",
  "dahican",
  "tinuyan",
  "eagle",
  "hibokhibok",
  "kitanglad",
  "holon",
  "dakak",
  "paradiseisland",
  "mangima",
  "eden",
  "tinago",
  "malasag",
  "fortpilar",
  "peoples",
];

// Coordinates are approximate. Verify them before final submission.
// type: beach | waterfall | nature | adventure | culture | mountain | camping | resort
// tag (optional): small badge on the card, e.g. "Hidden gem"
const DESTINATIONS = [
  {
    id: "dahilayan",
    name: "Dahilayan Adventure Park",
    place: "Manolo Fortich, Bukidnon",
    type: "adventure",
    lat: 8.2208,
    lng: 124.8636,
  },
  {
    id: "malasag",
    name: "Gardens of Malasag",
    place: "Cagayan de Oro",
    type: "nature",
    lat: 8.5015,
    lng: 124.6785,
  },
  {
    id: "macahambus",
    name: "Macahambus Adventure Park",
    place: "Cagayan de Oro",
    type: "adventure",
    lat: 8.4155,
    lng: 124.629,
  },
  {
    id: "monastery",
    name: "Monastery of the Transfiguration",
    place: "Malaybalay, Bukidnon",
    type: "culture",
    lat: 8.1245,
    lng: 125.1268,
  },
  {
    id: "mariacristina",
    name: "Maria Cristina Falls",
    place: "Iligan City",
    type: "waterfall",
    lat: 8.1856,
    lng: 124.1859,
  },
  {
    id: "tinago",
    name: "Tinago Falls",
    place: "Iligan City",
    type: "waterfall",
    lat: 8.1757,
    lng: 124.212,
  },
  {
    id: "fortpilar",
    name: "Fort Pilar Shrine",
    place: "Zamboanga City",
    type: "culture",
    lat: 6.9042,
    lng: 122.0606,
  },
  {
    id: "lakesebu",
    name: "Lake Sebu",
    place: "South Cotabato",
    type: "nature",
    lat: 6.215,
    lng: 124.7,
  },
  {
    id: "eagle",
    name: "Philippine Eagle Center",
    place: "Davao City",
    type: "nature",
    lat: 7.193,
    lng: 125.417,
  },
  {
    id: "peoples",
    name: "People's Park",
    place: "Davao City",
    type: "culture",
    lat: 7.0711,
    lng: 125.6121,
  },
  {
    id: "dahican",
    name: "Dahican Beach",
    place: "Mati, Davao Oriental",
    type: "beach",
    lat: 6.88,
    lng: 126.31,
  },
  {
    id: "tinuyan",
    name: "Tinuy-an Falls",
    place: "Bislig, Surigao del Sur",
    type: "waterfall",
    lat: 8.162,
    lng: 126.199,
  },
  {
    id: "enchanted",
    name: "Enchanted River",
    place: "Hinatuan, Surigao del Sur",
    type: "nature",
    lat: 8.37,
    lng: 126.33,
  },

  // ----- Added: mountains -----
  {
    id: "apo",
    name: "Mount Apo",
    place: "Davao del Sur / Cotabato",
    type: "mountain",
    lat: 6.9875,
    lng: 125.27,
  },
  {
    id: "kitanglad",
    name: "Mount Kitanglad",
    place: "Bukidnon",
    type: "mountain",
    lat: 8.133,
    lng: 124.917,
  },
  {
    id: "kalatungan",
    name: "Mount Kalatungan",
    place: "Bukidnon",
    type: "mountain",
    lat: 7.95,
    lng: 124.78,
  },
  {
    id: "matutum",
    name: "Mount Matutum",
    place: "Polomolok, South Cotabato",
    type: "mountain",
    lat: 6.367,
    lng: 125.075,
  },
  {
    id: "hamiguitan",
    name: "Mount Hamiguitan",
    place: "San Isidro, Davao Oriental",
    type: "mountain",
    lat: 6.717,
    lng: 126.167,
  },
  {
    id: "malindang",
    name: "Mount Malindang",
    place: "Misamis Occidental",
    type: "mountain",
    lat: 8.22,
    lng: 123.63,
  },
  {
    id: "hibokhibok",
    name: "Mount Hibok-Hibok",
    place: "Mambajao, Camiguin",
    type: "mountain",
    lat: 9.2,
    lng: 124.667,
  },

  // ----- Added: camping and lakes -----
  {
    id: "holon",
    name: "Lake Holon",
    place: "T'boli, South Cotabato",
    type: "camping",
    lat: 6.083,
    lng: 124.5,
  },
  {
    id: "mainit",
    name: "Lake Mainit",
    place: "Surigao del Norte / Agusan del Norte",
    type: "camping",
    tag: "Local favorite",
    lat: 9.45,
    lng: 125.52,
  },

  // ----- Added: lesser-known spots locals enjoy -----
  {
    id: "musuan",
    name: "Mount Musuan (Calayo)",
    place: "Maramag, Bukidnon",
    type: "mountain",
    tag: "Hidden gem",
    lat: 7.867,
    lng: 125.067,
  },
  {
    id: "agusanmarsh",
    name: "Agusan Marsh",
    place: "Agusan del Sur",
    type: "nature",
    tag: "Hidden gem",
    lat: 8.5,
    lng: 125.8,
  },
  {
    id: "cloud9",
    name: "Cloud 9 Boardwalk",
    place: "General Luna, Siargao",
    type: "beach",
    lat: 9.8125,
    lng: 126.159,
  },

  // ----- Added: resorts and swimming spots -----
  // Bukidnon (spring pools and cold-water swimming)
  {
    id: "mangima",
    name: "Mangima Spring Resort and Bike Park",
    place: "Manolo Fortich, Bukidnon",
    type: "resort",
    tag: "4 pools",
    lat: 8.3754,
    lng: 124.8803,
  },
  {
    id: "rrspring",
    name: "RR Family Spring Resort",
    place: "Maramag, Bukidnon",
    type: "resort",
    tag: "Pools",
    lat: 7.8303,
    lng: 125.0302,
  },
  {
    id: "nasuli",
    name: "Nasuli Cold Spring",
    place: "Malaybalay, Bukidnon",
    type: "resort",
    tag: "Cold spring",
    lat: 8.0008,
    lng: 125.1265,
  },
  {
    id: "mgg",
    name: "MGG Resort",
    place: "Pangantucan, Bukidnon",
    type: "resort",
    tag: "Hidden gem",
    lat: 7.8042,
    lng: 124.8497,
  },
  {
    id: "bamboosprings",
    name: "Bamboo Springs Park",
    place: "Valencia City, Bukidnon",
    type: "resort",
    tag: "Pools",
    lat: 7.8994,
    lng: 125.092,
  },

  // Opol, Misamis Oriental (closest beach resorts to Cagayan de Oro)
  {
    id: "appletree",
    name: "Apple Tree Resort & Hotel",
    place: "Opol, Misamis Oriental",
    type: "resort",
    tag: "Beach + pool",
    lat: 8.5177,
    lng: 124.5818,
  },
  {
    id: "sanpedro",
    name: "San Pedro Beach Resort",
    place: "Opol, Misamis Oriental",
    type: "resort",
    lat: 8.5174,
    lng: 124.5854,
  },
  {
    id: "secretaj",
    name: "Secret AJ Resort",
    place: "Opol, Misamis Oriental",
    type: "resort",
    tag: "Hidden gem",
    lat: 8.4977,
    lng: 124.543,
  },

  // Camiguin
  {
    id: "paras",
    name: "Paras Beach Resort",
    place: "Mambajao, Camiguin",
    type: "resort",
    lat: 9.2435,
    lng: 124.6615,
  },
  {
    id: "goldensunset",
    name: "Golden Sunset Beach Club",
    place: "Mambajao, Camiguin",
    type: "resort",
    tag: "Pool",
    lat: 9.2382,
    lng: 124.654,
  },

  // Misamis Occidental and Iligan
  {
    id: "kahakai",
    name: "Kahakai Resort",
    place: "Aloran, Misamis Occidental",
    type: "resort",
    tag: "Pool",
    lat: 8.4456,
    lng: 123.8226,
  },
  {
    id: "lorencita",
    name: "Villa Lorencita Beach Resort",
    place: "Clarin, Misamis Occidental",
    type: "resort",
    tag: "Pool",
    lat: 8.2229,
    lng: 123.8633,
  },
  {
    id: "fourone",
    name: "Four One Beach Resort",
    place: "Maria Cristina, Iligan City",
    type: "resort",
    lat: 8.1972,
    lng: 124.1908,
  },

  // Davao and Samal Island
  {
    id: "paradiseisland",
    name: "Paradise Island Park & Beach Resort",
    place: "Samal Island, Davao del Norte",
    type: "resort",
    lat: 7.1024,
    lng: 125.6638,
  },
  {
    id: "clubsamal",
    name: "Club Samal Resort",
    place: "Samal Island, Davao del Norte",
    type: "resort",
    tag: "Pool",
    lat: 7.1161,
    lng: 125.6708,
  },
  {
    id: "chemas",
    name: "Chema's by the Sea",
    place: "Samal Island, Davao del Norte",
    type: "resort",
    tag: "2 pools",
    lat: 7.0949,
    lng: 125.6642,
  },
  {
    id: "islandgarden",
    name: "Island Garden Resort Pangubatan",
    place: "Samal Island, Davao del Norte",
    type: "resort",
    tag: "Infinity pool",
    lat: 6.9336,
    lng: 125.7874,
  },

  // Mati, Davao Oriental
  {
    id: "sheepys",
    name: "Sheepy's Surfside Beach Resort",
    place: "Dahican, Mati, Davao Oriental",
    type: "resort",
    tag: "Pool",
    lat: 6.8942,
    lng: 126.3009,
  },
  {
    id: "pujadabay",
    name: "Pujada Bay Beach Resort",
    place: "Mati, Davao Oriental",
    type: "resort",
    tag: "Pool",
    lat: 6.9088,
    lng: 126.18,
  },

  // Zamboanga
  {
    id: "copacabana",
    name: "Copacabana Beach Resort",
    place: "Zamboanga City",
    type: "resort",
    tag: "Beach + pool",
    lat: 7.0527,
    lng: 121.909,
  },
  {
    id: "puertovilla",
    name: "Puerto Villa Beach Resort",
    place: "Zamboanga City",
    type: "resort",
    tag: "3 pools",
    lat: 7.0512,
    lng: 121.9079,
  },
  {
    id: "loves",
    name: "Love's Beach Resort",
    place: "Liloy, Zamboanga del Norte",
    type: "resort",
    lat: 8.1577,
    lng: 122.6597,
  },

  // General Santos
  {
    id: "dolores",
    name: "Dolores Tropicana Resort",
    place: "General Santos City",
    type: "resort",
    tag: "Pool",
    lat: 6.0182,
    lng: 125.1356,
  },
  {
    id: "london",
    name: "London Beach Resort",
    place: "General Santos City",
    type: "resort",
    lat: 5.9901,
    lng: 125.1197,
  },

  // Siargao
  {
    id: "islacabana",
    name: "Isla Cabana Resort",
    place: "General Luna, Siargao",
    type: "resort",
    lat: 9.7899,
    lng: 126.1633,
  },
  {
    id: "reefbeach",
    name: "Reef Beach Resort",
    place: "General Luna, Siargao",
    type: "resort",
    lat: 9.8025,
    lng: 126.1605,
  },

  // ----- Added: more resorts across Mindanao -----

  // Zamboanga Peninsula
  {
    id: "gratum",
    name: "Gratum Beach Resort",
    place: "Dapitan City, Zamboanga del Norte",
    type: "resort",
    lat: 8.7239,
    lng: 123.4036,
  },
  {
    id: "dakak",
    name: "Dakak Beachside Golf & Resort",
    place: "Dapitan City, Zamboanga del Norte",
    type: "resort",
    tag: "Beach + golf",
    lat: 8.6953,
    lng: 123.3934,
  },
  {
    id: "royalfarm",
    name: "Royal Farm Resort",
    place: "Dipolog City, Zamboanga del Norte",
    type: "resort",
    tag: "Pools",
    lat: 8.5614,
    lng: 123.3683,
  },
  {
    id: "villapablea",
    name: "Villa Pablea Mountain Resort",
    place: "Rizal, Zamboanga del Norte",
    type: "resort",
    tag: "Pool",
    lat: 8.5409,
    lng: 123.5592,
  },
  {
    id: "lantau",
    name: "Lantau Beach",
    place: "Tukuran, Zamboanga del Sur",
    type: "resort",
    tag: "Water park",
    lat: 7.849,
    lng: 123.5473,
  },
  {
    id: "fourqueens",
    name: "Four Queens Resort",
    place: "Pagadian City, Zamboanga del Sur",
    type: "resort",
    tag: "Pool",
    lat: 7.8347,
    lng: 123.4481,
  },
  {
    id: "roderics",
    name: "Roderic's Resort",
    place: "Ipil, Zamboanga Sibugay",
    type: "resort",
    tag: "Pool",
    lat: 7.7937,
    lng: 122.5839,
  },

  // Misamis Occidental and Lanao del Norte
  {
    id: "agricio",
    name: "Agricio Farm and Resort",
    place: "Oroquieta City, Misamis Occidental",
    type: "resort",
    tag: "Pool",
    lat: 8.4857,
    lng: 123.7795,
  },
  {
    id: "costadelsol",
    name: "Costa del Sol Resort Hotel",
    place: "Oroquieta City, Misamis Occidental",
    type: "resort",
    lat: 8.4913,
    lng: 123.8026,
  },
  {
    id: "daydream",
    name: "Daydream Ranch Resort",
    place: "Plaridel, Misamis Occidental",
    type: "resort",
    tag: "Salt-water pool",
    lat: 8.6133,
    lng: 123.7051,
  },
  {
    id: "kenjelo",
    name: "Kenjelo Recreation",
    place: "Oroquieta City, Misamis Occidental",
    type: "resort",
    tag: "Pool",
    lat: 8.4358,
    lng: 123.7482,
  },
  {
    id: "villatagalog",
    name: "Villa Tagalog Beach Resort",
    place: "Panaon, Misamis Occidental",
    type: "resort",
    tag: "Beach + pools",
    lat: 8.37,
    lng: 123.8432,
  },
  {
    id: "horizons",
    name: "Horizons Resort Splash-Away Waterpark",
    place: "Baroy, Lanao del Norte",
    type: "resort",
    tag: "Water park",
    lat: 8.0057,
    lng: 123.7815,
  },

  // Misamis Oriental and Bukidnon highlands
  {
    id: "hiddenoasis",
    name: "Hidden Oasis Resort",
    place: "Gingoog City, Misamis Oriental",
    type: "resort",
    tag: "Pool",
    lat: 8.8227,
    lng: 125.0979,
  },
  {
    id: "dukabay",
    name: "Duka Bay Resort",
    place: "Medina, Misamis Oriental",
    type: "resort",
    tag: "Snorkeling",
    lat: 8.9282,
    lng: 124.9989,
  },
  {
    id: "mantangale",
    name: "Mantangale Alibuag Dive Resort",
    place: "Balingoan, Misamis Oriental",
    type: "resort",
    tag: "Beach + pool",
    lat: 9.0062,
    lng: 124.8585,
  },
  {
    id: "ultrawinds",
    name: "Ultra Winds Mountain Resort",
    place: "Baungon, Bukidnon",
    type: "resort",
    tag: "Pools + city view",
    lat: 8.4161,
    lng: 124.6451,
  },
  {
    id: "chali",
    name: "Chali Resort & Conference Center",
    place: "Cagayan de Oro City",
    type: "resort",
    tag: "Pool",
    lat: 8.4726,
    lng: 124.702,
  },
  {
    id: "coconutbay",
    name: "Coconut Bay",
    place: "Cagayan de Oro City",
    type: "resort",
    lat: 8.4738,
    lng: 124.7111,
  },
  {
    id: "dahilayanforest",
    name: "Dahilayan Forest Park Resort",
    place: "Manolo Fortich, Bukidnon",
    type: "resort",
    tag: "Cool highlands",
    lat: 8.204,
    lng: 124.8571,
  },
  {
    id: "pinegrove",
    name: "Pinegrove Mountain Lodge",
    place: "Manolo Fortich, Bukidnon",
    type: "resort",
    tag: "Cool highlands",
    lat: 8.2059,
    lng: 124.8574,
  },
  {
    id: "dahilayangardens",
    name: "Dahilayan Gardens and Resort",
    place: "Manolo Fortich, Bukidnon",
    type: "resort",
    tag: "Camping",
    lat: 8.2109,
    lng: 124.8593,
  },

  // Caraga: Agusan, Surigao and Dinagat
  {
    id: "almontinland",
    name: "Almont Inland Resort",
    place: "Butuan City, Agusan del Norte",
    type: "resort",
    tag: "3 pools",
    lat: 8.9463,
    lng: 125.5294,
  },
  {
    id: "amontay",
    name: "Amontay Beach Resort",
    place: "Butuan City, Agusan del Norte",
    type: "resort",
    lat: 8.9895,
    lng: 125.3223,
  },
  {
    id: "elsas",
    name: "7's Elsa's Resort",
    place: "Butuan City, Agusan del Norte",
    type: "resort",
    tag: "Pool slides",
    lat: 8.9838,
    lng: 125.5603,
  },
  {
    id: "gazebo",
    name: "Gazebo Pools and Restaurant",
    place: "Cabadbaran City, Agusan del Norte",
    type: "resort",
    tag: "4 pools",
    lat: 9.1242,
    lng: 125.5454,
  },
  {
    id: "almontbeach",
    name: "Almont Beach Resort",
    place: "Surigao City, Surigao del Norte",
    type: "resort",
    lat: 9.8095,
    lng: 125.4582,
  },
  {
    id: "fiestadive",
    name: "Fiesta Dive Resort",
    place: "Surigao City, Surigao del Norte",
    type: "resort",
    tag: "Pool",
    lat: 9.8001,
    lng: 125.4407,
  },
  {
    id: "bagarabon",
    name: "Mt. Bagarabon Beach Hotel",
    place: "Surigao City, Surigao del Norte",
    type: "resort",
    tag: "Pool + pebble beach",
    lat: 9.8139,
    lng: 125.4386,
  },
  {
    id: "cadaya",
    name: "Cadaya Resorts",
    place: "Tubajon, Dinagat Islands",
    type: "resort",
    tag: "Hidden gem",
    lat: 10.3197,
    lng: 125.5509,
  },
  {
    id: "islavida",
    name: "Islavida Beach Resort",
    place: "Britania, San Agustin, Surigao del Sur",
    type: "resort",
    tag: "Pool",
    lat: 8.6937,
    lng: 126.2106,
  },
  {
    id: "alimaarq",
    name: "Alima ARQ Beach Resort",
    place: "Britania, San Agustin, Surigao del Sur",
    type: "resort",
    lat: 8.6938,
    lng: 126.2091,
  },
  {
    id: "naidz",
    name: "Naidz Beach Resort",
    place: "Lianga, Surigao del Sur",
    type: "resort",
    lat: 8.6629,
    lng: 126.1319,
  },

  // Cotabato, South Cotabato, Sultan Kudarat and Sarangani
  {
    id: "maupot",
    name: "Sitio Maupot Family Resort",
    place: "Magpet, Cotabato",
    type: "resort",
    tag: "Mt. Apo view",
    lat: 7.1069,
    lng: 125.1477,
  },
  {
    id: "jacs",
    name: "JACS Hilltop Resort",
    place: "Kidapawan City, Cotabato",
    type: "resort",
    tag: "Infinity pool",
    lat: 7.021,
    lng: 125.1528,
  },
  {
    id: "hridaya",
    name: "Hridaya",
    place: "Kidapawan City, Cotabato",
    type: "resort",
    tag: "Pool",
    lat: 7.0438,
    lng: 125.1096,
  },
  {
    id: "riverranch",
    name: "River Ranch Resort",
    place: "Tupi, South Cotabato",
    type: "resort",
    tag: "Pool + ATV",
    lat: 6.3868,
    lng: 124.9098,
  },
  {
    id: "tuburan",
    name: "Tuburan Mountain View Resort",
    place: "Tupi, South Cotabato",
    type: "resort",
    tag: "Pool",
    lat: 6.3944,
    lng: 124.9088,
  },
  {
    id: "carpenterhill",
    name: "The Farm @ Carpenter Hill",
    place: "Koronadal City, South Cotabato",
    type: "resort",
    lat: 6.463,
    lng: 124.8787,
  },
  {
    id: "aguafrio",
    name: "Agua Frio Garden Resort",
    place: "Koronadal City, South Cotabato",
    type: "resort",
    tag: "Pool",
    lat: 6.4856,
    lng: 124.8397,
  },
  {
    id: "jamms",
    name: "Jamms Mountain Resort",
    place: "Tantangan, South Cotabato",
    type: "resort",
    tag: "Cold spring",
    lat: 6.5499,
    lng: 124.7575,
  },
  {
    id: "smresort",
    name: "S&M Resort and Functions",
    place: "Tacurong City, Sultan Kudarat",
    type: "resort",
    tag: "Pool",
    lat: 6.6461,
    lng: 124.6634,
  },
  {
    id: "lacaridad",
    name: "La Caridad Palm Resort",
    place: "Tacurong City, Sultan Kudarat",
    type: "resort",
    tag: "Pool",
    lat: 6.7094,
    lng: 124.6946,
  },
  {
    id: "catherine",
    name: "Catherine Resort",
    place: "Tacurong City, Sultan Kudarat",
    type: "resort",
    tag: "2 pools",
    lat: 6.6582,
    lng: 124.7017,
  },
  {
    id: "glanwhitesand",
    name: "Glan Whitesand Beach Resort",
    place: "Glan, Sarangani",
    type: "resort",
    lat: 5.8995,
    lng: 125.2385,
  },
  {
    id: "tiago",
    name: "Tiago Beach Resort",
    place: "Glan, Sarangani",
    type: "resort",
    lat: 5.7601,
    lng: 125.2215,
  },
  {
    id: "haciendadonjuan",
    name: "Hacienda Don Juan",
    place: "Glan, Sarangani",
    type: "resort",
    lat: 5.8908,
    lng: 125.2269,
  },
  {
    id: "wong",
    name: "WONG Exclusive Beach Resort",
    place: "Glan, Sarangani",
    type: "resort",
    tag: "Camping",
    lat: 5.7473,
    lng: 125.2263,
  },
  {
    id: "puntaisla",
    name: "Punta Isla Lake Resort",
    place: "Lake Sebu, South Cotabato",
    type: "resort",
    tag: "Floating restaurant",
    lat: 6.2177,
    lng: 124.7051,
  },
  {
    id: "sunrisegarden",
    name: "Sunrise Garden Lake Resort",
    place: "Lake Sebu, South Cotabato",
    type: "resort",
    lat: 6.2295,
    lng: 124.7283,
  },
  {
    id: "sabalai",
    name: "Sa Balai Lake View Resort",
    place: "Lake Sebu, South Cotabato",
    type: "resort",
    tag: "Pool",
    lat: 6.2424,
    lng: 124.7129,
  },
  {
    id: "sarse",
    name: "Sarse Paradise Resort",
    place: "T'boli, South Cotabato",
    type: "resort",
    tag: "Pool",
    lat: 6.2237,
    lng: 124.8204,
  },

  // Davao Region
  {
    id: "dleonor",
    name: "D'Leonor Inland Resort & Adventure Park",
    place: "Buhangin, Davao City",
    type: "resort",
    tag: "Wave pool",
    lat: 7.1487,
    lng: 125.6224,
  },
  {
    id: "eden",
    name: "Eden Nature Park & Resort",
    place: "Toril, Davao City",
    type: "resort",
    tag: "Cool highlands",
    lat: 7.0292,
    lng: 125.3993,
  },
  {
    id: "montefrio",
    name: "MonteFrio Garden Resort",
    place: "Digos City, Davao del Sur",
    type: "resort",
    tag: "Cold pool",
    lat: 6.9325,
    lng: 125.2867,
  },
  {
    id: "loretos",
    name: "Loreto's Rainbow Mountain Resort",
    place: "Digos City, Davao del Sur",
    type: "resort",
    tag: "Infinity pool",
    lat: 6.8158,
    lng: 125.3545,
  },
  {
    id: "lumbayan",
    name: "Lumbayan Beach Resort",
    place: "Hagonoy, Davao del Sur",
    type: "resort",
    lat: 6.7197,
    lng: 125.3732,
  },
  {
    id: "hijo",
    name: "Hijo Resorts Davao (Banana Beach)",
    place: "Tagum City, Davao del Norte",
    type: "resort",
    tag: "Beach + pool",
    lat: 7.3612,
    lng: 125.8073,
  },
  {
    id: "buenavista",
    name: "The Island Buenavista Resort",
    place: "Samal Island, Davao del Norte",
    type: "resort",
    tag: "Private island",
    lat: 7.192,
    lng: 125.7732,
  },
  {
    id: "kaputian",
    name: "Kaputian Beach",
    place: "Samal Island, Davao del Norte",
    type: "beach",
    tag: "Local favorite",
    lat: 7.0,
    lng: 125.72,
  },
  {
    id: "talikud",
    name: "Talikud Island Beach",
    place: "Samal, Davao del Norte",
    type: "beach",
    tag: "Island",
    lat: 6.95,
    lng: 125.7167,
  },
  {
    id: "sleepingdino",
    name: "Sleeping Dinosaur Island",
    place: "Mati, Davao Oriental",
    type: "beach",
    tag: "Island",
    lat: 6.935,
    lng: 126.25,
  },
  {
    id: "capesanagustin",
    name: "Cape San Agustin Beach",
    place: "Governor Generoso, Davao Oriental",
    type: "beach",
    tag: "Hidden gem",
    lat: 6.3167,
    lng: 126.1833,
  },

  // Caraga
  {
    id: "cantilan",
    name: "Cantilan Beach",
    place: "Cantilan, Surigao del Sur",
    type: "beach",
    tag: "Hidden gem",
    lat: 9.3333,
    lng: 125.9667,
  },
  {
    id: "sohoton",
    name: "Sohoton Cove",
    place: "Bucas Grande, Surigao del Norte",
    type: "beach",
    tag: "Lagoon",
    lat: 9.6167,
    lng: 125.9667,
  },
  {
    id: "pacifico",
    name: "Pacifico Beach",
    place: "San Isidro, Siargao",
    type: "beach",
    tag: "Surf",
    lat: 9.9667,
    lng: 126.05,
  },

  // Zamboanga Peninsula and Misamis Occidental
  {
    id: "aliguay",
    name: "Aliguay Island",
    place: "Dipolog City, Zamboanga del Norte",
    type: "beach",
    tag: "Island",
    lat: 8.6167,
    lng: 123.2167,
  },
  {
    id: "sacol",
    name: "Sacol Island Beach",
    place: "Zamboanga City",
    type: "beach",
    tag: "Island",
    lat: 6.9333,
    lng: 122.15,
  },
  {
    id: "capayas",
    name: "Capayas Island",
    place: "Lopez Jaena, Misamis Occidental",
    type: "beach",
    tag: "Sandbar",
    lat: 8.55,
    lng: 123.7167,
  },
  {
    id: "manawari",
    name: "Manawari Beach Resort",
    place: "Samal Island, Davao del Norte",
    type: "resort",
    tag: "Nightlife",
    lat: 7.1262,
    lng: 125.681,
  },
  {
    id: "aliwagwag",
    name: "Aliwagwag Falls",
    place: "Cateel, Davao Oriental",
    type: "waterfall",
    tag: "Tiered falls",
    lat: 7.7167,
    lng: 126.35,
  },
  {
    id: "tudaya",
    name: "Tudaya Falls",
    place: "Santa Cruz, Davao del Sur",
    type: "waterfall",
    lat: 6.8333,
    lng: 125.4167,
  },
  {
    id: "asikasik",
    name: "Asik-Asik Falls",
    place: "Alamada, Cotabato",
    type: "waterfall",
    tag: "Curtain falls",
    lat: 7.37,
    lng: 124.58,
  },
  {
    id: "sevenfalls",
    name: "Seven Falls (Hikong Alu)",
    place: "Lake Sebu, South Cotabato",
    type: "waterfall",
    tag: "7 falls",
    lat: 6.2333,
    lng: 124.6833,
  },

  // Northern Mindanao and Camiguin
  {
    id: "limunsudan",
    name: "Limunsudan Falls",
    place: "Iligan City, Lanao del Norte",
    type: "waterfall",
    tag: "Tallest in PH",
    lat: 8.0,
    lng: 124.1,
  },
  {
    id: "dodiongan",
    name: "Dodiongan Falls",
    place: "Iligan City, Lanao del Norte",
    type: "waterfall",
    lat: 8.17,
    lng: 124.25,
  },
  {
    id: "katibawasan",
    name: "Katibawasan Falls",
    place: "Mambajao, Camiguin",
    type: "waterfall",
    tag: "Local favorite",
    lat: 9.19,
    lng: 124.72,
  },
  {
    id: "tuasan",
    name: "Tuasan Falls",
    place: "Catarman, Camiguin",
    type: "waterfall",
    tag: "Hidden gem",
    lat: 9.1667,
    lng: 124.6167,
  },

  // Zamboanga and Davao Gulf
  {
    id: "merloquet",
    name: "Merloquet Falls",
    place: "Zamboanga City",
    type: "waterfall",
    tag: "2 tiers",
    lat: 7.0167,
    lng: 122.0,
  },
  {
    id: "hagimit",
    name: "Hagimit Falls",
    place: "Samal Island, Davao del Norte",
    type: "waterfall",
    tag: "Swimming pool basin",
    lat: 7.0833,
    lng: 125.7167,
  },
  {
    id: "mapawa",
    name: "Mapawa Nature Park",
    place: "Cagayan de Oro",
    type: "adventure",
    tag: "Trails + activities",
    lat: 8.4167,
    lng: 124.6833,
  },
  {
    id: "cdoraft",
    name: "Cagayan de Oro White Water Rafting",
    place: "Cagayan de Oro",
    type: "adventure",
    tag: "Rafting",
    lat: 8.4333,
    lng: 124.6333,
  },
  {
    id: "binahon",
    name: "Binahon Agroforest Park",
    place: "Lantapan, Bukidnon",
    type: "adventure",
    tag: "Zipline",
    lat: 8.0,
    lng: 124.95,
  },
  {
    id: "pulangiraft",
    name: "Pulangi River Rafting",
    place: "Maramag, Bukidnon",
    type: "adventure",
    tag: "Hidden gem",
    lat: 7.75,
    lng: 125.05,
  },

  // Davao Region and Davao Gulf
  {
    id: "campsabros",
    name: "Camp Sabros",
    place: "Marilog, Davao City",
    type: "adventure",
    tag: "Camping + trails",
    lat: 7.25,
    lng: 125.3,
  },
  {
    id: "monfort",
    name: "Monfort Bat Cave",
    place: "Samal Island, Davao del Norte",
    type: "adventure",
    tag: "Cave",
    lat: 7.0833,
    lng: 125.7,
  },
  {
    id: "aliwagwagzip",
    name: "Aliwagwag Eco-Park Zipline",
    place: "Cateel, Davao Oriental",
    type: "adventure",
    tag: "Zipline",
    lat: 7.7167,
    lng: 126.35,
  },

  // South Cotabato, Zamboanga and Caraga
  {
    id: "sebuzip",
    name: "Lake Sebu Seven Falls Zipline",
    place: "Lake Sebu, South Cotabato",
    type: "adventure",
    tag: "Zipline",
    lat: 6.2333,
    lng: 124.6833,
  },
  {
    id: "pasonanca",
    name: "Pasonanca Natural Park",
    place: "Zamboanga City",
    type: "adventure",
    tag: "Treehouse + trails",
    lat: 7.1,
    lng: 122.0333,
  },
  {
    id: "tinuyanraft",
    name: "Tinuy-an Bamboo Rafting",
    place: "Bislig, Surigao del Sur",
    type: "adventure",
    tag: "Bamboo raft",
    lat: 8.1625,
    lng: 126.1985,
  },
  {
    id: "venado",
    name: "Lake Venado",
    place: "Mount Apo, Kidapawan, Cotabato",
    type: "camping",
    tag: "Mountain lake",
    lat: 6.9667,
    lng: 125.2833,
  },
  {
    id: "agco",
    name: "Lake Agco",
    place: "Mount Apo, Kidapawan, Cotabato",
    type: "camping",
    tag: "Mountain lake",
    lat: 6.9667,
    lng: 125.25,
  },
  {
    id: "sibulan",
    name: "Sibulan Trailhead Campsite",
    place: "Santa Cruz, Davao del Sur",
    type: "camping",
    tag: "Mt. Apo base",
    lat: 6.95,
    lng: 125.3333,
  },

  // Bukidnon
  {
    id: "duminagat",
    name: "Lake Duminagat",
    place: "Mount Kitanglad, Bukidnon",
    type: "camping",
    tag: "Cool highlands",
    lat: 8.1417,
    lng: 124.9,
  },

  // Lake Sebu and South Cotabato
  {
    id: "seloton",
    name: "Lake Seloton",
    place: "Lake Sebu, South Cotabato",
    type: "camping",
    tag: "Lakeside",
    lat: 6.2667,
    lng: 124.7,
  },
  {
    id: "lahit",
    name: "Lake Lahit",
    place: "Lake Sebu, South Cotabato",
    type: "camping",
    tag: "Hidden gem",
    lat: 6.2,
    lng: 124.7167,
  },
  {
    id: "parker",
    name: "Mount Parker Campsite",
    place: "Polomolok, South Cotabato",
    type: "camping",
    tag: "Crater lake views",
    lat: 6.1167,
    lng: 124.9167,
  },

  // Zamboanga Peninsula
  {
    id: "lakewood",
    name: "Lake Wood",
    place: "Midsalip, Zamboanga del Sur",
    type: "camping",
    tag: "Local favorite",
    lat: 7.8833,
    lng: 123.3333,
  },

  // Beach camping
  {
    id: "dahicancamp",
    name: "Dahican Surf Camp",
    place: "Mati, Davao Oriental",
    type: "camping",
    tag: "Beach camping",
    lat: 6.885,
    lng: 126.305,
  },
  {
    id: "whiteislandcamp",
    name: "White Island Overnight Camp",
    place: "Mambajao, Camiguin",
    type: "camping",
    tag: "Sandbar camping",
    lat: 9.2336,
    lng: 124.6995,
  },
];

// ---------- Event bus ----------
const bus = new EventTarget();
const emit = (name, detail = {}) =>
  bus.dispatchEvent(new CustomEvent(name, { detail }));
const on = (name, handler) =>
  bus.addEventListener(name, (e) => handler(e.detail));

// ---------- State ----------
const state = {
  user: { ...DEFAULT_START },
  weather: {}, // id -> { temp, main, desc, wind, rain }
  ratings: {}, // id -> { level, reason }
  selectedId: null,
  filter: "recommended",
  searchQuery: "",
  destinationType: "all",
  weatherStatus: "",
  weatherStatusWarn: false,
};

let map, userMarker, userRadiusCircle, routeControl;
const markers = {};

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const el = {
  status: $("status"),
  panelActions: $("panelActions"),
  browse: $("browse"),
  list: $("destinationList"),
  trip: $("trip"),
  tripName: $("tripName"),
  tripWeather: $("tripWeather"),
  eta: $("etaMinutes"),
  etaLabel: $("etaLabel"),
  etaDistance: $("etaDistance"),
  directions: $("directions"),
  nearby: $("nearbyList"),
  search: $("destinationSearch"),
  destinationType: $("destinationType"),
  btnRecommended: $("showRecommended"),
  btnAll: $("showAll"),
  btnClose: $("closeTrip"),
  btnCenterLocation: $("centerMyLocation"),
  panelResizer: $("panelResizer"),
  apiKeyDialog: $("apiKeyDialog"),
  apiKeyForm: $("apiKeyForm"),
  apiKeyInput: $("apiKeyInput"),
  apiKeySubmit: $("apiKeySubmit"),
  apiKeyError: $("apiKeyError"),
};

// ---------- Helpers ----------
const byId = (id) => DESTINATIONS.find((d) => d.id === id);
const levelText = {
  good: "Good for today",
  fair: "Okay, with care",
  avoid: "Not advised now",
};

function setStatus(text, warn = false) {
  el.status.textContent = text;
  el.status.classList.toggle("warn", warn);
}

function showApiKeyPrompt(message = "") {
  el.apiKeyError.textContent = message;
  el.apiKeyError.hidden = !message;
  if (!el.apiKeyDialog.open) el.apiKeyDialog.showModal();
  el.apiKeyInput.focus();
}

function distanceKm(a, b) {
  const R = 6371;
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function describeWeather(w) {
  return `${Math.round(w.temp)}°C, ${w.desc}`;
}

// ---------- Weather ----------
async function fetchWeatherFor(dest) {
  const url = `https://api.openweathermap.org/data/2.5/weather?lat=${dest.lat}&lon=${dest.lng}&units=metric&appid=${encodeURIComponent(window.OPENWEATHER_API_KEY)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OpenWeather error ${res.status}`);
  const data = await res.json();
  return {
    temp: data.main.temp,
    main: data.weather[0].main,
    desc: data.weather[0].description,
    wind: data.wind ? data.wind.speed : 0,
    rain: data.rain ? data.rain["1h"] || 0 : 0,
  };
}

// Which grid cell a place belongs to (places in the same cell share weather)
const cellKey = (d) =>
  `${Math.round(d.lat / WEATHER_CELL_DEG)},${Math.round(d.lng / WEATHER_CELL_DEG)}`;

function readWeatherCache() {
  try {
    return JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY)) || {};
  } catch (e) {
    return {};
  }
}

function writeWeatherCache(cache) {
  try {
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(cache));
  } catch (e) {
    /* storage blocked */
  }
}

async function loadWeather() {
  setStatus("Checking the weather across Mindanao…");
  const previous = { ...state.weather };
  // Original: one request per place (too many now that there are 100+ places)
  // const results = await Promise.allSettled(DESTINATIONS.map(fetchWeatherFor));

  // One request per grid cell, remembered for a few minutes so reloading
  // the page does not spend more of the API limit.
  const cells = new Map();
  DESTINATIONS.forEach((d) => {
    const key = cellKey(d);
    if (!cells.has(key)) cells.set(key, d);
  });
  const cache = readWeatherCache();
  const maxAge = (REFRESH_MINUTES - 1) * 60 * 1000;
  const keys = [...cells.keys()];
  const cellResults = await Promise.allSettled(
    keys.map(async (key) => {
      const hit = cache[key];
      if (hit && Date.now() - hit.t < maxAge) return hit.w;
      const w = await fetchWeatherFor(cells.get(key));
      cache[key] = { t: Date.now(), w };
      return w;
    }),
  );
  Object.keys(cache).forEach((k) => {
    if (!cells.has(k)) delete cache[k];
  });
  writeWeatherCache(cache);
  const byKey = new Map(keys.map((k, i) => [k, cellResults[i]]));
  const results = DESTINATIONS.map((d) => byKey.get(cellKey(d)));

  let failed = 0;
  let firstError = "";
  results.forEach((r, i) => {
    if (r.status === "fulfilled") state.weather[DESTINATIONS[i].id] = r.value;
    else {
      failed++;
      if (!firstError)
        firstError =
          r.reason && r.reason.message ? r.reason.message : String(r.reason);
    }
  });

  if (failed === DESTINATIONS.length) {
    console.error("Weather failed:", firstError);
    let hint = "Check your internet connection.";
    if (firstError.includes("401"))
      hint =
        "The API key is invalid or not active yet (new keys can take up to a couple of hours).";
    else if (firstError.includes("429"))
      hint = "Too many requests. Wait a minute and refresh.";
    else if (firstError.includes("Failed to fetch"))
      hint =
        "The request was blocked. Check your internet connection or ad blocker.";
    setStatus(`Could not load weather (${firstError}). ${hint}`, true);
    if (firstError.includes("401"))
      showApiKeyPrompt("OpenWeather rejected that key. Check it and try again.");
    return;
  }

  const changed = DESTINATIONS.filter(
    (d) =>
      previous[d.id] &&
      state.weather[d.id] &&
      previous[d.id].main !== state.weather[d.id].main,
  );

  emit("weather:update", { failed });
  if (changed.length) emit("weather:change", { changed });
}

// ---------- Rating: does the weather suit the destination? ----------
function rate(dest, w) {
  const stormy = w.main === "Thunderstorm" || w.wind >= 10;
  const rainy = ["Rain", "Drizzle", "Snow"].includes(w.main);
  const heavy = w.rain >= 7;

  switch (dest.type) {
    case "culture":
      return stormy
        ? {
            level: "fair",
            reason: "Storm risk on the way, but the sights are indoors",
          }
        : {
            level: "good",
            reason: rainy
              ? "Rain-friendly, mostly indoors"
              : "Comfortable for sightseeing",
          };
    case "beach":
      if (stormy || rainy)
        return { level: "avoid", reason: "Rain or rough weather at the beach" };
      if (w.temp >= 34)
        return { level: "fair", reason: "Very hot, bring water and shade" };
      return { level: "good", reason: "Dry and bright for the beach" };
    case "waterfall":
      if (stormy || heavy)
        return { level: "avoid", reason: "Heavy rain can flood the falls" };
      if (rainy)
        return { level: "fair", reason: "Slippery trails, go carefully" };
      return { level: "good", reason: "Good conditions for the falls" };
    case "adventure":
      if (stormy || rainy)
        return { level: "avoid", reason: "Rides and trails are risky in rain" };
      return { level: "good", reason: "Dry conditions for outdoor activities" };
    case "resort":
      if (stormy)
        return {
          level: "avoid",
          reason: "Lightning and rough water, swimming not advised",
        };
      if (heavy)
        return {
          level: "fair",
          reason: "Heavy rain, check that pools and cottages are open",
        };
      if (rainy)
        return {
          level: "fair",
          reason: "Light rain, the pool is still fine but the sea may be rough",
        };
      if (w.temp >= 34)
        return { level: "good", reason: "Hot day, perfect for a swim" };
      return { level: "good", reason: "Great day for a swim" };
    case "mountain":
      if (stormy || heavy)
        return {
          level: "avoid",
          reason: "Lightning, wind or heavy rain on the trail",
        };
      if (rainy)
        return {
          level: "fair",
          reason: "Muddy, slippery trail, hire a guide and start early",
        };
      return { level: "good", reason: "Clear enough for a hike" };
    case "camping":
      if (stormy || heavy)
        return { level: "avoid", reason: "Unsafe to camp in this weather" };
      if (rainy)
        return {
          level: "fair",
          reason: "Wet ground, bring a rain fly and dry clothes",
        };
      return { level: "good", reason: "Good night for camping" };
    default: // nature
      if (stormy)
        return { level: "avoid", reason: "Storm conditions outdoors" };
      if (rainy)
        return { level: "fair", reason: "Rain showers, bring a raincoat" };
      return { level: "good", reason: "Pleasant for a nature visit" };
  }
}

// ---------- Rendering ----------
function pinIcon(level) {
  return L.divIcon({
    className: "",
    html: `<div class="pin ${level}"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

function visibleDestinations() {
  const words = state.searchQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const rated = DESTINATIONS.filter(
    (d) =>
      state.ratings[d.id] &&
      (state.destinationType === "all" || d.type === state.destinationType),
  );

  // Search matches every word against name, place, type, or tag.
  if (words.length) {
    return rated.filter((d) => {
      const searchable =
        `${d.name} ${d.place} ${d.type} ${d.tag || ""}`.toLowerCase();
      return words.every((w) => searchable.includes(w));
    });
  }

  if (state.filter === "all" || state.destinationType !== "all") return rated;

  // Recommended: a short list of famous places that suit the weather now
  return RECOMMENDED_IDS.map(byId)
    .filter(
      (d) => d && state.ratings[d.id] && state.ratings[d.id].level !== "avoid",
    )
    .slice(0, MAX_RECOMMENDED);
}

function renderMarkers() {
  Object.values(markers).forEach((m) => map.removeLayer(m));
  const showAllDestinations = map.getZoom() >= ALL_DESTINATIONS_ZOOM;
  DESTINATIONS.filter(
    (d) =>
      (state.destinationType === "all" || d.type === state.destinationType) &&
      (state.destinationType !== "all" ||
        showAllDestinations ||
        distanceKm(state.user, d) <= NEARBY_DESTINATION_RADIUS_KM),
  ).forEach((d) => {
    const w = state.weather[d.id];
    const r = state.ratings[d.id];
    const m = L.marker([d.lat, d.lng], {
      icon: pinIcon(r ? r.level : "pending"),
      title: d.name,
    }).addTo(map);
    m.bindPopup(
      `<strong>${d.name}</strong><br>${w && r ? `${describeWeather(w)}<br>${levelText[r.level]}` : "Weather unavailable"}<br>Latitude: ${d.lat.toFixed(5)}<br>Longitude: ${d.lng.toFixed(5)}`,
    );
    m.on("click", () => emit("destination:select", { id: d.id }));
    markers[d.id] = m;
  });
}

function cardHTML(d, extra = "") {
  const w = state.weather[d.id];
  const r = state.ratings[d.id];
  return `<button class="card ${r.level}" data-id="${d.id}" type="button">
      <span class="card-name">${d.name}${d.tag ? ` <span class="tag">${d.tag}</span>` : ""}</span>
      <span class="card-temp">${Math.round(w.temp)}°</span>
      <span class="card-meta">${d.place}${extra}</span>
      <span class="card-meta"><span class="fit ${r.level}">${levelText[r.level]}</span>: ${r.reason}</span>
    </button>`;
}

function renderList() {
  const items = visibleDestinations();
  if (!items.length) {
    el.list.innerHTML =
      state.searchQuery || state.destinationType !== "all"
        ? `<li class="empty">No destinations match these filters.</li>`
        : `<li class="empty">No destination suits today's weather. Switch to All to see everything.</li>`;
    return;
  }
  const order = { good: 0, fair: 1, avoid: 2 };
  items.sort(
    (a, b) =>
      order[state.ratings[a.id].level] - order[state.ratings[b.id].level],
  );
  el.list.innerHTML = items.map((d) => `<li>${cardHTML(d)}</li>`).join("");
  if (
    state.filter === "recommended" &&
    !state.searchQuery.trim() &&
    state.destinationType === "all"
  ) {
    el.list.innerHTML += `<li class="empty">Top picks for today's weather. Search or tap All to see all ${DESTINATIONS.length} places. Zoom in to see every place on the map.</li>`;
  }
}

function renderTrip(dest, route) {
  const w = state.weather[dest.id];
  const totalMinutes = Math.max(1, Math.round(route.minutes));
  el.tripName.textContent = dest.name;
  el.tripWeather.textContent = `${dest.place}. Now ${describeWeather(w)}. ${state.ratings[dest.id].reason}.`;
  if (totalMinutes >= 60) {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    el.eta.textContent = `${hours} hr${hours === 1 ? "" : "s"} ${minutes} min`;
    el.eta.classList.add("eta-number-long");
    el.etaLabel.textContent = "to arrive";
  } else {
    el.eta.textContent = totalMinutes;
    el.eta.classList.remove("eta-number-long");
    el.etaLabel.textContent = "minutes to arrive";
  }
  el.etaDistance.textContent = `${route.km.toFixed(1)} km from ${state.user.name}`;

  el.directions.innerHTML = "";
  route.steps.forEach((s) => {
    const li = document.createElement("li");
    li.textContent = s;
    el.directions.appendChild(li);
  });

  el.browse.hidden = true;
  el.trip.hidden = false;
  el.btnClose.hidden = false;
  el.trip.scrollIntoView({ block: "start" });
}

// ---------- Routing ----------
function calculateRoute(dest) {
  if (routeControl) map.removeControl(routeControl);

  routeControl = L.Routing.control({
    waypoints: [
      L.latLng(state.user.lat, state.user.lng),
      L.latLng(dest.lat, dest.lng),
    ],
    router: L.Routing.osrmv1({
      serviceUrl: "https://router.project-osrm.org/route/v1",
    }),
    createMarker: () => null,
    addWaypoints: false,
    routeWhileDragging: false,
    show: false,
    fitSelectedRoutes: true,
    lineOptions: { styles: [{ color: "#0e5a68", weight: 6, opacity: 0.85 }] },
  }).addTo(map);

  routeControl.on("routesfound", (e) => {
    const r = e.routes[0];
    emit("route:calculated", {
      id: dest.id,
      minutes: r.summary.totalTime / 60,
      km: r.summary.totalDistance / 1000,
      steps: r.instructions.map((i) => i.text),
    });
  });

  // If the routing service fails, fall back to a straight-line estimate
  routeControl.on("routingerror", () => {
    const km = distanceKm(state.user, dest) * 1.3; // roads are longer than straight lines
    setStatus(
      "Route service unavailable. Showing a rough estimate instead.",
      true,
    );
    emit("route:calculated", {
      id: dest.id,
      minutes: (km / FALLBACK_SPEED_KMH) * 60,
      km,
      steps: [
        "Live directions are unavailable. Head toward the destination marker on the map.",
      ],
    });
  });
}

// ---------- Nearby ----------
function findNearby(dest, count = 3) {
  return DESTINATIONS.filter((d) => d.id !== dest.id && state.weather[d.id])
    .map((d) => ({ d, km: distanceKm(dest, d) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, count);
}

// ---------- Event handlers ----------
on("pageload", () => {
  initMap();
  locateUser();
  loadWeather();
  setInterval(loadWeather, REFRESH_MINUTES * 60 * 1000);
});

on("weather:update", ({ failed }) => {
  DESTINATIONS.forEach((d) => {
    if (state.weather[d.id]) state.ratings[d.id] = rate(d, state.weather[d.id]);
  });
  const time = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  state.weatherStatus = failed
    ? `Weather as of ${time}. Weather is missing for ${failed} place(s).`
    : `Weather as of ${time}.`;
  state.weatherStatusWarn = failed > 0;
  setStatus(state.weatherStatus, state.weatherStatusWarn);
  emit("recommendation:ready");
});

on("weather:change", ({ changed }) => {
  setStatus(
    `Weather changed at ${changed.map((d) => d.name).join(", ")}. Recommendations updated.`,
  );
});

on("recommendation:ready", () => {
  renderMarkers();
  renderList();
});

on("destination:select", ({ id }) => {
  const dest = byId(id);
  state.selectedId = id;
  setStatus(`Finding the way to ${dest.name}…`);
  calculateRoute(dest);
});

on("route:calculated", (route) => {
  const dest = byId(route.id);
  renderTrip(dest, route);
  if (!el.status.classList.contains("warn"))
    setStatus(`Route to ${dest.name} ready.`);
  emit("nearby:found", { id: dest.id, places: findNearby(dest) });
});

on("nearby:found", ({ places }) => {
  el.nearby.innerHTML = places
    .map(
      ({ d, km }) => `<li>${cardHTML(d, ` · ${km.toFixed(0)} km away`)}</li>`,
    )
    .join("");
});

on("mapstyle:change", ({ name }) => {
  try {
    localStorage.setItem("mindaan-map-style", name);
  } catch (e) {
    /* storage blocked */
  }
  setStatus(`Map style: ${name}.`);
});

// ---------- Map + user location ----------
function initMap() {
  map = L.map("map").setView([7.9, 125.1], 7);

  // Base map styles the user can switch between
  const osm = "&copy; OpenStreetMap contributors";
  const baseLayers = {
    Standard: L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { maxZoom: 18, attribution: osm },
    ),
    Terrain: L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
      maxZoom: 17,
      attribution: `${osm}, SRTM | &copy; OpenTopoMap (CC-BY-SA)`,
    }),
    Satellite: L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 18, attribution: "Tiles &copy; Esri" },
    ),
  };

  // Restore the style the user picked last time
  let saved = null;
  try {
    saved = localStorage.getItem("mindaan-map-style");
  } catch (e) {
    /* storage blocked */
  }
  (baseLayers[saved] || baseLayers["Standard"]).addTo(map);

  L.control.layers(baseLayers, null, { position: "topright" }).addTo(map);

  // Event: the user switched map style
  map.on("baselayerchange", (e) => emit("mapstyle:change", { name: e.name }));
  map.on("zoomend", renderMarkers);

  placeUserMarker();
  renderMarkers();
}

function placeUserMarker() {
  if (userRadiusCircle) map.removeLayer(userRadiusCircle);
  userRadiusCircle = L.circle([state.user.lat, state.user.lng], {
    radius: NEARBY_DESTINATION_RADIUS_KM * 1000,
    color: "#0e5a68",
    weight: 2,
    dashArray: "6 6",
    fillColor: "#0e5a68",
    fillOpacity: 0.08,
    interactive: false,
  }).addTo(map);

  if (userMarker) map.removeLayer(userMarker);
  userMarker = L.marker([state.user.lat, state.user.lng], {
    icon: pinIcon("you"),
    title: "Your start",
  })
    .addTo(map)
    .bindPopup(
      `Start: ${state.user.name}<br>Latitude: ${state.user.lat.toFixed(5)}<br>Longitude: ${state.user.lng.toFixed(5)}`,
    );
}

function locateUser() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      state.user = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        name: "your location",
      };
      map.setView([state.user.lat, state.user.lng], map.getZoom());
      placeUserMarker();
      renderMarkers();
    },
    () => {
      /* keep the default start if permission is denied */
    },
    { timeout: 8000 },
  );
}

// ---------- User events ----------
el.list.addEventListener("click", (e) => {
  const card = e.target.closest(".card");
  if (card) emit("destination:select", { id: card.dataset.id });
});

el.nearby.addEventListener("click", (e) => {
  const card = e.target.closest(".card");
  if (card) emit("destination:select", { id: card.dataset.id });
});

function closeTrip() {
  if (routeControl) {
    map.removeControl(routeControl);
    routeControl = null;
  }
  state.selectedId = null;
  el.trip.hidden = true;
  el.browse.hidden = false;
  el.btnClose.hidden = true;
  if (state.weatherStatus)
    setStatus(state.weatherStatus, state.weatherStatusWarn);
  map.setView([7.9, 125.1], 7);
}

el.btnClose.addEventListener("click", closeTrip);
el.btnCenterLocation.addEventListener("click", () =>
  map.setView([state.user.lat, state.user.lng], map.getZoom()),
);

function setFilter(filter) {
  state.filter = filter;
  el.btnRecommended.classList.toggle("active", filter === "recommended");
  el.btnAll.classList.toggle("active", filter === "all");
  emit("recommendation:ready");
}
el.btnRecommended.addEventListener("click", () => setFilter("recommended"));
el.btnAll.addEventListener("click", () => setFilter("all"));
el.search.addEventListener("input", () => {
  state.searchQuery = el.search.value;
  emit("recommendation:ready");
});
el.destinationType.addEventListener("change", () => {
  state.destinationType = el.destinationType.value;
  emit("recommendation:ready");
});

const MIN_PANEL_WIDTH = 280;
const MAX_PANEL_WIDTH = 640;
const PANEL_RESIZER_GAP = 10;

function setPanelWidth(width) {
  const maxWidth = Math.max(
    MIN_PANEL_WIDTH,
    Math.min(
      MAX_PANEL_WIDTH,
      window.innerWidth - MIN_PANEL_WIDTH - PANEL_RESIZER_GAP,
    ),
  );
  const clampedWidth = Math.max(MIN_PANEL_WIDTH, Math.min(maxWidth, width));
  el.panelResizer.parentElement.style.setProperty(
    "--panel-width",
    `${clampedWidth}px`,
  );
  el.panelResizer.setAttribute("aria-valuemax", maxWidth);
  el.panelResizer.setAttribute("aria-valuenow", clampedWidth);
}

el.panelResizer.addEventListener("pointerdown", (event) => {
  if (window.matchMedia("(max-width: 820px)").matches) return;
  event.preventDefault();
  el.panelResizer.setPointerCapture(event.pointerId);
  el.panelResizer.parentElement.classList.add("is-resizing");
});

el.panelResizer.addEventListener("pointermove", (event) => {
  if (!el.panelResizer.hasPointerCapture(event.pointerId)) return;
  const appLeft = el.panelResizer.parentElement.getBoundingClientRect().left;
  setPanelWidth(event.clientX - appLeft);
  if (map) map.invalidateSize({ pan: false, debounceMoveend: true });
});

function stopPanelResize(event) {
  if (el.panelResizer.hasPointerCapture(event.pointerId)) {
    el.panelResizer.releasePointerCapture(event.pointerId);
  }
  el.panelResizer.parentElement.classList.remove("is-resizing");
}

el.panelResizer.addEventListener("pointerup", stopPanelResize);
el.panelResizer.addEventListener("pointercancel", stopPanelResize);
el.panelResizer.addEventListener("keydown", (event) => {
  const currentWidth = parseFloat(
    getComputedStyle(el.panelResizer.parentElement).getPropertyValue(
      "--panel-width",
    ),
  );
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    setPanelWidth(currentWidth - 20);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    setPanelWidth(currentWidth + 20);
  }
});

// ---------- Start ----------
el.apiKeyDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
});

el.apiKeyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const key = el.apiKeyInput.value.trim();
  if (!key) {
    showApiKeyPrompt("Enter an API key to continue.");
    return;
  }

  el.apiKeySubmit.disabled = true;
  el.apiKeyError.hidden = true;
  window.OPENWEATHER_API_KEY = key;
  try {
    await fetchWeatherFor(DESTINATIONS[0]);
  } catch (error) {
    window.OPENWEATHER_API_KEY = "";
    console.error("OpenWeather API key check failed:", error);
    const message = error instanceof Error ? error.message : String(error);
    el.apiKeyError.textContent = message.includes("401")
      ? "OpenWeather rejected that key. Check it and try again."
      : message.includes("Failed to fetch")
        ? "Could not reach OpenWeather. Check your connection and try again."
        : `Could not validate the key (${message}). Check it and try again.`;
    el.apiKeyError.hidden = false;
    el.apiKeyInput.focus();
    el.apiKeySubmit.disabled = false;
    return;
  }

  el.apiKeySubmit.disabled = false;
  el.apiKeyDialog.close();
  el.browse.hidden = false;
  el.panelActions.hidden = false;
  if (map) loadWeather();
  else emit("pageload");
});

showApiKeyPrompt();
