import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Subtask } from '@prisma/client';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateSubtaskDto, UpdateSubtaskDto } from './dto/subtask.dto';
import { SubtasksService } from './subtasks.service';

@ApiTags('subtasks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class SubtasksController {
  constructor(private readonly subtasksService: SubtasksService) {}

  @Post('tasks/:taskId/subtasks')
  @ApiOperation({ summary: 'Create a subtask under a task' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: CreateSubtaskDto,
  ): Promise<Subtask> {
    return this.subtasksService.create(user.userId, taskId, dto);
  }

  @Patch('subtasks/:id')
  @ApiOperation({ summary: 'Update a subtask (parent task completion remains independent)' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSubtaskDto,
  ): Promise<Subtask> {
    return this.subtasksService.update(user.userId, id, dto);
  }

  @Delete('subtasks/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a subtask' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    return this.subtasksService.remove(user.userId, id);
  }
}
