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

export class BatikProvider implements Provider {
  name = 'Batik Air';

  async search(req: SearchRequestDto): Promise<UnifiedFlight[]> {
    await randomDelay(200, 400);
    const data = loadMockJson('batik_air_search_response.json');
    if (!data || data.code !== 200 || !Array.isArray(data.results)) return [];
    const depDate = req.departureDate;

    const flights: UnifiedFlight[] = data.results
      .filter(
        (f: any) =>
          f.origin === req.origin && f.destination === req.destination,
      )
      .filter((f: any) => (f.departureDateTime as string)?.startsWith(depDate))
      .map((f: any) => {
        const depIso = normalizeIsoOffset(f.departureDateTime);
        const arrIso = normalizeIsoOffset(f.arrivalDateTime);
        // Prefer numeric minutes if computable; travelTime may be string like "1h 45m"
        const totalMin =
          parseTravelTime(f.travelTime) || minutesBetween(depIso, arrIso);
        const id = `${f.flightNumber}_${this.name.replace(/\s/g, '')}`;
        return {
          id,
          provider: this.name,
          airline: { name: f.airlineName, code: f.airlineIATA },
          flight_number: f.flightNumber,
          departure: {
            airport: f.origin,
            city: undefined,
            datetime: depIso,
            timestamp: toEpochSeconds(depIso),
          },
          arrival: {
            airport: f.destination,
            city: undefined,
            datetime: arrIso,
            timestamp: toEpochSeconds(arrIso),
          },
          duration: {
            total_minutes: totalMin,
            formatted: formatDuration(totalMin),
          },
          stops: f.numberOfStops ?? 0,
          price: {
            amount: f.fare?.totalPrice ?? 0,
            currency: f.fare?.currencyCode || 'IDR',
          },
          available_seats: f.seatsAvailable ?? null,
          cabin_class:
            mapBatikClass(f.fare?.class) ?? req.cabinClass ?? 'economy',
          aircraft: f.aircraftModel ?? null,
          amenities: f.onboardServices ?? [],
          baggage: { carry_on: f.baggageInfo ?? null, checked: null },
        } as UnifiedFlight;
      })
      .filter(
        (f: UnifiedFlight) => f.arrival.timestamp > f.departure.timestamp,
      );

    return flights;
  }
}

function parseTravelTime(s?: string): number | null {
  if (!s || typeof s !== 'string') return null;
  const hMatch = s.match(/(\d+)h/);
  const mMatch = s.match(/(\d+)m/);
  const h = hMatch ? parseInt(hMatch[1], 10) : 0;
  const m = mMatch ? parseInt(mMatch[1], 10) : 0;
  const total = h * 60 + m;
  return total > 0 ? total : null;
}

function mapBatikClass(cls?: string): string | undefined {
  if (!cls) return undefined;
  if (cls.toUpperCase() === 'Y') return 'economy';
  return cls.toLowerCase();
}
