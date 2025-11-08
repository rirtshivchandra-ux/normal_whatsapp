import { IsString, IsOptional, IsObject, IsArray, IsBoolean, IsNumber } from 'class-validator';
import { Transform } from 'class-transformer';

export class ParseExcelDto {
  @IsString()
  phoneColumn!: string;

  @IsOptional()
  @IsObject()
  variableMapping?: Record<string, string>; // Excel column -> template variable

  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  skipHeader?: boolean;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value))
  startRow?: number;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value))
  endRow?: number;

  @IsOptional()
  @IsString()
  sheetName?: string;
}

export class ValidatePhoneNumbersDto {
  @IsArray()
  @IsString({ each: true })
  phoneNumbers!: string[];

  @IsOptional()
  @IsString()
  defaultCountryCode?: string;
}

export class MapVariablesDto {
  @IsArray()
  data!: any[];

  @IsObject()
  mapping!: Record<string, string>; // Excel column -> template variable
}

export class GeneratePreviewDto {
  @IsArray()
  data!: any[];

  @IsString()
  templateId!: string;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => parseInt(value))
  count?: number;
}

export interface ExcelParseOptions {
  phoneColumn: string;
  variableMapping?: Record<string, string>;
  skipHeader?: boolean;
  startRow?: number;
  endRow?: number;
  sheetName?: string;
}

export interface ValidationResult {
  valid: string[];
  invalid: Array<{
    phoneNumber: string;
    errors: string[];
  }>;
  duplicates: string[];
  formatted: string[];
}

export interface MappedData {
  phoneNumber: string;
  variables: Record<string, any>;
  originalRow: number;
}

export interface PreviewResult {
  samples: Array<{
    phoneNumber: string;
    variables: Record<string, any>;
    renderedMessage: string;
    originalRow: number;
  }>;
  totalRows: number;
  previewCount: number;
}

export interface InvalidRow {
  row: number;
  data: any;
  errors: string[];
}

export interface ExcelParseResult {
  totalRows: number;
  validRows: number;
  invalidRows: InvalidRow[];
  phoneNumbers: string[];
  variables: Record<string, any>[];
  columns: string[];
  duplicatePhones: string[];
  summary: {
    totalProcessed: number;
    validPhones: number;
    invalidPhones: number;
    duplicatePhones: number;
    missingPhones: number;
  };
}