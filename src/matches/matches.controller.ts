import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ListMatchesQueryDto } from './dto/list-matches.query.dto';
import { MatchesService } from './matches.service';

@ApiTags('matches')
@Controller('matches')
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
  listMatches(@Query() query: ListMatchesQueryDto) {
    return this.matchesService.listSchedule(
      query.videogame,
      query.includeNonBettable,
    );
  }

  @Get(':pandaMatchId')
  @ApiOperation({ summary: 'Single match by PandaScore id' })
  @ApiResponse({ status: 404, description: 'Match not found' })
  getMatch(@Param('pandaMatchId', ParseIntPipe) pandaMatchId: number) {
    return this.matchesService.getById(pandaMatchId);
  }
}
