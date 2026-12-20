import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class UpsertCategoryDto {
  @ApiProperty({ example: 'PBKK', maxLength: 100 })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  categoryName!: string;
}
