import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { OAuth2Client } from 'google-auth-library';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

@Injectable()
export class AuthService {
  private google = new OAuth2Client();

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private config: ConfigService,
  ) {}

  async register(data: RegisterDto) {
    const email = data.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });
    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);

    return this.prisma.user.create({
      data: {
        fullName: data.fullName.trim(),
        email,
        password: hashedPassword,
      },
      select: { id: true, fullName: true, email: true, createdAt: true },
    });
  }

  async login(data: LoginDto) {
    const email = data.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({ where: { email } });

    // Google-only accounts have no password, so they compare against the dummy hash
    const passwordMatches = await bcrypt.compare(
      data.password,
      user?.password ?? DUMMY_HASH,
    );

    if (!user || !user.password || !passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueToken(user);
  }

  async googleLogin(credential: string) {
    const clientId = this.config.getOrThrow<string>('GOOGLE_CLIENT_ID');

    let payload;
    try {
      // Checks the signature, expiry, and that the token was issued for YOUR app
      const ticket = await this.google.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Google sign-in could not be verified');
    }

    if (!payload?.sub || !payload.email || !payload.email_verified) {
      throw new UnauthorizedException('Your Google email is not verified');
    }

    const email = payload.email.toLowerCase();
    let user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          fullName: payload.name?.trim() || email.split('@')[0],
          googleId: payload.sub,
        },
      });
    } else if (!user.googleId) {
      // Same verified email as an existing account: link them
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { googleId: payload.sub },
      });
    }

    return this.issueToken(user);
  }

  private issueToken(user: { id: string; email: string; fullName: string }) {
    return {
      access_token: this.jwtService.sign({ id: user.id, email: user.email }),
      user: { id: user.id, fullName: user.fullName, email: user.email },
    };
  }
}