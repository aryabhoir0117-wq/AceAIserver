import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PrismaModule } from '../prisma/prisma.module';
import { JwtConfigModule } from '../jwt/jwt.module';
import { JwtStrategy } from './jwt/jwt.strategy';

@Module({
  imports: [PrismaModule, JwtConfigModule, PassportModule],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
})
export class AuthModule {}
