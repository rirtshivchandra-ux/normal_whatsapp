import * as XLSX from 'exceljs';
import * as Papa from 'papaparse';
import { 
  ExcelParseOptions, 
  ExcelParseResult, 
  ValidationResult, 
  MappedData, 
  PreviewResult, 
  InvalidRow 
} from '../dtos';
import { TemplateManager } from '../services/TemplateManager';

export interface IExcelParser {
  parseFile(file: Buffer, options: ExcelParseOptions): Promise<ExcelParseResult>;
  validatePhoneNumbers(numbers: string[], defaultCountryCode?: string): Promise<ValidationResult>;
  mapVariables(data: any[], mapping: Record<string, string>): Promise<MappedData[]>;
  generatePreview(data: MappedData[], templateId: string, count?: number): Promise<PreviewResult>;
}

export class ExcelParser implements IExcelParser {
  private templateManager: TemplateManager;

  constructor() {
    this.templateManager = new TemplateManager();
  }

  async parseFile(file: Buffer, options: ExcelParseOptions): Promise<ExcelParseResult> {
    try {
      // Determine file type by checking the buffer
      const isExcel = this.isExcelFile(file);
      
      let rawData: any[];
      let columns: string[];

      if (isExcel) {
        const result = await this.parseExcelFile(file, options);
        rawData = result.data;
        columns = result.columns;
      } else {
        const result = await this.parseCsvFile(file, options);
        rawData = result.data;
        columns = result.columns;
      }

      console.log(`📊 Parsed ${rawData.length} rows from ${isExcel ? 'Excel' : 'CSV'} file`);

      // Process the data
      return await this.processData(rawData, columns, options);

    } catch (error) {
      console.error('Excel parsing error:', error);
      throw new Error(`Failed to parse file: ${error}`);
    }
  }

  private async parseExcelFile(file: Buffer, options: ExcelParseOptions): Promise<{ data: any[]; columns: string[] }> {
    const workbook = new XLSX.Workbook();
    await workbook.xlsx.load(file as any);

    // Get the specified worksheet or the first one
    const worksheet = options.sheetName 
      ? workbook.getWorksheet(options.sheetName)
      : workbook.worksheets[0];

    if (!worksheet) {
      throw new Error('Worksheet not found');
    }

    const data: any[] = [];
    const columns: string[] = [];
    
    // Get column headers
    const headerRow = worksheet.getRow(1);
    headerRow.eachCell((cell, colNumber) => {
      columns[colNumber - 1] = String(cell.value || `Column${colNumber}`);
    });

    // Determine row range
    const startRow = options.startRow || (options.skipHeader !== false ? 2 : 1);
    const endRow = options.endRow || worksheet.rowCount;

    // Extract data
    for (let rowNumber = startRow; rowNumber <= endRow; rowNumber++) {
      const row = worksheet.getRow(rowNumber);
      const rowData: any = { _rowNumber: rowNumber };
      
      row.eachCell((cell, colNumber) => {
        const columnName = columns[colNumber - 1];
        if (columnName) {
          rowData[columnName] = this.getCellValue(cell);
        }
      });

      // Only add rows that have some data
      if (Object.keys(rowData).length > 1) { // More than just _rowNumber
        data.push(rowData);
      }
    }

    return { data, columns };
  }

  private async parseCsvFile(file: Buffer, options: ExcelParseOptions): Promise<{ data: any[]; columns: string[] }> {
    const csvText = file.toString('utf-8');
    
    return new Promise((resolve, reject) => {
      Papa.parse(csvText, {
        header: options.skipHeader !== false,
        skipEmptyLines: true,
        transformHeader: (header: string, index: number) => {
          return header.trim() || `Column${index + 1}`;
        },
        transform: (value: string) => {
          return value.trim();
        },
        complete: (results) => {
          if (results.errors.length > 0) {
            console.warn('CSV parsing warnings:', results.errors);
          }

          const data = results.data as any[];
          const columns = results.meta.fields || [];

          // Add row numbers
          data.forEach((row, index) => {
            row._rowNumber = index + (options.skipHeader !== false ? 2 : 1);
          });

          resolve({ data, columns });
        },
        error: (error: any) => {
          reject(new Error(`CSV parsing failed: ${error.message}`));
        }
      });
    });
  }

