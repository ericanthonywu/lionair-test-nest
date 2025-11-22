import { UnifiedFlight } from '../dto/search.dto';

export function computeBestValueScore(
  flights: UnifiedFlight[],
  weights = { price: 0.6, duration: 0.3, stops: 0.1 },
): UnifiedFlight[] {
  if (flights.length === 0) return flights;
  const prices = flights.map((f) => f.price.amount);
  const durations = flights.map((f) => f.duration.total_minutes);
  const maxPrice = Math.max(...prices);
  const minPrice = Math.min(...prices);
  const maxDur = Math.max(...durations);
  const minDur = Math.min(...durations);

  const norm = (val: number, min: number, max: number) =>
    max === min ? 0 : (val - min) / (max - min);

  return flights.map((f) => {
    const p = norm(f.price.amount, minPrice, maxPrice);
    const d = norm(f.duration.total_minutes, minDur, maxDur);
    const s = f.stops > 2 ? 1 : f.stops / 2; // 0 (direct) .. 1 (>=2 stops)
    f._score = weights.price * p + weights.duration * d + weights.stops * s;
    return f;
  });
}
