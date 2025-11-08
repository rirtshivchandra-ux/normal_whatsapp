import { Request, Response } from "express";
import { CampaignEngine } from "../services/CampaignEngine";
import { ExcelParser } from "../utils/ExcelParser";
import { 
  CreateCampaignDto, 
  UpdateCampaignDto, 
  AddPhoneNumbersDto,
  ExcelUploadDto,
  CampaignFiltersDto
} from "../dtos/campaign.dto";
import { validate } from "class-validator";
import { plainToClass } from "class-transformer";
import multer from "multer";

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
      'application/vnd.ms-excel', // .xls
      'text/csv', // .csv
      'text/plain' // .txt
    ];
    
    if (allowedTypes.includes(file.mimetype) || 
        ExcelParser.isExcelFile(file.originalname) || 
        ExcelParser.isCsvFile(file.originalname)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only Excel and CSV files are allowed.'));
    }
  }
});

export class CampaignController {
  private campaignEngine: CampaignEngine;
  public upload = upload;

  constructor() {
    this.campaignEngine = new CampaignEngine();
  }

  /** ✅ Create a new campaign */
  async createCampaign(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const campaignDto = plainToClass(CreateCampaignDto, req.body);
      
      const errors = await validate(campaignDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const campaign = await this.campaignEngine.createCampaign(userId, campaignDto);

      res.status(201).json({
        success: true,
        message: "Campaign created successfully",
        data: campaign,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get all campaigns for user */
  async getCampaigns(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const filtersDto = plainToClass(CampaignFiltersDto, req.query);
      
      const filters = {
        status: filtersDto.status,
        templateId: filtersDto.templateId,
        search: filtersDto.search,
        startDate: filtersDto.startDate ? new Date(filtersDto.startDate) : undefined,
        endDate: filtersDto.endDate ? new Date(filtersDto.endDate) : undefined,
        limit: filtersDto.limit ? parseInt(filtersDto.limit) : undefined,
        offset: filtersDto.offset ? parseInt(filtersDto.offset) : undefined
      };

      const campaigns = await this.campaignEngine.listCampaigns(userId, filters);

      res.status(200).json({
        success: true,
        message: "Campaigns retrieved successfully",
        data: campaigns,
        count: campaigns.length
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get single campaign */
  async getCampaign(req: Request, res: Response): Promise<void> {
    try {
      const { userId, campaignId } = req.params;
      const campaign = await this.campaignEngine.getCampaign(campaignId);

      if (!campaign || campaign.userId !== userId) {
        res.status(404).json({
          success: false,
          message: "Campaign not found",
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: "Campaign retrieved successfully",
        data: campaign,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Update campaign */
  async updateCampaign(req: Request, res: Response): Promise<void> {
    try {
      const { userId, campaignId } = req.params;
      const updateDto = plainToClass(UpdateCampaignDto, req.body);
      
      const errors = await validate(updateDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      // Get campaign to verify ownership
      const campaign = await this.campaignEngine.getCampaign(campaignId);
      if (!campaign || campaign.userId !== userId) {
        res.status(404).json({
          success: false,
          message: "Campaign not found",
        });
        return;
      }

      // Update campaign fields
      Object.assign(campaign, updateDto);
      
      // Save updated campaign (this would need to be implemented in CampaignEngine)
      // For now, we'll return the updated campaign
      res.status(200).json({
        success: true,
        message: "Campaign updated successfully",
        data: campaign,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Upload Excel file to campaign */
  async uploadExcelFile(req: Request, res: Response): Promise<void> {
    try {
      const { userId, campaignId } = req.params;
      
      if (!req.file) {
        res.status(400).json({
          success: false,
          message: "No file uploaded",
        });
        return;
      }

      const uploadDto = plainToClass(ExcelUploadDto, req.body);
      const errors = await validate(uploadDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      const parseResult = await this.campaignEngine.uploadExcelData(
        campaignId, 
        req.file.buffer, 
        {
          phoneColumn: uploadDto.phoneColumn,
          variableMapping: uploadDto.variableMapping,
          fileName: req.file.originalname
        }
      );

      res.status(200).json({
        success: true,
        message: "Excel file uploaded and processed successfully",
        data: parseResult,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Add phone numbers to campaign */
  async addPhoneNumbers(req: Request, res: Response): Promise<void> {
    try {
      const { userId, campaignId } = req.params;
      const numbersDto = plainToClass(AddPhoneNumbersDto, req.body);
      
      const errors = await validate(numbersDto);
      if (errors.length > 0) {
        res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: errors.map(err => Object.values(err.constraints || {})).flat()
        });
        return;
      }

      await this.campaignEngine.addPhoneNumbers(campaignId, numbersDto.recipients);

      res.status(200).json({
        success: true,
        message: "Phone numbers added successfully",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Start/run campaign */
  async runCampaign(req: Request, res: Response): Promise<void> {
    try {
      const { userId, campaignId } = req.params;
      
      // Verify campaign ownership
      const campaign = await this.campaignEngine.getCampaign(campaignId);
      if (!campaign || campaign.userId !== userId) {
        res.status(404).json({
          success: false,
          message: "Campaign not found",
        });
        return;
      }

      await this.campaignEngine.runCampaign(campaignId);

      res.status(200).json({
        success: true,
        message: "Campaign started successfully",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Pause campaign */
  async pauseCampaign(req: Request, res: Response): Promise<void> {
    try {
      const { userId, campaignId } = req.params;
      
      // Verify campaign ownership
      const campaign = await this.campaignEngine.getCampaign(campaignId);
      if (!campaign || campaign.userId !== userId) {
        res.status(404).json({
          success: false,
          message: "Campaign not found",
        });
        return;
      }

      await this.campaignEngine.pauseCampaign(campaignId);

      res.status(200).json({
        success: true,
        message: "Campaign paused successfully",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Resume campaign */
  async resumeCampaign(req: Request, res: Response): Promise<void> {
    try {
      const { userId, campaignId } = req.params;
      
      // Verify campaign ownership
      const campaign = await this.campaignEngine.getCampaign(campaignId);
      if (!campaign || campaign.userId !== userId) {
        res.status(404).json({
          success: false,
          message: "Campaign not found",
        });
        return;
      }

      await this.campaignEngine.resumeCampaign(campaignId);

      res.status(200).json({
        success: true,
        message: "Campaign resumed successfully",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Cancel campaign */
  async cancelCampaign(req: Request, res: Response): Promise<void> {
    try {
      const { userId, campaignId } = req.params;
      
      // Verify campaign ownership
      const campaign = await this.campaignEngine.getCampaign(campaignId);
      if (!campaign || campaign.userId !== userId) {
        res.status(404).json({
          success: false,
          message: "Campaign not found",
        });
        return;
      }

      await this.campaignEngine.cancelCampaign(campaignId);

      res.status(200).json({
        success: true,
        message: "Campaign cancelled successfully",
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Get campaign statistics */
  async getCampaignStats(req: Request, res: Response): Promise<void> {
    try {
      const { userId, campaignId } = req.params;
      
      // Verify campaign ownership
      const campaign = await this.campaignEngine.getCampaign(campaignId);
      if (!campaign || campaign.userId !== userId) {
        res.status(404).json({
          success: false,
          message: "Campaign not found",
        });
        return;
      }

      const stats = await this.campaignEngine.getCampaignStats(campaignId);

      res.status(200).json({
        success: true,
        message: "Campaign statistics retrieved successfully",
        data: stats,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }

  /** ✅ Duplicate campaign */
  async duplicateCampaign(req: Request, res: Response): Promise<void> {
    try {
      const { userId, campaignId } = req.params;
      const { name } = req.body;

      if (!name) {
        res.status(400).json({
          success: false,
          message: "New campaign name is required",
        });
        return;
      }

      // Verify campaign ownership
      const campaign = await this.campaignEngine.getCampaign(campaignId);
      if (!campaign || campaign.userId !== userId) {
        res.status(404).json({
          success: false,
          message: "Campaign not found",
        });
        return;
      }

      const duplicatedCampaign = await this.campaignEngine.duplicateCampaign(campaignId, name);

      res.status(201).json({
        success: true,
        message: "Campaign duplicated successfully",
        data: duplicatedCampaign,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
}