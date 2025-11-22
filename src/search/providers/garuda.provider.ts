import { Provider } from './provider.interface';
import { SearchRequestDto, UnifiedFlight } from '../dto/search.dto';
import { loadMockJson } from '../utils/mock';
import {
  normalizeIsoOffset,
  toEpochSeconds,
  minutesBetween,
  formatDuration,
} from '../utils/time';
import { randomDelay } from '../utils/sleep';

export class GarudaProvider implements Provider {
  name = 'Garuda Indonesia';

  async search(req: SearchRequestDto): Promise<UnifiedFlight[]> {
    // Simulate provider timing
    await randomDelay(50, 100);
    const data = loadMockJson('garuda_indonesia_search_response.json');
    if (!data || data.status !== 'success' || !Array.isArray(data.flights))
      return [];

    // Filter by route and date in a basic way
    const depDate = req.departureDate;

    const flights: UnifiedFlight[] = data.flights
      .filter(
        (f: any) =>
          f.departure?.airport === req.origin &&
          f.arrival?.airport === req.destination,
      )
      .filter((f: any) => (f.departure?.time as string)?.startsWith(depDate))
      .map((f: any) => {
        const depIso = normalizeIsoOffset(f.departure.time);
        const arrIso = normalizeIsoOffset(f.arrival.time);
        const totalMin = minutesBetween(depIso, arrIso);
        const id = `${f.flight_id}_${this.name.replace(/\s/g, '')}`;
        return {
          id,
          provider: this.name,
          airline: { name: f.airline, code: f.airline_code },
          flight_number: f.flight_id,
          departure: {
            airport: f.departure.airport,
            city: f.departure.city,
            datetime: depIso,
            timestamp: toEpochSeconds(depIso),
          },
          arrival: {
            airport: f.arrival.airport,
            city: f.arrival.city,
            datetime: arrIso,
            timestamp: toEpochSeconds(arrIso),
          },
          duration: {
            total_minutes: totalMin,
            formatted: formatDuration(totalMin),
          },
          stops:
            f.stops ??
            (Array.isArray(f.segments)
              ? Math.max(0, f.segments.length - 1)
              : 0),
          price: {
            amount: f.price?.amount ?? f.price ?? 0,
            currency: f.price?.currency ?? 'IDR',
          },
          available_seats: f.available_seats ?? null,
          cabin_class: f.fare_class ?? req.cabinClass ?? 'economy',
          aircraft: f.aircraft ?? null,
          amenities: f.amenities ?? [],
          baggage: {
            carry_on: f.baggage?.carry_on ?? null,
            checked: f.baggage?.checked ?? null,
          },
        } as UnifiedFlight;
      })
      .filter(
        (f: UnifiedFlight) => f.arrival.timestamp > f.departure.timestamp,
      );

    return flights;
  }
}
