import { IsEmail, IsString, Length, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyOtpDto {
  @ApiProperty({ example: 'michael@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: '4829', description: '4-digit code from email' })
  @IsString()
  @Length(4, 4)
  @Matches(/^\d{4}$/)
  code: string;
}
