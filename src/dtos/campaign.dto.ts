import { IsString, IsEnum, IsArray, IsOptional, IsBoolean, ValidateNested, IsObject, IsNumber, IsDateString, IsPhoneNumber } from 'class-validator';
import { Type, Transform } from 'class-transformer';

export enum CampaignStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  RUNNING = 'running',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled'
}

// Define component classes first
export class SendingHoursDto {
  @IsString()
  start!: string; // HH:mm format

  @IsString()
  end!: string; // HH:mm format
}

export class CampaignSettingsDto {
  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value))
  batchSize?: number;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value))
  delayBetweenMessages?: number;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value))
  maxRetries?: number;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value))
  retryDelay?: number;

  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  skipInvalidNumbers?: boolean;

  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  skipDuplicates?: boolean;

  @IsOptional()
  @IsString()
  timeZone?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => SendingHoursDto)
  sendingHours?: SendingHoursDto;
}

export class RecipientDto {
  @IsString()
  @Transform(({ value }) => value.replace(/[^\d+]/g, ''))
  phoneNumber!: string;

  @IsObject()
  variables!: Record<string, any>;
}

export class CreateCampaignDto {
  @IsString()
  name!: string;

  @IsString()
  templateId!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecipientDto)
  recipients?: RecipientDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => CampaignSettingsDto)
  settings?: CampaignSettingsDto;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @IsOptional()
  @IsString()
  sourceType?: string;

  @IsOptional()
  @IsString()
  sourceFileName?: string;
}

export class UpdateCampaignDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;

  @IsOptional()
  @ValidateNested()
  @Type(() => CampaignSettingsDto)
  settings?: CampaignSettingsDto;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}



export class AddPhoneNumbersDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecipientDto)
  recipients!: RecipientDto[];
}

export class ExcelUploadDto {
  @IsString()
  phoneColumn!: string;

  @IsOptional()
  @IsObject()
  variableMapping?: Record<string, string>; // Excel column -> template variable mapping
}

export class CampaignFiltersDto {
  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;

  @IsOptional()
  @IsString()
  templateId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  offset?: string;
}