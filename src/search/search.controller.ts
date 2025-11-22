import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { SearchService } from './search.service';
import type { SearchRequestDto, SearchResponseDto } from './dto/search.dto';

@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async search(@Body() body: SearchRequestDto): Promise<SearchResponseDto> {
    return this.searchService.search(body);
  }
}
