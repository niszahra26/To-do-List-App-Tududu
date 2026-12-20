import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Attachment } from '@prisma/client';
import { Response } from 'express';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AttachmentsService } from './attachments.service';

@ApiTags('attachments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post('tasks/:taskId/attachments')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload one or more attachments to a task' })
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      limits: {
        fileSize: Number(process.env.MAX_FILE_SIZE_BYTES ?? 5 * 1024 * 1024),
      },
    }),
  )
  uploadMany(
    @CurrentUser() user: AuthenticatedUser,
    @Param('taskId', ParseIntPipe) taskId: number,
    @UploadedFiles() files: Express.Multer.File[],
  ): Promise<Attachment[]> {
    return this.attachmentsService.uploadMany(user.userId, taskId, files);
  }

  @Get('attachments/:id/download')
  @ApiOperation({ summary: 'Download an attachment file' })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
  ): Promise<void> {
    const info = await this.attachmentsService.getDownloadInfo(user.userId, id);
    res.download(info.absolutePath, info.fileName);
  }

  @Delete('attachments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an attachment and its stored file' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    return this.attachmentsService.remove(user.userId, id);
  }
}
