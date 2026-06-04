import { IsEmail, IsString, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyOtpDto {
  @ApiProperty({ example: 'michael@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: '482913', description: '6-digit code from email' })
  @IsString()
  @Length(6, 6)
  code: string;
}
