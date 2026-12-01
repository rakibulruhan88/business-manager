import type { AuthUser } from '@versity/contracts';
import { MailSenderService } from '../mail/mail-sender.service.js';
import { MailSenderDto } from './mail-sender.dto.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Body, Controller, Delete, Get, HttpCode, Inject, Post, Put, ValidationPipe } from '@nestjs/common';
import { SettingsDto } from './settings.dto.js';
import { SettingsService } from './settings.service.js';
@Controller('settings')
export class SettingsController {
  constructor(
    @Inject(SettingsService) private readonly service: SettingsService,
    @Inject(MailSenderService) private readonly mail: MailSenderService,
  ) {}
  @Get('mail-sender') mailSender() {
    return this.mail.get();
  }
  @Put('mail-sender') saveMailSender(
    // tsx does not emit design:paramtypes; bind the DTO explicitly.
    @Body(new ValidationPipe({ expectedType: MailSenderDto, transform: true, whitelist: true, forbidNonWhitelisted: true })) input: MailSenderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.mail.save(input, user.id);
  }
  @Delete('mail-sender') removeMailSender(@CurrentUser() user: AuthUser) {
    return this.mail.remove(user.id);
  }
  @Post('mail-sender/test') @HttpCode(200) testMailSender() {
    return this.mail.test();
  }
  @Get() get() {
    return this.service.get();
  }
  @Put() update(@Body() input: SettingsDto, @CurrentUser() user: AuthUser) {
    return this.service.update(input, user.id);
  }
}
