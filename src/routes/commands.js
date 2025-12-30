import express from "express";
import controller from "../controllers/commandController.js";

const router = express.Router();

router.post("/schedule", controller.scheduleCommand);
router.get("/next/:deviceId", controller.pollNextCommand);
router.put("/complete/:commandId", controller.completeCommand);

export default router;
