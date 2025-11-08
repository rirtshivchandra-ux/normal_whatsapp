import { IsString, IsEnum, IsArray, IsOptional, IsBoolean, ValidateNested, IsObject } from 'class-validator';
import { Type } from 'class-transformer';

export enum TemplateType {
  TEXT = 'text',
  MEDIA = 'media',
  INTERACTIVE = 'interactive'
}

// Define component classes first
export class InteractiveHeader {
  @IsEnum(['text', 'image', 'video', 'document'])
  type!: 'text' | 'image' | 'video' | 'document';

  @IsOptional()
  @IsString()
  text?: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;
}

export class InteractiveBody {
  @IsString()
  text!: string;
}

export class InteractiveFooter {
  @IsString()
  text!: string;
}

export class ButtonReply {
  @IsString()
  id!: string;

  @IsString()
  title!: string;
}

export class InteractiveButton {
  @IsString()
  type!: 'reply';

  @ValidateNested()
  @Type(() => ButtonReply)
  reply!: ButtonReply;
}

export class SectionRow {
  @IsString()
  id!: string;

  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class InteractiveSection {
  @IsString()
  title!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SectionRow)
  rows!: SectionRow[];
}

export class InteractiveAction {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InteractiveButton)
  buttons?: InteractiveButton[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InteractiveSection)
  sections?: InteractiveSection[];

  @IsOptional()
  @IsString()
  button?: string;
}

export class InteractiveTemplateData {
  @IsEnum(['list', 'buttons'])
  type!: 'list' | 'buttons';

  @IsOptional()
  @ValidateNested()
  @Type(() => InteractiveHeader)
  header?: InteractiveHeader;

  @ValidateNested()
  @Type(() => InteractiveBody)
  body!: InteractiveBody;

  @IsOptional()
  @ValidateNested()
  @Type(() => InteractiveFooter)
  footer?: InteractiveFooter;

  @ValidateNested()
  @Type(() => InteractiveAction)
  action!: InteractiveAction;
}

export class CreateTemplateDto {
  @IsString()
  name!: string;

  @IsEnum(TemplateType)
  type!: TemplateType;

  @IsString()
  body!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsString()
  mediaType?: string;

  @IsOptional()
  @IsObject()
  interactiveData?: InteractiveTemplateData;
}

export class UpdateTemplateDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsString()
  mediaType?: string;

  @IsOptional()
  @IsObject()
  interactiveData?: InteractiveTemplateData;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}



export class RenderTemplateDto {
  @IsString()
  templateId!: string;

  @IsObject()
  variables!: Record<string, any>;
}

export class PreviewTemplateDto {
  @IsString()
  templateId!: string;

  @IsArray()
  @IsObject({ each: true })
  sampleData!: Record<string, any>[];
}

export class TemplateFiltersDto {
  @IsOptional()
  @IsEnum(TemplateType)
  type?: TemplateType;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  offset?: string;
}