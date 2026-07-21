import { IsEmail, IsEnum, IsString, Length, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ClientType } from '../enums/client-type.enum';

export class VerifyOtpDto {
  @ApiProperty({ example: 'michael@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: '4829', description: '4-digit code from email' })
  @IsString()
  @Length(4, 4)
  @Matches(/^\d{4}$/)
  code: string;

  @ApiProperty({
    enum: ClientType,
    example: ClientType.CLIENT,
    description: 'CLIENT for expert-native; ADMIN for expert-admin dashboard',
  })
  @IsEnum(ClientType)
  clientType: ClientType;
}
