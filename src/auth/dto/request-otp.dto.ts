import { IsEmail, IsIn, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { LanguagePreference } from '../../../generated/prisma/client';
import { parseOtpLanguage } from '../otp-language';

export class RequestOtpDto {
  @ApiProperty({ example: 'michael@example.com' })
  @IsEmail()
  email: string;

  @ApiPropertyOptional({
    enum: LanguagePreference,
    example: LanguagePreference.EN,
    description:
      'UI language for the OTP email (EN, RU, AR). Defaults to EN if missing or invalid.',
  })
  @IsOptional()
  @Transform(({ value }) => parseOtpLanguage(value))
  @IsIn(Object.values(LanguagePreference))
  language?: LanguagePreference;
}
