import { Router } from "express";
import { MessageController } from "../controllers/MessageController";

const router = Router();
const messageController = new MessageController();

// Message operations
router.get("/:userId", messageController.getMessages.bind(messageController));
router.get("/:userId/:messageId", messageController.getMessage.bind(messageController));
router.delete("/:userId/:messageId", messageController.deleteMessage.bind(messageController));

// Conversation operations
router.get("/:userId/conversations/:phoneNumber", messageController.getConversationMessages.bind(messageController));

// Message utilities
router.get("/:userId/stats", messageController.getMessageStats.bind(messageController));
router.get("/:userId/search", messageController.searchMessages.bind(messageController));
router.put("/:userId/read", messageController.markAsRead.bind(messageController));

export default router;