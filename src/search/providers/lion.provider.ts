import { Provider } from './provider.interface';
import { SearchRequestDto, UnifiedFlight } from '../dto/search.dto';
import { loadMockJson } from '../utils/mock';
import {
  timezoneToOffset,
  withOffset,
  toEpochSeconds,
  minutesBetween,
  formatDuration,
} from '../utils/time';
import { randomDelay } from '../utils/sleep';

export class LionProvider implements Provider {
  name = 'Lion Air';

  async search(req: SearchRequestDto): Promise<UnifiedFlight[]> {
    await randomDelay(100, 200);
    const data = loadMockJson('lion_air_search_response.json');
    if (!data?.success || !data.data?.available_flights) return [];
    const depDate = req.departureDate;

    const flights: UnifiedFlight[] = data.data.available_flights
      .filter(
        (f: any) =>
          f.route?.from?.code === req.origin &&
          f.route?.to?.code === req.destination,
      )
      .filter((f: any) =>
        (f.schedule?.departure as string)?.startsWith(depDate),
      )
      .map((f: any) => {
        const depOffset =
          timezoneToOffset(f.schedule?.departure_timezone) || '+00:00';
        const arrOffset =
          timezoneToOffset(f.schedule?.arrival_timezone) || '+00:00';
        const depIso = withOffset(f.schedule?.departure, depOffset);
        const arrIso = withOffset(f.schedule?.arrival, arrOffset);
        const totalMin = f.flight_time ?? minutesBetween(depIso, arrIso);
        const stops = f.is_direct ? 0 : (f.stop_count ?? 1);
        const id = `${f.id}_${this.name.replace(/\s/g, '')}`;
        return {
          id,
          provider: this.name,
          airline: {
            name: f.carrier?.name || 'Lion Air',
            code: f.carrier?.iata || 'JT',
          },
          flight_number: f.id,
          departure: {
            airport: f.route?.from?.code,
            city: f.route?.from?.city,
            datetime: depIso,
            timestamp: toEpochSeconds(depIso),
          },
          arrival: {
            airport: f.route?.to?.code,
            city: f.route?.to?.city,
            datetime: arrIso,
            timestamp: toEpochSeconds(arrIso),
          },
          duration: {
            total_minutes: totalMin,
            formatted: formatDuration(totalMin),
          },
          stops,
          price: {
            amount: f.pricing?.total ?? 0,
            currency: f.pricing?.currency || 'IDR',
          },
          available_seats: f.seats_left ?? null,
          cabin_class: (f.pricing?.fare_type || 'ECONOMY').toLowerCase(),
          aircraft: f.plane_type ?? null,
          amenities: buildAmenities(f.services),
          baggage: {
            carry_on: f.services?.baggage_allowance?.cabin ?? null,
            checked: f.services?.baggage_allowance?.hold ?? null,
          },
        } as UnifiedFlight;
      })
      .filter(
        (f: UnifiedFlight) => f.arrival.timestamp > f.departure.timestamp,
      );

    return flights;
  }
}

function buildAmenities(services: any): string[] {
  const list: string[] = [];
  if (!services) return list;
  if (services.wifi_available) list.push('wifi');
  if (services.meals_included) list.push('meal');
  return list;
}
