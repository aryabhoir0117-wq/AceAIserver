-- AlterTable
ALTER TABLE "InterviewSession" ADD COLUMN     "communicationScore" INTEGER,
ADD COLUMN     "confidenceScore" INTEGER,
ADD COLUMN     "evaluatedAt" TIMESTAMP(3),
ADD COLUMN     "improvements" TEXT[],
ADD COLUMN     "perQuestion" JSONB,
ADD COLUMN     "strengths" TEXT[],
ADD COLUMN     "technicalScore" INTEGER,
ADD COLUMN     "weaknesses" TEXT[];
