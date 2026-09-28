import express from "express";
import { authenticate, authorize } from "../middleware/auth";
import { catchAsync } from "../utils/errors";
import {
  generateCertificate,
  autoGenerateCertificate,
  getUserCertificates,
  getCertificateById,
  verifyCertificate,
  revokeCertificate,
} from "../controller/certificate.controller";

const router = express.Router();

router.post("/generate", authenticate, catchAsync(generateCertificate));
router.post("/auto-generate", authenticate, catchAsync(autoGenerateCertificate));
router.get("/my", authenticate, catchAsync(getUserCertificates));
router.get("/verify/:certificateNumber", catchAsync(verifyCertificate));
router.post("/:id/revoke", authenticate, authorize("ADMIN"), catchAsync(revokeCertificate));
router.get("/:id", authenticate, catchAsync(getCertificateById));

export default router;