  private async processData(rawData: any[], columns: string[], options: ExcelParseOptions): Promise<ExcelParseResult> {
    const phoneColumn = options.phoneColumn;
    const invalidRows: InvalidRow[] = [];
    const validData: any[] = [];
    const phoneNumbers: string[] = [];
    const allVariables: Record<string, any>[] = [];

    // Validate phone column exists
    if (!columns.includes(phoneColumn)) {
      throw new Error(`Phone column '${phoneColumn}' not found. Available columns: ${columns.join(', ')}`);
    }

    // Process each row
    for (const row of rawData) {
      const errors: string[] = [];
      const phoneNumber = String(row[phoneColumn] || '').trim();

      // Validate phone number presence
      if (!phoneNumber) {
        errors.push('Phone number is missing');
      }

      // Extract variables
      const variables: Record<string, any> = {};
      if (options.variableMapping) {
        for (const [excelColumn, templateVariable] of Object.entries(options.variableMapping)) {
          if (columns.includes(excelColumn)) {
            variables[templateVariable] = row[excelColumn] || '';
          } else {
            errors.push(`Mapped column '${excelColumn}' not found`);
          }
        }
      }

      if (errors.length > 0) {
        invalidRows.push({
          row: row._rowNumber,
          data: row,
          errors
        });
      } else {
        validData.push(row);
        phoneNumbers.push(phoneNumber);
        allVariables.push(variables);
      }
    }

    // Validate and format phone numbers
    const phoneValidation = await this.validatePhoneNumbers(phoneNumbers);
    
    // Find duplicates
    const duplicatePhones = this.findDuplicates(phoneValidation.formatted);

    // Create summary
    const summary = {
      totalProcessed: rawData.length,
      validPhones: phoneValidation.valid.length,
      invalidPhones: phoneValidation.invalid.length,
      duplicatePhones: duplicatePhones.length,
      missingPhones: rawData.length - phoneNumbers.length
    };

    return {
      totalRows: rawData.length,
      validRows: validData.length,
      invalidRows,
      phoneNumbers: phoneValidation.formatted,
      variables: allVariables,
      columns,
      duplicatePhones,
      summary
    };
  }

  async validatePhoneNumbers(numbers: string[], defaultCountryCode: string = '1'): Promise<ValidationResult> {
    const valid: string[] = [];
    const invalid: Array<{ phoneNumber: string; errors: string[] }> = [];
    const formatted: string[] = [];
    const seen = new Set<string>();
    const duplicates: string[] = [];

    for (const number of numbers) {
      const errors: string[] = [];
      let cleanNumber = this.cleanPhoneNumber(number);

      // Basic validation
      if (!cleanNumber) {
        invalid.push({ phoneNumber: number, errors: ['Empty or invalid phone number'] });
        continue;
      }

      // Format to E.164
      const formattedNumber = this.formatToE164(cleanNumber, defaultCountryCode);
      
      if (!this.isValidE164(formattedNumber)) {
        invalid.push({ phoneNumber: number, errors: ['Invalid phone number format'] });
        continue;
      }

      // Check for duplicates
      if (seen.has(formattedNumber)) {
        duplicates.push(formattedNumber);
      } else {
        seen.add(formattedNumber);
        valid.push(number);
        formatted.push(formattedNumber);
      }
    }

    return { valid, invalid, duplicates, formatted };
  }

  async mapVariables(data: any[], mapping: Record<string, string>): Promise<MappedData[]> {
    const mappedData: MappedData[] = [];

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const variables: Record<string, any> = {};

      // Map variables according to the mapping
      for (const [excelColumn, templateVariable] of Object.entries(mapping)) {
        variables[templateVariable] = row[excelColumn] || '';
      }

      mappedData.push({
        phoneNumber: row.phoneNumber || '',
        variables,
        originalRow: row._rowNumber || i + 1
      });
    }

