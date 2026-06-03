import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { Transform } from 'class-transformer';
import { VIDEOGAME_SLUGS } from '../../panda-score/videogame.constants';

export class ListMatchesQueryDto {
  @ApiProperty({
    description: 'PandaScore videogame slug',
    example: 'valorant',
    enum: VIDEOGAME_SLUGS,
  })
  @IsString()
  videogame: string;

  @ApiPropertyOptional({
    description: 'Include matches that are not bettable (finished, etc.)',
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includeNonBettable?: boolean;
}
