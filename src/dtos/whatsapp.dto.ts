import { IsString, IsEnum, IsOptional, IsBoolean, ValidateNested, IsObject, IsNumber, IsArray, IsPhoneNumber } from 'class-validator';
import { Type, Transform } from 'class-transformer';

export enum MessageType {
  TEXT = 'text',
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
  DOCUMENT = 'document',
  LOCATION = 'location',
  CONTACT = 'contact',
  INTERACTIVE = 'interactive',
  STICKER = 'sticker'
}

// Basic DTOs first
export class CreateSessionDto {
  @IsString()
  userId!: string;

  @IsOptional()
  @IsString()
  deviceName?: string;

  @IsOptional()
  @IsString()
  platform?: string;
}

export class SendTextMessageDto {
  @IsString()
  @Transform(({ value }) => value.replace(/[^\d+]/g, ''))
  phoneNumber!: string;

  @IsString()
  message!: string;
}

// Media related DTOs
export class MediaMessageDto {
  @IsEnum(['image', 'video', 'audio', 'document', 'sticker'])
  type!: 'image' | 'video' | 'audio' | 'document' | 'sticker';

  @IsOptional()
  @IsString()
  url?: string;

  @IsOptional()
  @IsString()
  caption?: string;

  @IsOptional()
  @IsString()
  mimetype?: string;

  @IsOptional()
  @IsString()
  filename?: string;

  @IsOptional()
  @IsBoolean()
  ptt?: boolean; // Push to talk for audio
}

export class SendMediaMessageDto {
  @IsString()
  @Transform(({ value }) => value.replace(/[^\d+]/g, ''))
  phoneNumber!: string;

  @ValidateNested()
  @Type(() => MediaMessageDto)
  media!: MediaMessageDto;
}

// Interactive message component DTOs (define these first)
export class InteractiveBodyDto {
  @IsString()
  text!: string;
}

export class InteractiveFooterDto {
  @IsString()
  text!: string;
}

export class InteractiveHeaderDto {
  @IsOptional()
  @IsString()
  text?: string;
}

export class ButtonReplyDto {
  @IsString()
  id!: string;

  @IsString()
  title!: string;
}

export class InteractiveButtonDto {
  @ValidateNested()
  @Type(() => ButtonReplyDto)
  reply!: ButtonReplyDto;
}

export class SectionRowDto {
  @IsString()
  id!: string;

  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class InteractiveSectionDto {
  @IsString()
  title!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SectionRowDto)
  rows!: SectionRowDto[];
}

export class InteractiveActionDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InteractiveButtonDto)
  buttons?: InteractiveButtonDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InteractiveSectionDto)
  sections?: InteractiveSectionDto[];

  @IsOptional()
  @IsString()
  button?: string;
}

// Now the main interactive message DTO
export class InteractiveMessageDto {
  @IsEnum(['buttons', 'list'])
  type!: 'buttons' | 'list';

  @ValidateNested()
  @Type(() => InteractiveBodyDto)
  body!: InteractiveBodyDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => InteractiveFooterDto)
  footer?: InteractiveFooterDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => InteractiveHeaderDto)
  header?: InteractiveHeaderDto;

  @ValidateNested()
  @Type(() => InteractiveActionDto)
  action!: InteractiveActionDto;
}

export class SendInteractiveMessageDto {
  @IsString()
  @Transform(({ value }) => value.replace(/[^\d+]/g, ''))
  phoneNumber!: string;

  @ValidateNested()
  @Type(() => InteractiveMessageDto)
  interactive!: InteractiveMessageDto;
}

// Location DTOs
export class LocationDto {
  @IsNumber()
  latitude!: number;

  @IsNumber()
  longitude!: number;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  address?: string;
}

export class SendLocationMessageDto {
  @IsString()
  @Transform(({ value }) => value.replace(/[^\d+]/g, ''))
  phoneNumber!: string;

  @ValidateNested()
  @Type(() => LocationDto)
  location!: LocationDto;
}

// Contact DTOs
export class ContactDto {
  @IsString()
  name!: string;

  @IsString()
  @Transform(({ value }) => value.replace(/[^\d+]/g, ''))
  phone!: string;
}

export class SendContactMessageDto {
  @IsString()
  @Transform(({ value }) => value.replace(/[^\d+]/g, ''))
  phoneNumber!: string;

  @ValidateNested()
  @Type(() => ContactDto)
  contact!: ContactDto;
}

// Other DTOs
export class SendReactionDto {
  @IsString()
  @Transform(({ value }) => value.replace(/[^\d+]/g, ''))
  phoneNumber!: string;

  @IsString()
  messageId!: string;

  @IsString()
  emoji!: string;
}

export class SyncOptionsDto {
  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value))
  limit?: number;

  @IsOptional()
  @IsString()
  before?: string;
}

export class SyncHistoryDto {
  @IsString()
  chatId!: string;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value))
  limit?: number;

  @IsOptional()
  @IsString()
  before?: string;
}

export class CheckWhatsAppNumberDto {
  @IsString()
  @Transform(({ value }) => value.replace(/[^\d+]/g, ''))
  phoneNumber!: string;
}

export class GetProfilePictureDto {
  @IsString()
  @Transform(({ value }) => value.replace(/[^\d+]/g, ''))
  phoneNumber!: string;
}

export class GetBusinessProfileDto {
  @IsString()
  @Transform(({ value }) => value.replace(/[^\d+]/g, ''))
  phoneNumber!: string;
}