import { Router } from "express";
import { CampaignController } from "../controllers/CampaignController";

const router = Router();
const campaignController = new CampaignController();

// Campaign CRUD operations
router.post("/:userId", campaignController.createCampaign.bind(campaignController));
router.get("/:userId", campaignController.getCampaigns.bind(campaignController));
router.get("/:userId/:campaignId", campaignController.getCampaign.bind(campaignController));
router.put("/:userId/:campaignId", campaignController.updateCampaign.bind(campaignController));

// Campaign data management
router.post("/:userId/:campaignId/upload", 
  campaignController.upload.single('file'),
  campaignController.uploadExcelFile.bind(campaignController)
);
router.post("/:userId/:campaignId/numbers", campaignController.addPhoneNumbers.bind(campaignController));

// Campaign execution control
router.post("/:userId/:campaignId/run", campaignController.runCampaign.bind(campaignController));
router.post("/:userId/:campaignId/pause", campaignController.pauseCampaign.bind(campaignController));
router.post("/:userId/:campaignId/resume", campaignController.resumeCampaign.bind(campaignController));
router.post("/:userId/:campaignId/cancel", campaignController.cancelCampaign.bind(campaignController));

// Campaign analytics and operations
router.get("/:userId/:campaignId/stats", campaignController.getCampaignStats.bind(campaignController));
router.post("/:userId/:campaignId/duplicate", campaignController.duplicateCampaign.bind(campaignController));

export default router;