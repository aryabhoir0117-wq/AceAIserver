import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { InterviewService } from './interview.service';
import { StartInterviewDto } from './dto/start-interview.dto';
import { SubmitAnswerDto } from './dto/submit-answer.dto';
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

  @Get(':id')
  getOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.interviewService.getInterview(user.id, id);
  }

  @Post(':id/answer')
  answer(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: SubmitAnswerDto,
  ) {
    return this.interviewService.saveAnswer(user.id, id, dto);
  }

  @Post(':id/submit')
  submit(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.interviewService.submitInterview(user.id, id);
  }

  @Post(':id/evaluate')
  evaluate(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.interviewService.evaluateInterview(user.id, id);
  }

  @Get(':id/result')
  result(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.interviewService.getResult(user.id, id);
  }
}