import { IsString, MinLength, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class OnboardingDto {
  @ApiProperty({
    example: 'Michael',
    description: 'Display name chosen during onboarding',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  name: string;
}
