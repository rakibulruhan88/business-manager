import type { MailSenderInput } from '@versity/contracts';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
export class MailSenderDto implements MailSenderInput {
  @IsString() @MaxLength(254) fromEmail: string;
  @IsOptional() @IsString() @MaxLength(300) appPassword?: string;
  @IsOptional() @IsString() @MaxLength(253) smtpHost?: string;
  @IsOptional() @IsInt() @Min(1) @Max(65535) smtpPort?: number;
}
