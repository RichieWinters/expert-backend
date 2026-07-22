import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Res,
  UseGuards,
  Request,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { BetService } from './bet.service';
import { BookBetDto } from './dto/book-bet.dto';
import { ListBetsQueryDto } from './dto/list-bets.query.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('bets')
@Controller('bets')
export class BetController {
  constructor(private betService: BetService) {}

  @Get('history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Bet history for current user (no Panda calls)' })
  @ApiResponse({
    status: 200,
    description: 'History cards for the History screen',
  })
  async getHistory(@Request() req: { user: { id: number } }) {
    return this.betService.findUserBets(req.user.id);
  }

  @Post('book')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Book a bet (match status verified live with PandaScore)',
  })
  @ApiResponse({ status: 201, description: 'Bet booked' })
  @ApiResponse({
    status: 400,
    description:
      'Invalid team, insufficient balance, or match not open for betting',
  })
  @ApiResponse({
    status: 404,
    description: ' Match not found or not supported',
  })
  async bookBet(
    @Request() req: { user: { id: number } },
    @Body() bookBetDto: BookBetDto,
  ) {
    return this.betService.book(req.user.id, bookBetDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({
    summary: '[Admin] Get all bets (paginated, sortable, filterable)',
  })
  @ApiResponse({
    status: 200,
    description:
      'Paginated bets with eager-loaded user relation. Total count is ' +
      'returned both as an X-Total-Count header (react-admin convention) ' +
      'and in the response body.',
  })
  async getAllBets(
    @Query() query: ListBetsQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { data, total } = await this.betService.findAll(query);
    res.setHeader('X-Total-Count', total.toString());
    return { data, total };
  }
}
