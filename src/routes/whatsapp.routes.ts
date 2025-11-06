import { Router } from "express";
import { WhatsAppController} from "../controllers/WhatsAppController";

const router = Router();
const whatsappController = new WhatsAppController();

router.post("/login", whatsappController.login.bind(whatsappController));
router.get("/qr/:userId", whatsappController.getQR.bind(whatsappController));
router.post("/send/:userId", whatsappController.sendMessage.bind(whatsappController));
router.post("/logout/:userId", whatsappController.logout.bind(whatsappController));
router.get("/status/:userId", whatsappController.getStatus.bind(whatsappController));

export default router;