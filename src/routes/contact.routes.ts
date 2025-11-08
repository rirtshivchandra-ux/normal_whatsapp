import { Router } from "express";
import { ContactController } from "../controllers/ContactController";

const router = Router();
const contactController = new ContactController();

// Contact operations
router.get("/:userId", contactController.getContacts.bind(contactController));
router.get("/:userId/:contactId", contactController.getContact.bind(contactController));
router.put("/:userId/:contactId", contactController.updateContact.bind(contactController));

// Label management
router.post("/:userId/:contactId/labels", contactController.addLabel.bind(contactController));
router.delete("/:userId/:contactId/labels", contactController.removeLabel.bind(contactController));
router.get("/:userId/labels/:label", contactController.getContactsByLabel.bind(contactController));

export default router;