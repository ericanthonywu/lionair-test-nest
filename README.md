# Flight Search & Aggregation System (NestJS)

## Overview

This service aggregates flight data from multiple mocked airline providers, normalizes different response formats, applies filters and sorting, compares prices, and returns unified, optimized results.

## Key features
- Providers simulated with real-world nuances: varied formats, different speeds, and occasional failures
- Parallel aggregation with per-provider timeouts
- Normalization into a unified schema (see Example response)
- Filtering (price range, stops, time windows, airlines, duration)
- Sorting (price, duration, departure, arrival, best value)
- Best-value scoring (price + convenience)
- Basic validation (arrival after departure)
- Redis-backed caching with TTL

## Tech stack
- Node.js, TypeScript, NestJS

## Project setup
```bash
npm install
```

## Run the app
```bash
# development
npm run start

# watch mode
npm run start:dev

# production mode
npm run build && npm run start:prod
```

## API
- POST /search

Request body
```json
{
  "origin": "CGK",
  "destination": "DPS",
  "departureDate": "2025-12-15",
  "returnDate": null,
  "passengers": 1,
  "cabinClass": "economy",
  "filters": {
    "priceMin": 500000,
    "priceMax": 1500000,
    "maxStops": 1,
    "airlines": ["QZ", "Lion"],
    "departureTimeRange": "06:00-12:00",
    "arrivalTimeRange": "10:00-20:00",
    "maxDurationMinutes": 300
  },
  "sortBy": "best_value",
  "sortOrder": "asc"
}
```

## Notes
- `departureDate` is required (YYYY-MM-DD).
- Time windows (`departureTimeRange`/`arrivalTimeRange`) are local to origin/destination respectively. Providers include timezone hints that are normalized to ISO offsets.
- Supported `sortBy`: `price`, `duration`, `departure`, `arrival`, `best_value`.

## Example success response (truncated)
```json
{
  "search_criteria": {
    "origin": "CGK",
    "destination": "DPS",
    "departure_date": "2025-12-15",
    "passengers": 1,
    "cabin_class": "economy"
  },
  "metadata": {
    "total_results": 15,
    "providers_queried": 4,
    "providers_succeeded": 4,
    "providers_failed": 0,
    "search_time_ms": 285,
    "cache_hit": false
  },
  "flights": [
    {
      "id": "QZ7250_AirAsia",
      "provider": "AirAsia",
      "airline": { "name": "AirAsia", "code": "QZ" },
      "flight_number": "QZ7250",
      "departure": {
        "airport": "CGK",
        "city": "Jakarta",
        "datetime": "2025-12-15T15:15:00+07:00",
        "timestamp": 1734246900
      },
      "arrival": {
        "airport": "DPS",
        "city": "Denpasar",
        "datetime": "2025-12-15T20:35:00+08:00",
        "timestamp": 1734267300
      },
      "duration": { "total_minutes": 260, "formatted": "4h 20m" },
      "stops": 1,
      "price": { "amount": 485000, "currency": "IDR" },
      "available_seats": 88,
      "cabin_class": "economy",
      "aircraft": null,
      "amenities": [],
      "baggage": { "carry_on": "Cabin baggage only", "checked": "Additional fee" }
    }
  ]
}
```

## Design choices
- Separation of concerns
  - Providers: `src/search/providers/*` simulate 4 airlines, load JSON mocks, and normalize each provider’s unique format into the unified schema.
  - Aggregation: `SearchService` runs providers in parallel with per-provider timeouts, merges, deduplicates (same flight key keeps lowest price), filters, sorts, and ranks.
  - Utilities: time parsing/normalization, scoring, currency, delays, and mock file loader.
- Provider behavior simulation
  - Garuda Indonesia: fast (50–100 ms)
  - Lion Air: medium (100–200 ms)
  - Batik Air: slower (200–400 ms)
  - AirAsia: fast but 90% success; one retry with backoff implemented
- Timezones & formats
  - Handles ISO with/without colon (e.g., `+0700` → `+07:00`) and named zones (e.g., `Asia/Jakarta` → `+07:00`).
  - Basic validation ensures arrival is after departure.
- Caching
  - Redis-backed cache keyed by core search criteria, 60s TTL (configurable). `metadata.cache_hit` indicates cache usage.
- Best value scoring
  - Weighted score: price (0.6), duration (0.3), stops (0.1). Lower is better. Used when sorting by `best_value`.

## Mock data
- Stored in `src/mock/*.json` and copied into the build output (see `nest-cli.json` assets). No external HTTP.

## Development tips
- Start the server: `npm run start:dev`
- Test quickly with curl:
```bash
curl -s localhost:3000/search \
  -H 'content-type: application/json' \
  -d '{
    "origin":"CGK",
    "destination":"DPS",
    "departureDate":"2025-12-15",
    "passengers":1,
    "cabinClass":"economy",
    "sortBy":"best_value",
    "sortOrder":"asc"
  }' | jq .metadata
```

## Assumptions & limitations
- Only one-way searches demonstrated; `returnDate` is accepted and echoed but not used to build round-trips.
- If Redis is not reachable at startup/runtime, the app gracefully disables caching (search still works without cache).
- No persistent store or external HTTP calls, as per requirements.

## Configuration (or see env.example files)
### Setup manually
- Install Redis (e.g., `brew install redis`)
- Start Redis: `redis-server`

### Setup using docker compose
- `docker-compose up -d` to start Redis on docker (make sure port 6379 is available and docker is running)
- `docker-compose logs -f` to see logs
### Environment variables
- Redis connection can be set via environment variables:
  - `REDIS_URL` (e.g., `redis://:password@localhost:6379/0`)
  - or `REDIS_HOST` (default `127.0.0.1`), `REDIS_PORT` (default `6379`), `REDIS_PASSWORD` (optional)
  - `PORT` for the HTTP server (default `3000`)
  - `REDIS_CONNECT_TIMEOUT_MS` (default `300`) caps initial connect time
  - `REDIS_GET_TIMEOUT_MS` (default `75`) per-command timeout for cache reads
  - `REDIS_SET_TIMEOUT_MS` (default `100`) per-command timeout for cache writes
  - `CACHE_TTL_MS` (default `60000`) cache duration
  - `PROVIDER_TIMEOUT_MS` (default `800`) per-provider query timeout

## Performance notes
- Cache is strictly non-blocking: if Redis is unavailable, cache calls fail fast and the search proceeds without delay.
- Provider calls run in parallel and are bounded by `PROVIDER_TIMEOUT_MS` to avoid tail latency.
