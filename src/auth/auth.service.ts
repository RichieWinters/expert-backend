import { randomInt, createHmac } from 'crypto';
import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { RequestOtpDto } from './dto/request-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ClientType } from './enums/client-type.enum';
import { LanguagePreference, Role } from '../../generated/prisma/client';
import { getOtpPepper, MAX_OTP_ATTEMPTS, OTP_TTL_MS } from './otp.constants';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private emailService: EmailService,
  ) {}

  async requestOtp({ email, language }: RequestOtpDto) {
    const normalizedEmail = email.trim().toLowerCase();
    const code = this.generateCode();
    const codeHash = this.hashCode(code);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    const locale = await this.resolveOtpLanguage(normalizedEmail, language);

    await this.prisma.emailOtp.deleteMany({
      where: { email: normalizedEmail },
    });

    await this.prisma.emailOtp.create({
      data: { email: normalizedEmail, codeHash, expiresAt },
    });

    await this.emailService.sendLoginCode(normalizedEmail, code, locale);

    return { message: 'If this email is valid, a code has been sent.' };
  }

  async verifyOtp({ email, code, clientType }: VerifyOtpDto) {
    const normalizedEmail = email.trim().toLowerCase();
    const codeHash = this.hashCode(code);
    const now = new Date();

    const { count } = await this.prisma.emailOtp.deleteMany({
      where: {
        email: normalizedEmail,
        codeHash,
        expiresAt: { gt: now },
        attempts: { lt: MAX_OTP_ATTEMPTS },
      },
    });

    if (count === 0) {
      await this.recordFailedOtpAttempt(normalizedEmail, now);
      throw new UnauthorizedException('Invalid or expired code');
    }

    let isNewUser = false;
    let user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      isNewUser = true;
      user = await this.prisma.user.create({
        data: { email: normalizedEmail },
      });
    }

    if (user.isBanned) {
      throw new UnauthorizedException('Account is banned');
    }

    if (clientType === ClientType.ADMIN && user.role !== Role.ADMIN) {
      throw new ForbiddenException('Admin access required');
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: this.versionIncrementData(clientType),
    });

    const tokenVersion = this.getTokenVersion(updatedUser, clientType);
    const token = this.generateToken(
      updatedUser.id,
      updatedUser.email,
      updatedUser.role,
      clientType,
      tokenVersion,
    );

    return {
      isNewUser,
      onboardingCompleted: updatedUser.onboardingCompleted,
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
      },
      token,
    };
  }

  async logout(userId: number, clientType: ClientType) {
    await this.prisma.user.update({
      where: { id: userId },
      data: this.versionIncrementData(clientType),
    });

    return { message: 'Logged out successfully' };
  }

  private async resolveOtpLanguage(
    email: string,
    requested?: LanguagePreference,
  ): Promise<LanguagePreference> {
    if (requested) {
      return requested;
    }

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { language: true },
    });

    return user?.language ?? LanguagePreference.EN;
  }

  private async recordFailedOtpAttempt(email: string, now: Date) {
    const otp = await this.prisma.emailOtp.findFirst({
      where: { email },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp) return;

    if (otp.expiresAt < now || otp.attempts >= MAX_OTP_ATTEMPTS - 1) {
      await this.prisma.emailOtp.delete({ where: { id: otp.id } });
      return;
    }

    await this.prisma.emailOtp.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
  }

  private versionIncrementData(clientType: ClientType) {
    return clientType === ClientType.ADMIN
      ? { adminTokenVersion: { increment: 1 } }
      : { tokenVersion: { increment: 1 } };
  }

  private getTokenVersion(
    user: { tokenVersion: number; adminTokenVersion: number },
    clientType: ClientType,
  ) {
    return clientType === ClientType.ADMIN
      ? user.adminTokenVersion
      : user.tokenVersion;
  }

  private generateCode(): string {
    return String(randomInt(1000, 10000));
  }

  private hashCode(code: string): string {
    return createHmac('sha256', getOtpPepper()).update(code).digest('hex');
  }

  private generateToken(
    userId: number,
    email: string,
    role: string,
    clientType: ClientType,
    tokenVersion: number,
  ) {
    return this.jwtService.sign({
      sub: userId,
      email,
      role,
      clientType,
      tokenVersion,
    });
  }

  async validateUser(userId: number) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isBanned: true,
        balance: true,
        tokenVersion: true,
        adminTokenVersion: true,
      },
    });
  }
}
