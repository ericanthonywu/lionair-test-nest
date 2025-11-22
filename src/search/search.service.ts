import { Injectable, Logger } from '@nestjs/common';
import {
  SearchRequestDto,
  SearchResponseDto,
  UnifiedFlight,
} from './dto/search.dto';
import { AirAsiaProvider } from './providers/airasia.provider';
import { GarudaProvider } from './providers/garuda.provider';
import { LionProvider } from './providers/lion.provider';
import { BatikProvider } from './providers/batik.provider';
import { computeBestValueScore } from './utils/score';
import { parseTimeRange, timeOfDayMinutes } from './utils/time';
import { redisGet, redisSetEx } from './utils/redis';
import { createHash } from 'node:crypto';

type CachedPayload = {
  flights: UnifiedFlight[];
  providersMeta: { queried: number; succeeded: number; failed: number };
};

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);
  private readonly providers = [
    new GarudaProvider(),
    new LionProvider(),
    new BatikProvider(),
    new AirAsiaProvider(),
  ];
  private readonly ttlMs = 60_000; // 1 minute cache TTL
  private readonly providerTimeoutMs = 1_500; // per-provider timeout

  async search(req: SearchRequestDto): Promise<SearchResponseDto> {
    const started = Date.now();
    const passengers = req.passengers ?? 1;
    const cabinClass = req.cabinClass ?? 'economy';
    const sortBy = req.sortBy ?? 'best_value';
    const sortOrder = req.sortOrder ?? 'asc';

    const searchKey = this.buildCacheKey({ ...req, passengers, cabinClass });
    const cached = await this.getCache(searchKey);
    let cache_hit = false;
    let aggregated: UnifiedFlight[];
    let providers_queried = 0;
    let providers_succeeded = 0;
    let providers_failed = 0;

    if (cached) {
      cache_hit = true;
      aggregated = cached.flights.map((f) => ({ ...f }));
      ({
        queried: providers_queried,
        succeeded: providers_succeeded,
        failed: providers_failed,
      } = cached.providersMeta);
    } else {
      const { flights, meta } = await this.fetchFromProviders(req);
      aggregated = flights;
      providers_queried = meta.queried;
      providers_succeeded = meta.succeeded;
      providers_failed = meta.failed;
      await this.setCache(searchKey, aggregated, meta);
    }

    // Deduplicate and choose best price for same flight key
    const deduped = this.deduplicate(aggregated);

    // Apply filters
    const filtered = this.applyFilters(deduped, req);

    // Compute best value scores if needed
    if (sortBy === 'best_value') {
      computeBestValueScore(filtered);
    }

    // Sort
    const sorted = this.sortFlights(filtered, sortBy, sortOrder);

    const search_time_ms = Date.now() - started;
    return {
      search_criteria: {
        origin: req.origin,
        destination: req.destination,
        departure_date: req.departureDate,
        return_date: req.returnDate ?? null,
        passengers,
        cabin_class: cabinClass,
      },
      metadata: {
        total_results: sorted.length,
        providers_queried,
        providers_succeeded,
        providers_failed,
        search_time_ms,
        cache_hit,
      },
      flights: sorted,
    };
  }

  private buildCacheKey(req: Partial<SearchRequestDto>): string {
    // Cache only by the core search criteria (exclude filters and sorting)
    const key = {
      origin: req.origin,
      destination: req.destination,
      departureDate: req.departureDate,
      returnDate: req.returnDate ?? null,
      passengers: req.passengers ?? 1,
      cabinClass: req.cabinClass ?? 'economy',
    };
    const raw = JSON.stringify(key);
    const hash = createHash('sha1').update(raw).digest('hex');
    return `search:${hash}`;
  }

  private async getCache(key: string): Promise<CachedPayload | null> {
    try {
      const raw = await redisGet(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CachedPayload | undefined;
      if (!parsed || !Array.isArray(parsed.flights)) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  private async setCache(
    key: string,
    flights: UnifiedFlight[],
    providersMeta: { queried: number; succeeded: number; failed: number },
  ) {
    try {
      const payload: CachedPayload = {
        flights: flights.map((f) => ({ ...f })),
        providersMeta,
      };
      const ttlSeconds = Math.max(1, Math.ceil(this.ttlMs / 1000));
      await redisSetEx(key, ttlSeconds, JSON.stringify(payload));
    } catch {
      // ignore cache set errors
    }
  }

  private async fetchFromProviders(req: SearchRequestDto): Promise<{
    flights: UnifiedFlight[];
    meta: { queried: number; succeeded: number; failed: number };
  }> {
    const queried = this.providers.length;
    const tasks = this.providers.map((p) =>
      this.withTimeout(p.search(req), this.providerTimeoutMs).then(
        (flights) => ({ ok: true as const, flights }),
        (err) => {
          this.logger.warn(`Provider ${p.name} failed: ${err?.message || err}`);
          return { ok: false as const, flights: [] as UnifiedFlight[] };
        },
      ),
    );
    const results = await Promise.all(tasks);
    const flights = results.flatMap((r) => r.flights);
    const succeeded = results.filter((r) => r.ok).length;
    const failed = queried - succeeded;
    return { flights, meta: { queried, succeeded, failed } };
  }

  private withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: NodeJS.Timeout;
    return new Promise<T>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), ms);
      promise
        .then((v) => resolve(v))
        .catch((e) => reject(e instanceof Error ? e : new Error(String(e))))
        .finally(() => clearTimeout(timer));
    });
  }

  private deduplicate(flights: UnifiedFlight[]): UnifiedFlight[] {
    const map = new Map<string, UnifiedFlight>();
    for (const f of flights) {
      const key = `${f.airline.code}_${f.flight_number}_${f.departure.timestamp}_${f.arrival.timestamp}`;
      const existing = map.get(key);
      if (!existing || f.price.amount < existing.price.amount) {
        map.set(key, f);
      }
    }
    return Array.from(map.values());
  }

  private applyFilters(
    flights: UnifiedFlight[],
    req: SearchRequestDto,
  ): UnifiedFlight[] {
    const filters = req.filters || {};
    const depRange = parseTimeRange(filters.departureTimeRange);
    const arrRange = parseTimeRange(filters.arrivalTimeRange);
    const airlinesList = (filters.airlines || []).map((s) => s.toLowerCase());

    return flights.filter((f) => {
      if (filters.priceMin != null && f.price.amount < filters.priceMin)
        return false;
      if (filters.priceMax != null && f.price.amount > filters.priceMax)
        return false;
      if (filters.maxStops != null && f.stops > filters.maxStops) return false;
      if (
        filters.maxDurationMinutes != null &&
        f.duration.total_minutes > filters.maxDurationMinutes
      )
        return false;
      if (airlinesList.length) {
        const code = (f.airline.code || '').toLowerCase();
        const name = (f.airline.name || '').toLowerCase();
        const match = airlinesList.some((a) => a === code || name.includes(a));
        if (!match) return false;
      }
      if (depRange) {
        const t = timeOfDayMinutes(f.departure.datetime);
        if (t < depRange.start || t > depRange.end) return false;
      }
      if (arrRange) {
        const t = timeOfDayMinutes(f.arrival.datetime);
        if (t < arrRange.start || t > arrRange.end) return false;
      }
      return true;
    });
  }

  private sortFlights(
    flights: UnifiedFlight[],
    sortBy: string,
    sortOrder: 'asc' | 'desc',
  ): UnifiedFlight[] {
    const dir = sortOrder === 'desc' ? -1 : 1;
    const arr = [...flights];
    arr.sort((a, b) => {
      let av = 0;
      let bv = 0;
      switch (sortBy) {
        case 'price':
          av = a.price.amount;
          bv = b.price.amount;
          break;
        case 'duration':
          av = a.duration.total_minutes;
          bv = b.duration.total_minutes;
          break;
        case 'departure':
          av = a.departure.timestamp;
          bv = b.departure.timestamp;
          break;
        case 'arrival':
          av = a.arrival.timestamp;
          bv = b.arrival.timestamp;
          break;
        case 'best_value':
        default:
          av = a._score ?? 0;
          bv = b._score ?? 0;
          break;
      }
      if (av === bv) return 0;
      return av < bv ? -1 * dir : 1 * dir;
    });
    return arr;
  }
}
