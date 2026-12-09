import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { SubmitAnswerDto } from './dto/submit-answer.dto';
import type { InterviewSession } from '@prisma/client';

const MAX_RESUME_CHARS = 15_000;

type Question = { id: number; text: string };
type Answers = Record<string, string>;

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

  // Loads a session and makes sure it belongs to the caller
  private async getOwnedSession(userId: string, sessionId: string) {
    const session = await this.prisma.interviewSession.findUnique({
      where: { id: sessionId },
    });
    if (!session) throw new NotFoundException('Interview not found');
    if (session.userId !== userId) {
      throw new ForbiddenException('This interview does not belong to you');
    }
    return session;
  }

  getInterview(userId: string, sessionId: string) {
    return this.getOwnedSession(userId, sessionId);
  }

  async saveAnswer(userId: string, sessionId: string, dto: SubmitAnswerDto) {
    const session = await this.getOwnedSession(userId, sessionId);

    if (session.status !== 'IN_PROGRESS') {
      throw new BadRequestException('This interview is already submitted');
    }

    const questions = session.questions as unknown as Question[];
    if (!questions.some((q) => q.id === dto.questionId)) {
      throw new BadRequestException(`Question ${dto.questionId} does not exist`);
    }

    const answers = (session.answers ?? {}) as unknown as Answers;
    answers[String(dto.questionId)] = dto.answer.trim();

    await this.prisma.interviewSession.update({
      where: { id: sessionId },
      data: { answers },
    });

    return {
      questionId: dto.questionId,
      saved: true,
      answered: Object.keys(answers).length,
      total: questions.length,
    };
  }

  async submitInterview(userId: string, sessionId: string) {
    const session = await this.getOwnedSession(userId, sessionId);

    if (session.status !== 'IN_PROGRESS') {
      throw new BadRequestException('This interview is already submitted');
    }

    const questions = session.questions as unknown as Question[];
    const answers = (session.answers ?? {}) as unknown as Answers;
    const answered = Object.keys(answers).length;

    if (answered === 0) {
      throw new BadRequestException('Answer at least one question first');
    }

    const updated = await this.prisma.interviewSession.update({
      where: { id: sessionId },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });

    return {
      id: updated.id,
      status: updated.status,
      answered,
      total: questions.length,
    };
  }

  async listInterviews(userId: string, page: number, limit: number) {
    const where = { userId };

    // Two queries in one round trip: this page of rows + the total count
    const [items, total] = await this.prisma.$transaction([
      this.prisma.interviewSession.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          status: true,
          score: true,
          createdAt: true,
          completedAt: true,
          evaluatedAt: true,
          resume: { select: { originalName: true } },
        },
      }),
      this.prisma.interviewSession.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async evaluateInterview(userId: string, sessionId: string) {
    const session = await this.getOwnedSession(userId, sessionId);

    // Idempotent: already scored? Return it, don't pay Gemini again
    if (session.status === 'EVALUATED') return this.toResult(session);

    if (session.status === 'IN_PROGRESS') {
      throw new BadRequestException('Submit the interview before evaluating it');
    }

    const resume = await this.prisma.resume.findUnique({
      where: { id: session.resumeId },
    });
    if (!resume) throw new NotFoundException('Resume not found');

    const questions = session.questions as unknown as Question[];
    const answers = (session.answers ?? {}) as unknown as Answers;

    let evaluation;
    try {
      evaluation = await this.aiService.evaluateInterview(
        resume.extractedText.slice(0, MAX_RESUME_CHARS),
        questions,
        answers,
      );
    } catch (err) {
      // Mark FAILED so the user can simply call /evaluate again
      await this.prisma.interviewSession.update({
        where: { id: sessionId },
        data: { status: 'FAILED' },
      });
      throw err;
    }

    const updated = await this.prisma.interviewSession.update({
      where: { id: sessionId },
      data: {
        status: 'EVALUATED',
        evaluatedAt: new Date(),
        score: evaluation.overallScore,
        technicalScore: evaluation.technicalScore,
        communicationScore: evaluation.communicationScore,
        confidenceScore: evaluation.confidenceScore,
        feedback: evaluation.summary,
        strengths: evaluation.strengths,
        weaknesses: evaluation.weaknesses,
        improvements: evaluation.improvements,
        perQuestion: evaluation.perQuestion,
      },
    });

    return this.toResult(updated);
  }

  async getResult(userId: string, sessionId: string) {
    const session = await this.getOwnedSession(userId, sessionId);

    if (session.status !== 'EVALUATED') {
      throw new BadRequestException(
        `Not evaluated yet (current status: ${session.status})`,
      );
    }
    return this.toResult(session);
  }

  // The shape the frontend will receive
  private toResult(s: InterviewSession) {
    return {
      id: s.id,
      status: s.status,
      overallScore: s.score,
      technicalScore: s.technicalScore,
      communicationScore: s.communicationScore,
      confidenceScore: s.confidenceScore,
      summary: s.feedback,
      strengths: s.strengths,
      weaknesses: s.weaknesses,
      improvements: s.improvements,
      perQuestion: s.perQuestion,
      evaluatedAt: s.evaluatedAt,
    };
  }
}