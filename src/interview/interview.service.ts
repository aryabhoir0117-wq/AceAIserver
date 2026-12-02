import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';

const MAX_RESUME_CHARS = 15_000;

@Injectable()
export class InterviewService {
  constructor(
    private prisma: PrismaService,
    private aiService: AiService,
  ) {}

  async startInterview(userId: string, resumeId: string) {
    const resume = await this.prisma.resume.findUnique({
      where: { id: resumeId },
    });

    if (!resume) throw new NotFoundException('Resume not found');
    if (resume.userId !== userId) {
      throw new ForbiddenException('This resume does not belong to you');
    }
    if (!resume.extractedText.trim()) {
      throw new BadRequestException(
        'This resume has no extracted text. Please upload it again.',
      );
    }

    // Generate BEFORE writing anything, so an AI failure leaves no orphan row
    const texts = await this.aiService.generateQuestions(
      resume.extractedText.slice(0, MAX_RESUME_CHARS),
    );
    const questions = texts.map((text, i) => ({ id: i + 1, text }));

    return this.prisma.interviewSession.create({
      data: {
        user: { connect: { id: userId } },
        resume: { connect: { id: resumeId } },
        questions,
      },
    });
  }
}
