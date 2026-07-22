import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { BetResult } from '../../../generated/prisma/client';

export type SortOrder = 'ASC' | 'DESC';

export const BET_STATUS_DB_KEY = 'result' as const;

export const toBetDbField = (field: string) =>
  field === 'status' ? BET_STATUS_DB_KEY : field;

export const BET_SORT_FIELDS = [
  'id',
  'createdAt',
  'updatedAt',
  'scheduledAt',
  'amount',
  'payout',
  'status',
  'userId',
  'pandaMatchId',
] as const;

export type BetSortField = (typeof BET_SORT_FIELDS)[number];

export class ListBetsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 1000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  @Max(1000)
  perPage?: number = 20;

  @ApiPropertyOptional({ enum: BET_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(BET_SORT_FIELDS)
  sortField?: BetSortField = 'createdAt';

  @ApiPropertyOptional({ enum: ['ASC', 'DESC'], default: 'DESC' })
  @IsOptional()
  @IsIn(['ASC', 'DESC'])
  sortOrder?: SortOrder = 'DESC';

  @ApiPropertyOptional({ enum: BetResult })
  @IsOptional()
  @IsEnum(BetResult)
  status?: BetResult;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId?: number;

  @ApiPropertyOptional({ description: 'PandaScore match id' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pandaMatchId?: number;

  @ApiPropertyOptional({
    description: 'Only bets created on/after this ISO date',
    example: '2026-07-01T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  createdFrom?: string;

  @ApiPropertyOptional({
    description: 'Only bets created on/before this ISO date',
    example: '2026-07-31T23:59:59.999Z',
  })
  @IsOptional()
  @IsDateString()
  createdTo?: string;
}
