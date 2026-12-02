import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';

export class SubmitAnswerDto {
  @IsInt()
  @Min(1)
  questionId!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  answer!: string;
}