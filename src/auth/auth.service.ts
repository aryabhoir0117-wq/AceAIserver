import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

// Compared against when the email doesn't exist, so "no such user" and
// "wrong password" take the same time and can't be told apart by timing
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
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

    // select = only return these fields, so the password hash never leaves the server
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

    const passwordMatches = await bcrypt.compare(
      data.password,
      user?.password ?? DUMMY_HASH,
    );

    // One message for both cases: don't reveal which emails are registered
    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const token = this.jwtService.sign({ id: user.id, email: user.email });

    return {
      access_token: token,
      user: { id: user.id, fullName: user.fullName, email: user.email },
    };
  }
}