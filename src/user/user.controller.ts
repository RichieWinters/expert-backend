import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Request,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { env } from '../config/env';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users.query.dto';
import { OnboardingDto } from './dto/onboarding.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { UserService } from './user.service';

@ApiTags('users')
@Controller('users')
export class UserController {
  constructor(private userService: UserService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user profile' })
  @ApiResponse({
    status: 200,
    description: 'Returns profile with balance and avatar',
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async getMe(@Request() req: { user: { id: number } }) {
    return this.userService.getMyProfile(req.user.id);
  }

  @Get('leaderboard')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get top users ranked by balance' })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Max users to return (default 10, max 100)',
    example: 10,
  })
  @ApiResponse({
    status: 200,
    description: 'Returns users sorted by balance descending',
  })
  async getLeaderboard(@Query('limit') limit?: string) {
    const parsed = limit ? Math.min(parseInt(limit, 10) || 50, 100) : 50;
    return this.userService.getLeaderboard(parsed);
  }

  @Post('replenish')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: `Claim free coins (+${env.FREE_COIN_AMOUNT}, ${env.FREE_COIN_COOLDOWN_SECONDS}s cooldown)`,
  })
  @ApiResponse({
    status: 200,
    description: 'Returns updated user with new balance',
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({
    status: 429,
    description: 'Cooldown active — wait before claiming again',
  })
  async replenish(@Request() req: { user: { id: number } }) {
    return this.userService.replenish(req.user.id);
  }

  @Patch('me/onboarding')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Complete onboarding — sets display name and marks onboarding done',
  })
  @ApiResponse({
    status: 200,
    description: 'Onboarding complete, returns updated profile',
  })
  async completeOnboarding(
    @Request() req: { user: { id: number } },
    @Body() onboardingDto: OnboardingDto,
  ) {
    return this.userService.completeOnboarding(req.user.id, onboardingDto.name);
  }

  @Patch('me/settings')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Update theme and/or language preference',
  })
  @ApiResponse({
    status: 200,
    description: 'Settings updated, returns updated profile',
  })
  async updateSettings(
    @Request() req: { user: { id: number } },
    @Body() updateSettingsDto: UpdateSettingsDto,
  ) {
    return this.userService.updateSettings(req.user.id, updateSettingsDto);
  }

  @Post('me/avatar')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const allowed = ['image/jpeg', 'image/png', 'image/webp'];
        if (allowed.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(
            new BadRequestException(
              'Only JPEG, PNG, and WebP images are accepted',
            ),
            false,
          );
        }
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Upload avatar image (uploaded to Cloudinary)' })
  @ApiResponse({
    status: 200,
    description: 'Avatar uploaded, returns updated profile',
  })
  @ApiResponse({ status: 400, description: 'Missing or invalid file' })
  async uploadAvatar(
    @Request() req: { user: { id: number } },
    @UploadedFile() file: { buffer: Buffer; mimetype: string } | undefined,
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }
    return this.userService.uploadAvatar(
      req.user.id,
      file.buffer,
      file.mimetype,
    );
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({
    summary: '[Admin] Get all users (paginated, sortable, filterable)',
  })
  @ApiResponse({
    status: 200,
    description:
      'Paginated users. Total count is returned both as an X-Total-Count ' +
      'header (react-admin convention) and in the response body.',
  })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin only' })
  async getAllUsers(
    @Query() query: ListUsersQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { data, total } = await this.userService.findAll(query);
    res.setHeader('X-Total-Count', total.toString());
    return { data, total };
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: '[Admin] Create a new user' })
  @ApiResponse({ status: 201, description: 'User created successfully' })
  async createUser(@Body() createUserDto: CreateUserDto) {
    return this.userService.create(createUserDto);
  }

  @Patch(':id/ban')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiOperation({ summary: '[Admin] Ban a user' })
  async banUser(@Param('id') id: string) {
    return this.userService.banUser(+id);
  }

  @Patch(':id/unban')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiOperation({ summary: '[Admin] Unban a user' })
  async unbanUser(@Param('id') id: string) {
    return this.userService.unbanUser(+id);
  }
}
