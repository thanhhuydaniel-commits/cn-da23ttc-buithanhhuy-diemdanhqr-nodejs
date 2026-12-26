const router = require("express").Router();
const { requireAuth } = require("../middleware/auth");
const { requireRole } = require("../middleware/requireRole");
const { tongQuanSinhVien } = require("../controllers/trangSinhVienController");

router.use(requireAuth, requireRole("STUDENT"));
router.get("/overview", tongQuanSinhVien);

module.exports = router;
