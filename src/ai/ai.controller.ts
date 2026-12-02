import { Controller, Get, UseGuards } from '@nestjs/common';
import { AiService } from './ai.service';
import { JwtGuard } from '../auth/jwt/jwt.guard';

@UseGuards(JwtGuard)
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Get('test')
  async test() {
    return this.aiService.generateQuestions(
      'Sample resume. Skills: Java, NestJS, React, PostgreSQL. Projects: built a REST API with NestJS and Prisma; React dashboard for analytics. Experience: 1 year backend internship working on authentication and database design.',
    );
  }
}
