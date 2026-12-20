import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TaskSharePermission } from '@prisma/client';
import { IsBoolean, IsDateString, IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class InviteByEmailDto {
  @ApiProperty({ example: 'collaborator@its.ac.id' })
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: TaskSharePermission, default: TaskSharePermission.VIEWER })
  @IsEnum(TaskSharePermission)
  permission!: TaskSharePermission;
}

export class CreateAccessLinkDto {
  @ApiProperty({ enum: TaskSharePermission, default: TaskSharePermission.VIEWER })
  @IsEnum(TaskSharePermission)
  permission!: TaskSharePermission;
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isCompleted?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isSubmitted?: boolean;
}
