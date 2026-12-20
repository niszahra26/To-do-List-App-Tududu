import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { TaskSharesController } from './task-shares.controller';
import { TaskSharesService } from './task-shares.service';

@Module({
  imports: [AuthModule],
  controllers: [TaskSharesController],
  providers: [TaskSharesService],
})
export class TaskSharesModule {}
