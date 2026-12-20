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
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { WorkingPlan } from '@prisma/client';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateWorkingPlanDto, UpdateWorkingPlanDto } from './dto/working-plan.dto';
import { WorkingPlansService } from './working-plans.service';

@ApiTags('working-plans')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('working-plans')
export class WorkingPlansController {
  constructor(private readonly workingPlansService: WorkingPlansService) {}

  @Get()
  @ApiOperation({ summary: 'List planned working dates for the authenticated user' })
  @ApiQuery({ name: 'from', required: false, example: '2026-12-01' })
  @ApiQuery({ name: 'to', required: false, example: '2026-12-31' })
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<WorkingPlan[]> {
    return this.workingPlansService.findAllForUser(user.userId, { from, to });
  }

  @Post()
  @ApiOperation({ summary: 'Assign a planned working date to a task or subtask' })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateWorkingPlanDto,
  ): Promise<WorkingPlan> {
    return this.workingPlansService.create(user.userId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a planned working date' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWorkingPlanDto,
  ): Promise<WorkingPlan> {
    return this.workingPlansService.update(user.userId, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a planned working date' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    return this.workingPlansService.remove(user.userId, id);
  }
}
