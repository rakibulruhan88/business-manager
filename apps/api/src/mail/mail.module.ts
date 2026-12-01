import { Module } from '@nestjs/common';
import { MailSenderService } from './mail-sender.service.js';
import { MailService } from './mail.service.js';
@Module({ providers: [MailService, MailSenderService], exports: [MailService, MailSenderService] })
export class MailModule {}
