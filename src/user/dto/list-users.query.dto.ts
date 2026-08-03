import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Role } from '../../../generated/prisma/client';

export type SortOrder = 'ASC' | 'DESC';

export const USER_SORT_FIELDS = [
  'id',
  'name',
  'email',
  'role',
  'balance',
  'isBanned',
  'createdAt',
  'updatedAt',
] as const;

export type UserSortField = (typeof USER_SORT_FIELDS)[number];

export class ListUsersQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 1000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  @Max(1000)
  perPage?: number = 20;

  @ApiPropertyOptional({ enum: USER_SORT_FIELDS, default: 'createdAt' })
  @IsOptional()
  @IsIn(USER_SORT_FIELDS)
  sortField?: UserSortField = 'createdAt';

  @ApiPropertyOptional({ enum: ['ASC', 'DESC'], default: 'DESC' })
  @IsOptional()
  @IsIn(['ASC', 'DESC'])
  sortOrder?: SortOrder = 'DESC';

  @ApiPropertyOptional({
    description: 'Case-insensitive contains filter on name and email',
  })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: Role })
  @IsOptional()
  @IsEnum(Role)
  role?: Role;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    return value === 'true' || value === true;
  })
  @IsBoolean()
  isBanned?: boolean;

  @ApiPropertyOptional({
    description:
      'Comma-separated user ids (react-admin getMany), e.g. ids=1,2,3',
    example: '1,2,3',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null || value === '') return undefined;
    const raw = Array.isArray(value)
      ? value
      : typeof value === 'string' || typeof value === 'number'
        ? String(value).split(',')
        : [];
    return raw
      .map((v) => {
        if (typeof v === 'number') return v;
        if (typeof v === 'string') return parseInt(v.trim(), 10);
        return NaN;
      })
      .filter((n) => !Number.isNaN(n));
  })
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  ids?: number[];
}
