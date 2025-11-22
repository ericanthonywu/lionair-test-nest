export type CabinClass = 'economy' | 'premium_economy' | 'business' | 'first';

export interface SearchRequestDto {
  origin: string; // IATA code, e.g., CGK
  destination: string; // IATA code, e.g., DPS
  departureDate: string; // YYYY-MM-DD
  returnDate?: string | null; // optional YYYY-MM-DD
  passengers?: number;
  cabinClass?: CabinClass;

  // Optional filters
  filters?: {
    priceMin?: number;
    priceMax?: number;
    maxStops?: number;
    airlines?: string[]; // airline names or codes
    departureTimeRange?: string; // e.g., "06:00-12:00" (local time at origin)
    arrivalTimeRange?: string; // e.g., "12:00-18:00" (local time at destination)
    maxDurationMinutes?: number;
  };

  // Sorting
  sortBy?: 'price' | 'duration' | 'departure' | 'arrival' | 'best_value';
  sortOrder?: 'asc' | 'desc';
}

export interface SearchResponseDto {
  search_criteria: {
    origin: string;
    destination: string;
    departure_date: string;
    return_date?: string | null;
    passengers: number;
    cabin_class: CabinClass;
  };
  metadata: {
    total_results: number;
    providers_queried: number;
    providers_succeeded: number;
    providers_failed: number;
    search_time_ms: number;
    cache_hit: boolean;
  };
  flights: UnifiedFlight[];
}

export interface UnifiedFlight {
  id: string;
  provider: string; // Provider name
  airline: { name: string; code: string };
  flight_number: string; // e.g., QZ7250 (or composite for multi-segment)
  departure: {
    airport: string;
    city?: string | null;
    datetime: string; // ISO with offset
    timestamp: number; // epoch seconds
  };
  arrival: {
    airport: string;
    city?: string | null;
    datetime: string; // ISO with offset
    timestamp: number; // epoch seconds
  };
  duration: { total_minutes: number; formatted: string };
  stops: number;
  price: { amount: number; currency: string };
  available_seats?: number | null;
  // Use string to accommodate provider-specific cabin strings while avoiding redundant unions
  cabin_class?: string | null;
  aircraft?: string | null;
  amenities?: string[];
  baggage?: {
    carry_on?: string | number | null;
    checked?: string | number | null;
  };
  // internal scoring (not exposed if not needed)
  _score?: number;
}
