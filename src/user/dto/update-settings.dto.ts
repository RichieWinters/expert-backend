import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import {
  LanguagePreference,
  ThemePreference,
} from '../../../generated/prisma/client';

export class UpdateSettingsDto {
  @ApiPropertyOptional({
    enum: ThemePreference,
    example: ThemePreference.SYSTEM,
    description: 'Preferred color theme',
  })
  @IsOptional()
  @IsIn(Object.values(ThemePreference))
  theme?: ThemePreference;

  @ApiPropertyOptional({
    enum: LanguagePreference,
    example: LanguagePreference.EN,
    description: 'Preferred app language',
  })
  @IsOptional()
  @IsIn(Object.values(LanguagePreference))
  language?: LanguagePreference;
}
