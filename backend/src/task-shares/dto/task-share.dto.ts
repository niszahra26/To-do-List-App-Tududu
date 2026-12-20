import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn } from 'class-validator';

export class InviteByEmailDto {
  @ApiProperty({ example: 'collaborator@its.ac.id' })
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: ['VIEWER', 'EDITOR'], example: 'VIEWER' })
  @IsIn(['VIEWER', 'EDITOR'])
  permission!: 'VIEWER' | 'EDITOR';
}

export class UpdateShareRoleDto {
  @ApiProperty({ enum: ['VIEWER', 'EDITOR'], example: 'EDITOR' })
  @IsIn(['VIEWER', 'EDITOR'])
  permission!: 'VIEWER' | 'EDITOR';
}
