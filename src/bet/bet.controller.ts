import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { BetService } from './bet.service';
import { BookBetDto } from './dto/book-bet.dto';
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
  @ApiOperation({ summary: '[Admin] Get all bets' })
  async getAllBets() {
    return this.betService.findAll();
  }
}
