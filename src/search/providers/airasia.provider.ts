import { Provider } from './provider.interface';
import { SearchRequestDto, UnifiedFlight } from '../dto/search.dto';
import { loadMockJson } from '../utils/mock';
import {
  normalizeIsoOffset,
  toEpochSeconds,
  minutesBetween,
  formatDuration,
} from '../utils/time';
import { randomDelay, sleep } from '../utils/sleep';

export class AirAsiaProvider implements Provider {
  name = 'AirAsia';

  private async tryFetch(): Promise<any> {
    // Simulate 90% success rate and 50–150ms delay
    await randomDelay(50, 150);
    const ok = Math.random() < 0.9;
    if (!ok) throw new Error('AirAsia temporary failure');
    return loadMockJson('airasia_search_response.json');
  }

  private async fetchWithRetry(retries = 1): Promise<any> {
    try {
      return await this.tryFetch();
    } catch (e) {
      if (retries <= 0) throw e;
      // Exponential backoff
      await sleep(150);
      return this.fetchWithRetry(retries - 1);
    }
  }

  async search(req: SearchRequestDto): Promise<UnifiedFlight[]> {
    const data = await this.fetchWithRetry(1);
    if (!data || data.status !== 'ok' || !Array.isArray(data.flights))
      return [];
    const depDate = req.departureDate;

    const flights: UnifiedFlight[] = data.flights
      .filter(
        (f: any) =>
          f.from_airport === req.origin && f.to_airport === req.destination,
      )
      .filter((f: any) => (f.depart_time as string)?.startsWith(depDate))
      .map((f: any) => {
        const depIso = normalizeIsoOffset(f.depart_time);
        const arrIso = normalizeIsoOffset(f.arrive_time);
        const totalMin = f.duration_hours
          ? Math.round(f.duration_hours * 60)
          : minutesBetween(depIso, arrIso);
        const stops = f.direct_flight
          ? 0
          : Array.isArray(f.stops)
            ? f.stops.length
            : 1;
        const id = `${f.flight_code}_${this.name}`;
        return {
          id,
          provider: this.name,
          airline: { name: f.airline, code: f.flight_code.slice(0, 2) },
          flight_number: f.flight_code,
          departure: {
            airport: f.from_airport,
            city: undefined,
            datetime: depIso,
            timestamp: toEpochSeconds(depIso),
          },
          arrival: {
            airport: f.to_airport,
            city: undefined,
            datetime: arrIso,
            timestamp: toEpochSeconds(arrIso),
          },
          duration: {
            total_minutes: totalMin,
            formatted: formatDuration(totalMin),
          },
          stops,
          price: { amount: f.price_idr ?? 0, currency: 'IDR' },
          available_seats: f.seats ?? null,
          cabin_class: f.cabin_class ?? req.cabinClass ?? 'economy',
          aircraft: null,
          amenities: [],
          baggage: parseBaggageNote(f.baggage_note),
        } as UnifiedFlight;
      })
      .filter(
        (f: UnifiedFlight) => f.arrival.timestamp > f.departure.timestamp,
      );

    return flights;
  }
}

function parseBaggageNote(note?: string): {
  carry_on: string | null;
  checked: string | null;
} {
  if (!note) return { carry_on: null, checked: null };
  const parts = note.split(',').map((s) => s.trim());
  const carry = parts[0] || null;
  const checked = parts[1] || null;
  return { carry_on: carry, checked };
}
