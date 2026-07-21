import {
  Controller,
  Post,
  Body,
  HttpStatus,
  HttpCode,
  UseGuards,
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { RequestOtpDto } from './dto/request-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { ClientType } from './enums/client-type.enum';

@ApiTags('auth')
@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('otp/send')
  @HttpCode(HttpStatus.OK)
  @Throttle({ short: { ttl: 60_000, limit: 3 } })
  @ApiOperation({ summary: 'Send a one-time login code to email' })
  @ApiResponse({
    status: 200,
    description: 'OTP sent (same response if email unknown)',
  })
  @ApiResponse({ status: 429, description: 'Too many requests' })
  async requestOtp(@Body() dto: RequestOtpDto) {
    return this.authService.requestOtp(dto);
  }

  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @Throttle({ short: { ttl: 60_000, limit: 5 } })
  @ApiOperation({
    summary: 'Verify OTP and sign in (pass name on first sign-up)',
  })
  @ApiResponse({ status: 200, description: 'Returns JWT and user' })
  @ApiResponse({ status: 401, description: 'Invalid or expired code' })
  @ApiResponse({ status: 400, description: 'Name required for new accounts' })
  @ApiResponse({ status: 429, description: 'Too many requests' })
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Log out current session (client or admin, based on JWT)',
  })
  @ApiResponse({ status: 200, description: 'Session invalidated' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async logout(@Req() req: { user: { id: number; clientType: ClientType } }) {
    return this.authService.logout(req.user.id, req.user.clientType);
  }
}
