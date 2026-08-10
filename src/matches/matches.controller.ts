import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ListMatchesQueryDto } from './dto/list-matches.query.dto';
import { MatchesService } from './matches.service';

@ApiTags('matches')
@Controller('matches')
@Throttle({ short: { ttl: 60_000, limit: 60 } })
export class MatchesController {
  constructor(private readonly matchesService: MatchesService) {}

  @Get('videogames')
  @ApiOperation({ summary: 'Supported videogames for match schedule' })
  listVideogames() {
    return this.matchesService.listVideogames();
  }

  @Get()
  @ApiOperation({
    summary: 'Upcoming + running matches for a videogame',
  })
  @ApiResponse({ status: 200, description: 'Bettable schedule by default' })
  @ApiResponse({ status: 429, description: 'Too many requests' })
  listMatches(@Query() query: ListMatchesQueryDto) {
    return this.matchesService.listSchedule(
      query.videogame,
      query.includeNonBettable,
    );
  }

  @Get(':pandaMatchId')
  @ApiOperation({ summary: 'Single match by PandaScore id' })
  @ApiResponse({ status: 404, description: 'Match not found' })
  @ApiResponse({ status: 429, description: 'Too many requests' })
  getMatch(@Param('pandaMatchId', ParseIntPipe) pandaMatchId: number) {
    return this.matchesService.getById(pandaMatchId);
  }
}
