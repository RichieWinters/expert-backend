import {
  IsString,
  IsNumber,
  IsOptional,
  IsPositive,
  IsEmail,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateUserDto {
  // creation of a new user by ADMIN
  @ApiProperty({ example: 'Michael' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 1000, default: 1000 })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  balance?: number;

  @ApiProperty({ example: 'michael@example.com' })
  @IsEmail()
  email: string;
}
