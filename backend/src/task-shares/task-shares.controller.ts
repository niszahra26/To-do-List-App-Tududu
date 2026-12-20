import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Task, TaskShare, TaskSharePermission } from '@prisma/client';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  CreateAccessLinkDto,
  InviteByEmailDto,
  UpdateSharedTaskDto,
} from './dto/task-share.dto';
import { TaskSharesService } from './task-shares.service';

@ApiTags('task-shares')
@Controller()
export class TaskSharesController {
  constructor(private readonly taskSharesService: TaskSharesService) {}

  @Get('tasks/shared-with-me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List tasks shared with the authenticated user via email' })
  listSharedWithMe(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Array<{ shareId: number; permission: TaskSharePermission; task: Task }>> {
    return this.taskSharesService.listSharedWithMe(user.userId, user.email);
  }

  @Get('tasks/:taskId/shares')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List sharing records for an owned task' })
  listForTask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', ParseIntPipe) taskId: number,
  ): Promise<TaskShare[]> {
    return this.taskSharesService.listSharesForTask(user.userId, taskId);
  }

  @Post('tasks/:taskId/shares/email')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Share a task via email invitation (no expiration until revoked)' })
  inviteByEmail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: InviteByEmailDto,
  ): Promise<TaskShare> {
    return this.taskSharesService.inviteByEmail(user.userId, user.email, taskId, dto);
  }

  @Post('tasks/:taskId/shares/link')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create an unguessable access link (expires in 30 days)' })
  createAccessLink(
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: CreateAccessLinkDto,
  ): Promise<TaskShare> {
    return this.taskSharesService.createAccessLink(user.userId, taskId, dto);
  }

  @Post('task-shares/:shareId/regenerate')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Regenerate an access link token and reset 30-day expiration' })
  regenerateLink(
    @CurrentUser() user: AuthenticatedUser,
    @Param('shareId', ParseIntPipe) shareId: number,
  ): Promise<TaskShare> {
    return this.taskSharesService.regenerateLink(user.userId, shareId);
  }

  @Post('task-shares/:shareId/extend')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Extend an access link expiration by 30 days' })
  extendLink(
    @CurrentUser() user: AuthenticatedUser,
    @Param('shareId', ParseIntPipe) shareId: number,
  ): Promise<TaskShare> {
    return this.taskSharesService.extendLink(user.userId, shareId);
  }

  @Delete('task-shares/:shareId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke a task share' })
  revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('shareId', ParseIntPipe) shareId: number,
  ): Promise<void> {
    return this.taskSharesService.revokeShare(user.userId, shareId);
  }

  @Get('task-shares/link/:token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Access a shared task using an access link token' })
  getByToken(
    @Param('token') token: string,
  ): Promise<{ permission: TaskSharePermission; expiresAt: Date | null; task: Task }> {
    return this.taskSharesService.getSharedByToken(token);
  }

  @Patch('task-shares/link/:token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Edit a shared task using an Editor access link token' })
  updateByToken(
    @Param('token') token: string,
    @Body() dto: UpdateSharedTaskDto,
  ): Promise<Task> {
    return this.taskSharesService.updateSharedByToken(token, dto);
  }
}
