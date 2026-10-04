function requireRole(...allowedRoles) {
  return function (req, res, next) {
    // requireAuth phải chạy trước để xác minh tài khoản.
    if (!req.authUser) {
      return res.status(401).json({
        message: "Bạn chưa đăng nhập.",
      });
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({
        message: "Bạn không có quyền thực hiện thao tác này.",
      });
    }

    next();
  };
}

module.exports = { requireRole };