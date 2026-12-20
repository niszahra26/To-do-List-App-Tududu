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
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { InviteByEmailDto, UpdateShareRoleDto } from './dto/task-share.dto';
import { TaskSharesService } from './task-shares.service';

@ApiTags('task-shares')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class TaskSharesController {
  constructor(private readonly taskSharesService: TaskSharesService) {}

  @Get('tasks/shared-with-me')
  @ApiOperation({ summary: 'List accepted shared tasks and pending invitations for current user' })
  @ApiResponse({ status: 200, description: 'Accepted shared tasks and pending requests returned.' })
  listSharedWithMe(@CurrentUser() user: AuthenticatedUser) {
    return this.taskSharesService.listSharedWithMe(user.userId);
  }

  @Get('tasks/:taskId/shares')
  @ApiOperation({ summary: 'List collaborators and invitations for an owned task' })
  listForTask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', ParseIntPipe) taskId: number,
  ) {
    return this.taskSharesService.listForTask(user.userId, taskId);
  }

  @Post('tasks/:taskId/shares/email')
  @ApiOperation({ summary: 'Invite a registered Tududu user by email to a task' })
  @ApiResponse({ status: 201, description: 'Invitation created and notification sent.' })
  inviteByEmail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: InviteByEmailDto,
  ) {
    return this.taskSharesService.inviteByEmail(user.userId, taskId, dto);
  }

  @Post('task-shares/:shareId/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept a pending task share invitation' })
  accept(
    @CurrentUser() user: AuthenticatedUser,
    @Param('shareId', ParseIntPipe) shareId: number,
  ) {
    return this.taskSharesService.respondToInvitation(user.userId, shareId, true);
  }

  @Post('task-shares/:shareId/decline')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Decline a pending task share invitation' })
  decline(
    @CurrentUser() user: AuthenticatedUser,
    @Param('shareId', ParseIntPipe) shareId: number,
  ) {
    return this.taskSharesService.respondToInvitation(user.userId, shareId, false);
  }

  @Patch('task-shares/:shareId/role')
  @ApiOperation({ summary: 'Update a collaborator role (Viewer or Editor)' })
  updateRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('shareId', ParseIntPipe) shareId: number,
    @Body() dto: UpdateShareRoleDto,
  ) {
    return this.taskSharesService.updateRole(user.userId, shareId, dto);
  }

  @Delete('task-shares/:shareId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke a task share invitation or collaborator access' })
  revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('shareId', ParseIntPipe) shareId: number,
  ) {
    return this.taskSharesService.revoke(user.userId, shareId);
  }
}
