import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Attachment } from '@prisma/client';
import { Response } from 'express';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AttachmentsService,
  MAX_ATTACHMENTS_PER_TASK,
  MAX_ATTACHMENT_SIZE_BYTES,
} from './attachments.service';

@ApiTags('attachments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Post('tasks/:taskId/attachments')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload up to 3 attachments (max 10 MB each) to a task' })
  @UseInterceptors(
    FilesInterceptor('files', MAX_ATTACHMENTS_PER_TASK, {
      limits: {
        fileSize: Number(process.env.MAX_FILE_SIZE_BYTES ?? MAX_ATTACHMENT_SIZE_BYTES),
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

  @Get('attachments/:id/content')
  @ApiOperation({ summary: 'Preview (inline) or download an authorized attachment' })
  @ApiQuery({ name: 'disposition', required: false, enum: ['inline', 'attachment'] })
  async serveContent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Query('disposition') disposition: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const mode = disposition === 'inline' ? 'inline' : 'attachment';
    const info = await this.attachmentsService.getFileAccessInfo(user.userId, id, mode);
    res.setHeader('Content-Type', info.mimeType);
    res.setHeader(
      'Content-Disposition',
      `${info.disposition}; filename="${encodeURIComponent(info.fileName)}"`,
    );
    res.sendFile(info.absolutePath);
  }

  @Get('attachments/:id/download')
  @ApiOperation({ summary: 'Download an attachment file' })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Res() res: Response,
  ): Promise<void> {
    const info = await this.attachmentsService.getFileAccessInfo(user.userId, id, 'attachment');
    res.setHeader('Content-Type', info.mimeType);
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
