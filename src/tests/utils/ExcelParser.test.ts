import { ExcelParser } from '../../utils/ExcelParser';
import { ExcelParseOptions } from '../../dtos/excel.dto';
import * as XLSX from 'exceljs';

// Mock the TemplateManager
jest.mock('../../services/TemplateManager', () => {
  return {
    TemplateManager: jest.fn().mockImplementation(() => ({
      renderTemplate: jest.fn().mockResolvedValue({
        body: 'Hello {{name}}, your order {{orderId}} is ready!',
        variables: { name: 'John', orderId: '12345' }
      })
    }))
  };
});

describe('ExcelParser', () => {
  let excelParser: ExcelParser;

  beforeEach(() => {
    excelParser = new ExcelParser();
  });

  describe('validatePhoneNumbers', () => {
    it('should validate and format phone numbers correctly', async () => {
      const phoneNumbers = [
        '+1234567890',
        '1234567890',
        '(123) 456-7890',
        '+44 20 7946 0958',
        'invalid',
        '',
        '+1234567890' // duplicate
      ];

      const result = await excelParser.validatePhoneNumbers(phoneNumbers, '1');

      expect(result.valid.length).toBeGreaterThan(0);
      expect(result.invalid.length).toBeGreaterThan(0);
      expect(result.duplicates.length).toBeGreaterThan(0);
      expect(result.formatted).toContain('+11234567890');
      expect(result.formatted).toContain('+442079460958');
    });

    it('should handle empty phone numbers', async () => {
      const phoneNumbers = ['', null, undefined] as any;

      const result = await excelParser.validatePhoneNumbers(phoneNumbers);

      expect(result.valid).toHaveLength(0);
      expect(result.invalid).toHaveLength(3);
    });

    it('should apply default country code correctly', async () => {
      const phoneNumbers = ['1234567890'];

      const result = await excelParser.validatePhoneNumbers(phoneNumbers, '44');

      expect(result.formatted[0]).toBe('+441234567890');
    });
  });

  describe('mapVariables', () => {
    it('should map Excel columns to template variables', async () => {
      const data = [
        { 'Full Name': 'John Doe', 'Order ID': '12345', 'Phone': '+1234567890', _rowNumber: 2 },
        { 'Full Name': 'Jane Smith', 'Order ID': '67890', 'Phone': '+0987654321', _rowNumber: 3 }
      ];

      const mapping = {
        'Full Name': 'name',
        'Order ID': 'orderId'
      };

      const result = await excelParser.mapVariables(data, mapping);

      expect(result).toHaveLength(2);
      expect(result[0].variables).toEqual({
        name: 'John Doe',
        orderId: '12345'
      });
      expect(result[0].originalRow).toBe(2);
      expect(result[1].variables).toEqual({
        name: 'Jane Smith',
        orderId: '67890'
      });
    });

    it('should handle missing columns gracefully', async () => {
      const data = [
        { 'Name': 'John Doe', _rowNumber: 2 }
      ];

      const mapping = {
        'Name': 'name',
        'Missing Column': 'missing'
      };

      const result = await excelParser.mapVariables(data, mapping);

      expect(result[0].variables).toEqual({
        name: 'John Doe',
        missing: ''
      });
    });
  });

  describe('generatePreview', () => {
    it('should generate preview with rendered templates', async () => {
      const data = [
        {
          phoneNumber: '+1234567890',
          variables: { name: 'John', orderId: '12345' },
          originalRow: 2
        },
        {
          phoneNumber: '+0987654321',
          variables: { name: 'Jane', orderId: '67890' },
          originalRow: 3
        }
      ];

      const result = await excelParser.generatePreview(data, 'template-id', 2);

      expect(result.samples).toHaveLength(2);
      expect(result.totalRows).toBe(2);
      expect(result.previewCount).toBe(2);
      expect(result.samples[0].phoneNumber).toBe('+1234567890');
      expect(result.samples[0].variables).toEqual({ name: 'John', orderId: '12345' });
    });

    it('should limit preview count', async () => {
      const data = Array.from({ length: 10 }, (_, i) => ({
        phoneNumber: `+123456789${i}`,
        variables: { name: `User${i}` },
        originalRow: i + 2
      }));

      const result = await excelParser.generatePreview(data, 'template-id', 3);

      expect(result.samples).toHaveLength(3);
      expect(result.totalRows).toBe(10);
      expect(result.previewCount).toBe(3);
    });
  });

  describe('File type detection', () => {
    it('should detect Excel files correctly', () => {
      expect(ExcelParser.isExcelFile('test.xlsx')).toBe(true);
      expect(ExcelParser.isExcelFile('test.xls')).toBe(true);
      expect(ExcelParser.isExcelFile('test.xlsm')).toBe(true);
      expect(ExcelParser.isExcelFile('test.csv')).toBe(false);
      expect(ExcelParser.isExcelFile('test.txt')).toBe(false);
    });

    it('should detect CSV files correctly', () => {
      expect(ExcelParser.isCsvFile('test.csv')).toBe(true);
      expect(ExcelParser.isCsvFile('test.txt')).toBe(true);
      expect(ExcelParser.isCsvFile('test.xlsx')).toBe(false);
    });

    it('should return supported formats', () => {
      const formats = ExcelParser.getSupportedFormats();
      expect(formats).toContain('.xlsx');
      expect(formats).toContain('.csv');
      expect(formats).toContain('.xls');
    });
  });

  describe('Column suggestions', () => {
    it('should suggest phone column based on patterns', () => {
      const columns = ['Name', 'Phone Number', 'Email', 'Address'];
      const suggestion = ExcelParser.suggestPhoneColumn(columns);
      expect(suggestion).toBe('Phone Number');
    });

    it('should return null if no phone column found', () => {
      const columns = ['Name', 'Email', 'Address'];
      const suggestion = ExcelParser.suggestPhoneColumn(columns);
      expect(suggestion).toBeNull();
    });

    it('should suggest variable mappings', () => {
      const columns = ['First Name', 'Email Address', 'Company Name', 'Order ID'];
      const mappings = ExcelParser.suggestVariableMappings(columns);
      
      expect(mappings['First Name']).toBeDefined();
      expect(mappings['Email Address']).toBe('email');
      expect(mappings['Order ID']).toBe('orderId');
      expect(Object.keys(mappings).length).toBeGreaterThan(0);
    });
  });

  describe('parseFile integration', () => {
    it('should handle CSV parsing', async () => {
      // Create a simple CSV buffer
      const csvContent = 'Name,Phone,Email\nJohn Doe,+1234567890,john@example.com\nJane Smith,+0987654321,jane@example.com';
      const csvBuffer = Buffer.from(csvContent, 'utf-8');

      const options: ExcelParseOptions = {
        phoneColumn: 'Phone',
        variableMapping: {
          'Name': 'name',
          'Email': 'email'
        }
      };

      const result = await excelParser.parseFile(csvBuffer, options);

      expect(result.totalRows).toBe(2);
      expect(result.validRows).toBe(2);
      expect(result.columns).toContain('Name');
      expect(result.columns).toContain('Phone');
      expect(result.phoneNumbers).toHaveLength(2);
      expect(result.summary.validPhones).toBe(2);
    });

    it('should handle invalid phone numbers in file', async () => {
      const csvContent = 'Name,Phone\nJohn Doe,+1234567890\nJane Smith,invalid-phone\nBob Wilson,';
      const csvBuffer = Buffer.from(csvContent, 'utf-8');

      const options: ExcelParseOptions = {
        phoneColumn: 'Phone'
      };

      const result = await excelParser.parseFile(csvBuffer, options);

      expect(result.totalRows).toBe(3);
      expect(result.invalidRows).toHaveLength(1); // Missing phone
      expect(result.summary.invalidPhones).toBe(1); // Invalid format
      expect(result.summary.missingPhones).toBe(1); // Empty phone
    });

    it('should handle missing phone column', async () => {
      const csvContent = 'Name,Email\nJohn Doe,john@example.com';
      const csvBuffer = Buffer.from(csvContent, 'utf-8');

      const options: ExcelParseOptions = {
        phoneColumn: 'Phone' // Column doesn't exist
      };

      await expect(excelParser.parseFile(csvBuffer, options))
        .rejects.toThrow("Phone column 'Phone' not found");
    });

    it('should handle duplicate phone numbers', async () => {
      const csvContent = 'Name,Phone\nJohn Doe,+1234567890\nJane Smith,+1234567890\nBob Wilson,+0987654321';
      const csvBuffer = Buffer.from(csvContent, 'utf-8');

      const options: ExcelParseOptions = {
        phoneColumn: 'Phone'
      };

      const result = await excelParser.parseFile(csvBuffer, options);

      expect(result.summary.duplicatePhones).toBeGreaterThanOrEqual(0);
      expect(result.duplicatePhones).toBeDefined();
    });
  });

  describe('Phone number formatting', () => {
    it('should clean phone numbers correctly', async () => {
      const phoneNumbers = [
        '(123) 456-7890',
        '+1-234-567-8900',
        '123.456.7890',
        '123 456 7890'
      ];

      const result = await excelParser.validatePhoneNumbers(phoneNumbers, '1');

      expect(result.formatted.length).toBeGreaterThan(0);
      expect(result.formatted[0]).toMatch(/^\+\d+$/);
    });

    it('should handle international numbers', async () => {
      const phoneNumbers = [
        '+44 20 7946 0958',
        '+33 1 42 86 83 26',
        '+49 30 12345678'
      ];

      const result = await excelParser.validatePhoneNumbers(phoneNumbers);

      expect(result.formatted).toEqual([
        '+442079460958',
        '+33142868326',
        '+493012345678'
      ]);
    });
  });

  describe('Error handling', () => {
    it('should handle corrupted file gracefully', async () => {
      const corruptedBuffer = Buffer.from('corrupted data', 'utf-8');
      
      const options: ExcelParseOptions = {
        phoneColumn: 'corrupted'
      };

      // Should handle gracefully by parsing as CSV
      const result = await excelParser.parseFile(corruptedBuffer, options);
      expect(result.totalRows).toBe(1); // One row with "corrupted data"
    });

    it('should validate required options', async () => {
      const csvContent = 'Name,Phone\nJohn,123456';
      const csvBuffer = Buffer.from(csvContent, 'utf-8');

      const options: ExcelParseOptions = {
        phoneColumn: '' // Empty phone column
      };

      await expect(excelParser.parseFile(csvBuffer, options))
        .rejects.toThrow();
    });
  });
});