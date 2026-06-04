import { IsString, IsNumber, IsPositive } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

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
    description: 'Picked team name (must equal teamA or teamB)',
    example: 'Entropixq',
  })
  @IsString()
  team: string;
}
