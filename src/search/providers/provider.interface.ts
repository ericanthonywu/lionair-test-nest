import { SearchRequestDto, UnifiedFlight } from '../dto/search.dto';

export interface Provider {
  name: string;
  search(req: SearchRequestDto): Promise<UnifiedFlight[]>;
}
