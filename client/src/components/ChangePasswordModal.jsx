import { useState } from "react";
import { Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Modal } from "./ui/Modal";
import { Alert } from "./ui/Alert";

function PasswordField({ id, label, value, onChange, minLength, autoComplete }) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-[#152a42]">
        {label}
      </label>
      <div className="relative">
        <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4e647b]" />
        <input
          id={id}
          type={visible ? "text" : "password"}
          required
          minLength={minLength}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          placeholder="••••••••"
          className="min-h-[42px] w-full rounded-[9px] border border-[#c6d4e4] bg-white py-2 pl-9 pr-10 text-sm text-[#152a42] outline-none transition placeholder:text-[#94a3b8] focus:border-[#0759a2] focus:ring-2 focus:ring-[#0759a2]/20"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[#4e647b] transition hover:bg-slate-100 hover:text-[#152a42]"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export function ChangePasswordModal({ open, onClose, title = "Đổi mật khẩu tài khoản" }) {
  const { refreshUser } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function reset() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await api.patch("/api/auth/password", {
        currentPassword,
        newPassword,
        confirmPassword,
      });
      reset();
      onClose();
      await refreshUser();
    } catch (err) {
      setError(err.message || "Không thể đổi mật khẩu.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      icon={KeyRound}
      title={title}
      subtitle="Sau khi đổi mật khẩu thành công, phiên đăng nhập hiện tại sẽ kết thúc để bạn đăng nhập lại."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Alert tone="error" message={error} onDismiss={() => setError("")} />

        <PasswordField
          id="cp-current"
          label="Mật khẩu hiện tại"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />

        <PasswordField
          id="cp-new"
          label="Mật khẩu mới (tối thiểu 8 ký tự)"
          minLength={8}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />

        <PasswordField
          id="cp-confirm"
          label="Xác nhận mật khẩu mới"
          minLength={8}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              reset();
              onClose();
            }}
            className="min-h-[42px] rounded-[9px] border border-[#c6d4e4] bg-white px-4 py-2 text-sm font-semibold text-[#152a42] transition hover:bg-[#edf4fb]"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[42px] rounded-[9px] bg-[#0759a2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#064985] disabled:opacity-60"
          >
            {submitting ? "Đang lưu..." : "Lưu mật khẩu"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
