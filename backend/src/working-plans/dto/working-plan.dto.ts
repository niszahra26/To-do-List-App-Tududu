import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, IsOptional } from 'class-validator';

export class CreateWorkingPlanDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  taskId!: number;

  @ApiPropertyOptional({ example: 5, nullable: true })
  @IsOptional()
  @IsInt()
  subtaskId?: number | null;

  @ApiProperty({ example: '2026-12-22', description: 'YYYY-MM-DD planned working date' })
  @IsDateString()
  plannedDate!: string;

  @ApiPropertyOptional({
    example: '2026-12-24',
    description: 'Optional inclusive YYYY-MM-DD end date for multi-day planning',
  })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class UpdateWorkingPlanDto {
  @ApiProperty({ example: '2026-12-23', description: 'YYYY-MM-DD planned working date' })
  @IsDateString()
  plannedDate!: string;
}
