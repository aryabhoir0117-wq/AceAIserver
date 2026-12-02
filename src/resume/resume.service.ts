import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { extractText } from '../utils/extract-text';

@Injectable()
export class ResumeService {
  constructor(private prisma: PrismaService) {}

  async upload(file: Express.Multer.File, userId: string) {
    // 1. Extract text from PDF/DOCX
    const extractedText = await extractText(file);

    // 2. Clean it
    const cleanedText = extractedText
      .replace(/\r/g, '')
      .replace(/\n{2,}/g, '\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();

    // Scanned/image-only PDFs extract to (almost) nothing
    if (cleanedText.length < 100) {
      throw new BadRequestException(
        'Could not read enough text from this file. If it is a scanned PDF, upload a text-based PDF or a DOCX.',
      );
    }

    // 3. Save everything the interview flow needs
    const resume = await this.prisma.resume.create({
      data: {
        fileUrl: file.path,
        originalName: file.originalname,
        extractedText: cleanedText,
        userId,
      },
    });

    // 4. Keep the response small. No text, no Gemini call.
    return {
      message: 'Resume uploaded successfully',
      id: resume.id,
      originalName: resume.originalName,
      characters: cleanedText.length,
    };
  }
}
