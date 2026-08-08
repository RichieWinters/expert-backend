import {
  IsString,
  IsNumber,
  IsPositive,
  IsOptional,
  MaxLength,
} from 'class-validator';
import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';

export class BookBetDto {
  @ApiProperty({ description: 'PandaScore match id', example: 1246497 })
  @IsNumber()
  @IsPositive()
  pandaMatchId: number;

  @ApiProperty({ example: 20 })
  @IsNumber()
  @IsPositive()
  amount: number;

  @ApiProperty({
    description:
      'Picked team name (must equal teamA or teamB); server resolves PandaScore teamId',
    example: 'Entropixq',
  })
  @IsString()
  team: string;

  @ApiPropertyOptional({
    description:
      'Client-generated key (e.g. UUID) identifying this booking attempt. ' +
      'Retrying the same booking (e.g. after a timeout) with the same key ' +
      'returns the original bet instead of creating a duplicate.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  idempotencyKey?: string;
}
