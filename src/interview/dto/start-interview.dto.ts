import { IsNotEmpty, IsString } from 'class-validator';

export class StartInterviewDto {
  @IsString()
  @IsNotEmpty()
  resumeId!: string;
}
