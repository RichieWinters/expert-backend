import { Injectable, BadRequestException } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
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
  createdAt: true,
  updatedAt: true,
};

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.user.findMany({ select: USER_SELECT });
  }

  async getLeaderboard(limit = 10) {
    return this.prisma.user.findMany({
      where: { isBanned: false },
      select: USER_SELECT,
      orderBy: { balance: 'desc' },
      take: limit,
    });
  }

  async create(createUserDto: CreateUserDto) {
    return this.prisma.user.create({
      data: {
        name: createUserDto.name,
        balance: createUserDto.balance ?? 1000,
        email: createUserDto.email.trim().toLowerCase(),
      },
      select: USER_SELECT,
    });
  }

  async getMyProfile(userId: number) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: USER_SELECT,
    });
  }

  async replenish(userId: number, amount: number) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { balance: { increment: amount } },
      select: USER_SELECT,
    });
  }

  async completeOnboarding(userId: number, name: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { name, onboardingCompleted: true },
      select: USER_SELECT,
    });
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

    return this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: result.secure_url },
      select: USER_SELECT,
    });
  }

  async banUser(id: number) {
    return this.prisma.user.update({
      where: { id },
      data: { isBanned: true },
      select: USER_SELECT,
    });
  }

  async unbanUser(id: number) {
    return this.prisma.user.update({
      where: { id },
      data: { isBanned: false },
      select: USER_SELECT,
    });
  }
}
