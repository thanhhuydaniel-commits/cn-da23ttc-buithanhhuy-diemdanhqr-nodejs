const router = require("express").Router();
const { requireAuth } = require("../middleware/auth");
const { requireRole } = require("../middleware/requireRole");
const { layDanhMucGiangDay } = require("../controllers/danhMucController");
router.get("/", requireAuth, requireRole("ADMIN", "LECTURER"), layDanhMucGiangDay);
module.exports = router;
