import express from "express";
import controller from "../controllers/LiveGame";
import stream from "../controllers/LiveStream";

const router = express.Router();

router.get("/list", controller.list);
router.post("/time", controller.time);
router.post("/create", controller.create);
router.post("/peek", controller.peek);
router.post("/join", controller.join);
router.get("/:id", controller.read);
router.post("/:id/wait", controller.wait);
router.post("/:id/sync", controller.sync);
router.post("/:id/bind", controller.bind);
router.post("/:id/claim", controller.claim);
router.post("/:id/release", controller.release);
router.post("/:id/finish", controller.finish);
router.post("/:id/kick", controller.kick);
router.post("/:id/leave", controller.leave);
router.post("/:id/stream/start", stream.start);
router.post("/:id/stream/stop", stream.stop);
router.post("/:id/stream/poll", stream.poll);
router.post("/:id/stream/answer", stream.answer);
router.post("/:id/stream/join", stream.join);
router.post("/:id/stream/answered", stream.answered);

export = router;
