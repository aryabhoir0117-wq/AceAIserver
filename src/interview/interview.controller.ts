import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { InterviewService } from './interview.service';
import { StartInterviewDto } from './dto/start-interview.dto';
import { JwtGuard } from '../auth/jwt/jwt.guard';
import { CurrentUser } from '../auth/jwt/current-user.decorator';
import type { AuthUser } from '../auth/jwt/current-user.decorator';

@UseGuards(JwtGuard)
@Controller('interview')
export class InterviewController {
  constructor(private readonly interviewService: InterviewService) {}

  @Post('start')
  start(@CurrentUser() user: AuthUser, @Body() dto: StartInterviewDto) {
    return this.interviewService.startInterview(user.id, dto.resumeId);
  }
}