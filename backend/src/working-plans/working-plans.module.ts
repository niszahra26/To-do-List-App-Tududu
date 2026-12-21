import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkingPlansController } from './working-plans.controller';
import { WorkingPlansService } from './working-plans.service';

@Module({
  imports: [AuthModule],
  controllers: [WorkingPlansController],
  providers: [WorkingPlansService],
})
export class WorkingPlansModule {}
