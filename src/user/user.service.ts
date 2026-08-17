import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { Prisma } from '../../generated/prisma/client';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users.query.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
});

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  balance: true,
  role: true,
  isBanned: true,
  avatarUrl: true,
  onboardingCompleted: true,
  theme: true,
  language: true,
  createdAt: true,
  updatedAt: true,
};

const PUBLIC_LEADERBOARD_SELECT = {
  id: true,
  name: true,
  balance: true,
  avatarUrl: true,
};

type UserWithDecimalBalance = { balance: { toNumber(): number } } & Record<
  string,
  unknown
>;

function withNumericBalance<T extends UserWithDecimalBalance>(
  user: T,
): Omit<T, 'balance'> & { balance: number } {
  return { ...user, balance: user.balance.toNumber() };
}

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  async findAll(
    query: ListUsersQueryDto,
  ): Promise<{ data: ReturnType<typeof withNumericBalance>[]; total: number }> {
    const page = query.page ?? 1;
    const perPage = query.perPage ?? 20;
    const sortField = query.sortField ?? 'createdAt';
    const sortOrder = (query.sortOrder ?? 'DESC').toLowerCase() as
      | 'asc'
      | 'desc';

    const where: Prisma.UserWhereInput = {};
    if (query.ids?.length) {
      where.id = { in: query.ids };
    }
    if (query.role) where.role = query.role;
    if (query.isBanned !== undefined) where.isBanned = query.isBanned;
    if (query.q?.trim()) {
      const q = query.q.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: USER_SELECT,
        orderBy: { [sortField]: sortOrder },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      this.prisma.user.count({ where }),
    ]);

    return { data: users.map(withNumericBalance), total };
  }

  async getLeaderboard(limit = 10) {
    const users = await this.prisma.user.findMany({
      where: { isBanned: false },
      select: PUBLIC_LEADERBOARD_SELECT,
      orderBy: { balance: 'desc' },
      take: limit,
    });
    return users.map(withNumericBalance);
  }

  async create(createUserDto: CreateUserDto) {
    const user = await this.prisma.user.create({
      data: {
        name: createUserDto.name,
        balance: createUserDto.balance ?? 1000,
        email: createUserDto.email.trim().toLowerCase(),
      },
      select: USER_SELECT,
    });
    return withNumericBalance(user);
  }

  async getMyProfile(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_SELECT,
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return withNumericBalance(user);
  }

  async replenish(userId: number) {
    const now = new Date();
    const cooldownMs = env.FREE_COIN_COOLDOWN_SECONDS * 1000;
    const cutoff = new Date(now.getTime() - cooldownMs);

    const { count } = await this.prisma.user.updateMany({
      where: {
        id: userId,
        OR: [{ lastReplenishAt: null }, { lastReplenishAt: { lte: cutoff } }],
      },
      data: {
        balance: { increment: env.FREE_COIN_AMOUNT },
        lastReplenishAt: now,
      },
    });

    if (count === 0) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { lastReplenishAt: true },
      });
      if (!user) {
        throw new NotFoundException('User not found');
      }

      const elapsedMs = user.lastReplenishAt
        ? now.getTime() - user.lastReplenishAt.getTime()
        : 0;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((cooldownMs - elapsedMs) / 1000),
      );

      throw new HttpException(
        {
          message: 'Please wait before claiming again.',
          retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const profile = await this.getMyProfile(userId);
    return {
      ...profile,
      amountGranted: env.FREE_COIN_AMOUNT,
      cooldownSeconds: env.FREE_COIN_COOLDOWN_SECONDS,
      nextReplenishAt: new Date(now.getTime() + cooldownMs).toISOString(),
    };
  }

  async completeOnboarding(userId: number, name: string) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { name, onboardingCompleted: true },
      select: USER_SELECT,
    });
    return withNumericBalance(user);
  }

  async updateSettings(userId: number, dto: UpdateSettingsDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.theme !== undefined && { theme: dto.theme }),
        ...(dto.language !== undefined && { language: dto.language }),
      },
      select: USER_SELECT,
    });
    return withNumericBalance(user);
  }

  async uploadAvatar(userId: number, fileBuffer: Buffer, mimetype: string) {
    const base64 = fileBuffer.toString('base64');
    const dataUri = `data:${mimetype};base64,${base64}`;

    const result = await cloudinary.uploader.upload(dataUri, {
      folder: 'avatars',
      public_id: `user_${userId}`,
      overwrite: true,
      transformation: [
        { width: 400, height: 400, crop: 'fill', gravity: 'face' },
      ],
    });

    if (!result?.secure_url) {
      throw new BadRequestException('Failed to upload avatar');
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: result.secure_url },
      select: USER_SELECT,
    });
    return withNumericBalance(user);
  }

  async banUser(id: number) {
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        isBanned: true,
        tokenVersion: { increment: 1 },
        adminTokenVersion: { increment: 1 },
      },
      select: USER_SELECT,
    });
    return withNumericBalance(user);
  }

  async unbanUser(id: number) {
    const user = await this.prisma.user.update({
      where: { id },
      data: { isBanned: false },
      select: USER_SELECT,
    });
    return withNumericBalance(user);
  }
}