    return mappedData;
  }

  async generatePreview(data: MappedData[], templateId: string, count: number = 5): Promise<PreviewResult> {
    const previewCount = Math.min(count, data.length);
    const samples: PreviewResult['samples'] = [];

    for (let i = 0; i < previewCount; i++) {
      const item = data[i];
      
      try {
        // Render the template with variables
        const rendered = await this.templateManager.renderTemplate(templateId, item.variables);
        
        samples.push({
          phoneNumber: item.phoneNumber,
          variables: item.variables,
          renderedMessage: rendered.body,
          originalRow: item.originalRow
        });
      } catch (error) {
        samples.push({
          phoneNumber: item.phoneNumber,
          variables: item.variables,
          renderedMessage: `Error rendering template: ${error}`,
          originalRow: item.originalRow
        });
      }
    }

    return {
      samples,
      totalRows: data.length,
      previewCount
    };
  }

  private isExcelFile(buffer: Buffer): boolean {
    // Check for Excel file signatures
    const xlsSignature = Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]);
    const xlsxSignature = Buffer.from([0x50, 0x4B, 0x03, 0x04]);
    
    const header8 = Buffer.from(buffer.slice(0, 8));
    const header4 = Buffer.from(buffer.slice(0, 4));
    
    return header8.equals(xlsSignature) || header4.equals(xlsxSignature);
  }

  private getCellValue(cell: any): any {
    if (cell.value === null || cell.value === undefined) {
      return '';
    }

    // Handle different cell types
    if (typeof cell.value === 'object') {
      // Handle rich text, formulas, etc.
      if (cell.value.richText) {
        return cell.value.richText.map((rt: any) => rt.text).join('');
      }
      if (cell.value.result !== undefined) {
        return cell.value.result;
      }
      if (cell.value.text !== undefined) {
        return cell.value.text;
      }
    }

    return String(cell.value);
  }

  private cleanPhoneNumber(phone: string): string {
    if (!phone) return '';
    
    // Remove all non-digit characters except +
    return phone.replace(/[^\d+]/g, '');
  }

  private formatToE164(phone: string, defaultCountryCode: string): string {
    // Remove any existing + sign
    let cleanPhone = phone.replace(/^\+/, '');
    
    // If phone doesn't start with country code, add default
    if (cleanPhone.length <= 10) {
      cleanPhone = defaultCountryCode + cleanPhone;
    }
    
    return '+' + cleanPhone;
  }

  private isValidE164(phone: string): boolean {
    // E.164 format: +[1-15 digits]
    const e164Regex = /^\+[1-9]\d{1,14}$/;
    return e164Regex.test(phone);
  }

  private findDuplicates(arr: string[]): string[] {
    const seen = new Set<string>();
    const duplicates = new Set<string>();
    
    for (const item of arr) {
      if (seen.has(item)) {
        duplicates.add(item);
      } else {
        seen.add(item);
      }
    }
    
    return Array.from(duplicates);
  }

  // Utility methods for file type detection
  static isExcelFile(filename: string): boolean {
    const excelExtensions = ['.xlsx', '.xls', '.xlsm', '.xlsb'];
    const ext = filename.toLowerCase().substring(filename.lastIndexOf('.'));
    return excelExtensions.includes(ext);
  }

  static isCsvFile(filename: string): boolean {
    const csvExtensions = ['.csv', '.txt'];
    const ext = filename.toLowerCase().substring(filename.lastIndexOf('.'));
    return csvExtensions.includes(ext);
  }

  static getSupportedFormats(): string[] {
    return ['.xlsx', '.xls', '.xlsm', '.csv', '.txt'];
  }

  // Method to get column suggestions based on common patterns
  static suggestPhoneColumn(columns: string[]): string | null {
    const phonePatterns = [
      /phone/i,
      /mobile/i,
      /cell/i,
      /number/i,
      /contact/i,
      /tel/i
    ];

    for (const column of columns) {
      for (const pattern of phonePatterns) {
        if (pattern.test(column)) {
          return column;
        }
      }
    }

    return null;
  }

  // Method to suggest variable mappings based on common patterns
  static suggestVariableMappings(columns: string[]): Record<string, string> {
    const mappings: Record<string, string> = {};
    
    const commonMappings = [
      { patterns: [/name/i, /first.*name/i], variable: 'name' },
      { patterns: [/last.*name/i, /surname/i], variable: 'lastName' },
      { patterns: [/email/i, /mail/i], variable: 'email' },
      { patterns: [/company/i, /organization/i], variable: 'company' },
      { patterns: [/amount/i, /price/i, /cost/i], variable: 'amount' },
      { patterns: [/order/i, /id/i], variable: 'orderId' },
      { patterns: [/address/i, /location/i], variable: 'address' }
    ];

    for (const column of columns) {
      for (const mapping of commonMappings) {
        for (const pattern of mapping.patterns) {
          if (pattern.test(column) && !mappings[column]) {
            mappings[column] = mapping.variable;
            break;
          }
        }
      }
    }

    return mappings;
  }
}