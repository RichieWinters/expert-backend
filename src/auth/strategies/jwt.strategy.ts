import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthService } from '../auth.service';
import { JWT_SECRET } from '../auth.constants';
import { ClientType } from '../enums/client-type.enum';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private authService: AuthService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: JWT_SECRET,
    });
  }

  async validate(payload: {
    sub: number;
    email: string;
    tokenVersion: number;
    clientType?: ClientType;
  }) {
    const user = await this.authService.validateUser(payload.sub);

    if (!user) {
      throw new UnauthorizedException();
    }

    if (user.isBanned) {
      throw new UnauthorizedException('Account is banned');
    }

    const clientType = payload.clientType ?? ClientType.CLIENT;
    const expectedVersion =
      clientType === ClientType.ADMIN
        ? user.adminTokenVersion
        : user.tokenVersion;

    if (expectedVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('Session expired, please log in again');
    }

    return { ...user, clientType };
  }
}
