import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TaskSharePermission } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class InviteByEmailDto {
  @ApiProperty({ example: 'collaborator@its.ac.id' })
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: TaskSharePermission, default: TaskSharePermission.VIEWER })
  @IsEnum(TaskSharePermission)
  permission!: TaskSharePermission;

  @ApiPropertyOptional({ description: 'Revoke existing active shares on this task first' })
  @IsOptional()
  @IsBoolean()
  exclusive?: boolean;
}

export class CreateAccessLinkDto {
  @ApiProperty({ enum: TaskSharePermission, default: TaskSharePermission.VIEWER })
  @IsEnum(TaskSharePermission)
  permission!: TaskSharePermission;

  @ApiPropertyOptional({ description: 'Revoke existing active shares on this task first' })
  @IsOptional()
  @IsBoolean()
  exclusive?: boolean;
}

export class UpdateSharedTaskDto {
  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  title?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  deadline?: string | null;

  @ApiPropertyOptional({ example: '23:59', nullable: true })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'deadlineTime must be in HH:mm format' })
  deadlineTime?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isCompleted?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isSubmitted?: boolean;
}
