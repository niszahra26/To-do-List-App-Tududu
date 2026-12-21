import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface ShareInvitationEmailInput {
  toEmail: string;
  recipientName: string;
  inviterName: string;
  taskTitle: string;
  role: 'VIEWER' | 'EDITOR';
}

export interface ShareResponseEmailInput {
  toEmail: string;
  ownerName: string;
  collaboratorName: string;
  taskTitle: string;
  accepted: boolean;
}

export interface DeadlineReminderEmailInput {
  toEmail: string;
  userName: string;
  taskTitle: string;
  deadlineDate: string;
  deadlineTime: string;
  progressPercent: number;
  statusLabel: 'On Progress' | 'Completed - Not Submitted';
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  private getTransporter(): Transporter | null {
    if (this.transporter) return this.transporter;
    const host = this.config.get<string>('SMTP_HOST')?.trim();
    if (!host) return null;

    const port = Number(this.config.get<string>('SMTP_PORT') ?? 587);
    const secure = this.config.get<string>('SMTP_SECURE') === 'true';
    const user = this.config.get<string>('SMTP_USER')?.trim();
    const pass = this.config.get<string>('SMTP_PASS');

    this.transporter = nodemailer.createTransport({
      host,
      port: Number.isFinite(port) ? port : 587,
      secure,
      auth: user && pass ? { user, pass } : undefined,
    });
    return this.transporter;
  }

  private getAppUrl(): string {
    return (this.config.get<string>('APP_URL') ?? 'http://localhost:5173').replace(/\/+$/, '');
  }

  private wrapHtml(title: string, bodyHtml: string): string {
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:24px;background:#f4f6fa;font-family:Lato,Arial,sans-serif;color:#132442;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #dce3ef;border-radius:10px;overflow:hidden;">
    <tr>
      <td style="padding:18px 24px;background:#132442;color:#ffffff;font-size:18px;font-weight:700;letter-spacing:0.01em;">
        Tududu
      </td>
    </tr>
    <tr>
      <td style="padding:24px;font-size:15px;line-height:1.6;color:#132442;">
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;background:#f4f6fa;border-top:1px solid #dce3ef;font-size:12px;color:#5c6b84;">
        Tududu &mdash; Do What To-Do.
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  private async send(to: string, subject: string, text: string, html: string): Promise<void> {
    const transporter = this.getTransporter();
    const from = this.config.get<string>('SMTP_FROM') ?? 'Tududu <no-reply@tududu.local>';

    if (!transporter) {
      this.logger.log(`[Mail DRY-RUN] To: ${to} | Subject: ${subject}`);
      return;
    }

    await transporter.sendMail({ from, to, subject, text, html });
  }

  async sendShareInvitationEmail(input: ShareInvitationEmailInput): Promise<void> {
    const roleLabel = input.role === 'EDITOR' ? 'Editor' : 'Viewer';
    const appUrl = this.getAppUrl();
    const sharedUrl = `${appUrl}/shared-with-you`;
    const subject = `Task Invitation: ${input.taskTitle}`;
    const text = [
      `Hi ${input.recipientName},`,
      '',
      `${input.inviterName} invited you to collaborate on "${input.taskTitle}" as ${roleLabel}.`,
      '',
      `Open Shared With You in Tududu to accept or decline this request: ${sharedUrl}`,
      '',
      'Tududu — Do What To-Do.',
    ].join('\n');

    const html = this.wrapHtml(
      subject,
      `<p style="margin:0 0 12px;">Hi ${escapeHtml(input.recipientName)},</p>
       <p style="margin:0 0 16px;"><strong>${escapeHtml(input.inviterName)}</strong> invited you to collaborate on <strong>${escapeHtml(input.taskTitle)}</strong> as <strong>${roleLabel}</strong>.</p>
       <p style="margin:0 0 16px;"><a href="${escapeHtml(sharedUrl)}" style="display:inline-block;padding:10px 16px;background:#3551a4;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:700;">Review Invitation</a></p>
       <p style="margin:0;font-size:13px;color:#5c6b84;">You can accept or decline this request in Shared With You.</p>`,
    );

    await this.send(input.toEmail, subject, text, html);
  }

  async sendShareResponseEmail(input: ShareResponseEmailInput): Promise<void> {
    const verb = input.accepted ? 'accepted' : 'declined';
    const subject = `Invitation ${verb}: ${input.taskTitle}`;
    const text = [
      `Hi ${input.ownerName},`,
      '',
      `${input.collaboratorName} has ${verb} your invitation to "${input.taskTitle}".`,
      '',
      'Tududu — Do What To-Do.',
    ].join('\n');

    const html = this.wrapHtml(
      subject,
      `<p style="margin:0 0 12px;">Hi ${escapeHtml(input.ownerName)},</p>
       <p style="margin:0;"><strong>${escapeHtml(input.collaboratorName)}</strong> has ${verb} your invitation to <strong>${escapeHtml(input.taskTitle)}</strong>.</p>`,
    );

    await this.send(input.toEmail, subject, text, html);
  }

  async sendDeadlineReminderEmail(input: DeadlineReminderEmailInput): Promise<void> {
    const appUrl = this.getAppUrl();
    const subject = `Due on ${input.deadlineDate}, ${input.deadlineTime}: ${input.taskTitle}`;
    const text = [
      `Hi ${input.userName},`,
      '',
      `This is a reminder that your task is due on ${input.deadlineDate} at ${input.deadlineTime}.`,
      '',
      `Task: ${input.taskTitle}`,
      '',
      `Current Progress: ${input.progressPercent}% Completed`,
      `Status: ${input.statusLabel}`,
      '',
      'Please make sure you have enough time to finish and submit your task before the deadline.',
      '',
      `Open Tududu to review your task details: ${appUrl}/tasks`,
      '',
      'Tududu',
      'Do What To-Do.',
    ].join('\n');

    const html = this.wrapHtml(
      subject,
      `<p style="margin:0 0 12px;">Hi ${escapeHtml(input.userName)},</p>
       <p style="margin:0 0 16px;">This is a reminder that your task is due on <strong>${escapeHtml(input.deadlineDate)}</strong> at <strong>${escapeHtml(input.deadlineTime)}</strong>.</p>
       <div style="padding:14px 16px;background:#f4f6fa;border-left:4px solid #3551a4;border-radius:6px;margin:0 0 16px;">
         <p style="margin:0 0 6px;"><strong>Task:</strong> ${escapeHtml(input.taskTitle)}</p>
         <p style="margin:0 0 6px;"><strong>Current Progress:</strong> ${input.progressPercent}% Completed</p>
         <p style="margin:0;"><strong>Status:</strong> ${escapeHtml(input.statusLabel)}</p>
       </div>
       <p style="margin:0 0 16px;">Please make sure you have enough time to finish and submit your task before the deadline.</p>
       <p style="margin:0;"><a href="${escapeHtml(appUrl)}/tasks" style="display:inline-block;padding:10px 16px;background:#3551a4;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:700;">Open Tududu</a></p>`,
    );

    await this.send(input.toEmail, subject, text, html);
  }
}
