import { Router } from "express";
import { WhatsAppController} from "../controllers/WhatsAppController";

const router = Router();
const whatsappController = new WhatsAppController();

// Session Management
router.post("/login", whatsappController.login.bind(whatsappController));
router.get("/qr/:userId", whatsappController.getQR.bind(whatsappController));
router.get("/status/:userId", whatsappController.getStatus.bind(whatsappController));
router.delete("/logout/:userId", whatsappController.logout.bind(whatsappController));
router.post("/reset/:userId", whatsappController.resetAuthState.bind(whatsappController));

// Messaging
router.post("/send/:userId", whatsappController.sendMessage.bind(whatsappController));
router.post("/media/:userId", whatsappController.sendMedia.bind(whatsappController));
router.post("/interactive/:userId", whatsappController.sendInteractive.bind(whatsappController));
router.post("/location/:userId", whatsappController.sendLocation.bind(whatsappController));
router.post("/contact/:userId", whatsappController.sendContact.bind(whatsappController));
router.post("/reaction/:userId", whatsappController.sendReaction.bind(whatsappController));

// Synchronization
router.post("/sync/chats/:userId", whatsappController.syncChats.bind(whatsappController));
router.post("/sync/contacts/:userId", whatsappController.syncContacts.bind(whatsappController));
router.post("/sync/groups/:userId", whatsappController.syncGroups.bind(whatsappController));
router.post("/sync/history/:userId", whatsappController.syncHistory.bind(whatsappController));

// Utilities
router.post("/check/:userId", whatsappController.checkWhatsAppNumber.bind(whatsappController));
router.post("/profile/:userId", whatsappController.getProfilePicture.bind(whatsappController));
router.post("/business/:userId", whatsappController.getBusinessProfile.bind(whatsappController));

// Session Management
router.post("/cleanup/:userId", whatsappController.cleanupSession.bind(whatsappController));

router.post("/connection/:userId", whatsappController.reStoreSession.bind(whatsappController));

export default router;