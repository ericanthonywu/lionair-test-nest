export type CabinClass = 'economy' | 'premium_economy' | 'business' | 'first';

export interface SearchRequestDto {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string | null;
  passengers?: number;
  cabinClass?: CabinClass;

  filters?: {
    priceMin?: number;
    priceMax?: number;
    maxStops?: number;
    airlines?: string[];
    departureTimeRange?: string;
    arrivalTimeRange?: string;
    maxDurationMinutes?: number;
  };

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
  };
  flights: UnifiedFlight[];
}

export interface UnifiedFlight {
  id: string;
  provider: string;
  airline: { name: string; code: string };
  flight_number: string;
  departure: {
    airport: string;
    city?: string | null;
    datetime: string;
    timestamp: number;
  };
  arrival: {
    airport: string;
    city?: string | null;
    datetime: string;
    timestamp: number;
  };
  duration: { total_minutes: number; formatted: string };
  stops: number;
  price: { amount: number; currency: string };
  available_seats?: number | null;
  cabin_class?: string | null;
  aircraft?: string | null;
  amenities?: string[];
  baggage?: {
    carry_on?: string | number | null;
    checked?: string | number | null;
  };
  _score?: number;
}
