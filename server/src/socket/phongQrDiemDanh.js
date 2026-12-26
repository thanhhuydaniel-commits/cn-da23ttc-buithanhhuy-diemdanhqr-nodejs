const LopHocPhan = require("../models/LopHocPhan");
const DiemDanhSession = require("../models/DiemDanhSession");
const { taoQrDiemDanh } = require("../services/taoMaQrService");
const { QR_INTERVAL_MS } = require("../services/qrTokenService");

const validId = (id) => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id);

function taoPhongQrDiemDanh(io, verifySocket) {
  const states = new Map();

  function stop(state, event, message) {
    if (states.get(state.id) !== state) return;
    states.delete(state.id);
    clearTimeout(state.timer);

    if (event) io.to(state.room).emit(event, { attendanceSessionId: state.id, message });
    for (const socket of state.members) {
      socket.leave(state.room);
      if (socket.data.attendanceSessionId === state.id) delete socket.data.attendanceSessionId;
    }
    state.members.clear();
  }

  function leave(socket) {
    const id = socket.data.attendanceSessionId;
    if (!id) return;

    delete socket.data.attendanceSessionId;
    socket.leave("attendance:" + id);

    const state = states.get(id);
    if (!state) return;
    state.members.delete(socket);
    if (!state.members.size) stop(state);
  }

  async function publish(state) {
    if (state.running) return state.running;

    state.running = (async () => {
      let delay;
      try {
        if (states.get(state.id) !== state) return false;

        const hocPhan = await LopHocPhan.findOne({ _id: state.courseSectionId, lecturerId: state.lecturerId, isActive: true }).lean();
        if (!hocPhan) {
          stop(state, "attendance:error", "Bạn không còn quyền xem lớp này.");
          return false;
        }

        const session = await DiemDanhSession.findOne({ _id: state.id, courseSectionId: state.courseSectionId }).lean();
        if (!session || session.status !== "OPEN") {
          stop(state, "attendance:closed", "Phiên điểm danh đã đóng.");
          return false;
        }

        // Kiểm tra đăng nhập trước khi gửi QR.
        for (const socket of [...state.members]) {
          if (!socket.connected) {
            leave(socket);
            continue;
          }
          try {
            const nguoiDung = await verifySocket(socket, true);
            if (nguoiDung.id !== state.lecturerId) leave(socket);
          } catch (error) {
            socket.emit("auth:error", {
              message: error.data ? error.message : "Không thể xác minh phiên đăng nhập.",
              code: error.data?.code || 500,
            });
            socket.disconnect(true);
          }
        }

        if (states.get(state.id) !== state || !state.members.size) return false;

        // Các tab dùng chung ảnh QR còn hiệu lực.
        if (!state.qr || state.qr.expiresAt <= Date.now()) {
          state.qr = await taoQrDiemDanh(state.id);
        }

        // Kiểm tra lại trạng thái sau khi tạo ảnh.
        const stillOpen = await DiemDanhSession.exists({ _id: state.id, courseSectionId: state.courseSectionId, status: "OPEN" });
        if (states.get(state.id) !== state) return false;
        if (!stillOpen) {
          stop(state, "attendance:closed", "Phiên điểm danh đã đóng.");
          return false;
        }

        if (state.qr.expiresAt <= Date.now()) {
          delay = 20;
          return false;
        }

        io.to(state.room).emit("attendance:qr", {
          ...state.qr,
          serverTime: Date.now(),
          courseSectionId: state.courseSectionId,
          sessionTitle: session.title,
        });
        return true;
      } catch (error) {
        console.error("Lỗi phát QR:", error.name);
        if (states.get(state.id) === state) {
          io.to(state.room).emit("attendance:error", {
            attendanceSessionId: state.id,
            message: "Chưa tạo được QR. Máy chủ sẽ thử lại.",
          });
        }
        delay = 1000;
        return false;
      } finally {
        state.running = null;
        if (states.get(state.id) === state && state.members.size) {
          clearTimeout(state.timer);
          // Canh theo mốc đổi token chung của máy chủ.
          const wait = delay ?? (QR_INTERVAL_MS - (Date.now() % QR_INTERVAL_MS) + 10);
          state.timer = setTimeout(() => publish(state), wait);
        }
      }
    })();

    return state.running;
  }

  function registerSocket(socket) {
    let joining = false;
    let revision = 0;

    socket.on("attendance:join", async (data, callback) => {
      if (typeof callback !== "function") return;
      if (joining) return callback({ ok: false, message: "Đang xử lý yêu cầu trước." });

      const courseSectionId = data?.courseSectionId;
      const sessionId = data?.attendanceSessionId;
      if (!validId(courseSectionId) || !validId(sessionId)) {
        return callback({ ok: false, code: 400, message: "ID không hợp lệ." });
      }

      joining = true;
      const turn = ++revision;
      try {
        const nguoiDung = await verifySocket(socket, true);
        const hocPhan = await LopHocPhan.findOne({ _id: courseSectionId, lecturerId: nguoiDung.id, isActive: true }).lean();
        if (!hocPhan) return callback({ ok: false, code: 404, message: "Không tìm thấy lớp của bạn." });

        const session = await DiemDanhSession.findOne({ _id: sessionId, courseSectionId: hocPhan._id }).lean();
        if (!session || session.status !== "OPEN") {
          return callback({ ok: false, code: 409, message: "Không tìm thấy phiên đang mở." });
        }
        if (!socket.connected || turn !== revision) return;

        leave(socket);

        const id = session._id.toString();
        let state = states.get(id);
        if (!state) {
          state = {
            id,
            courseSectionId: hocPhan._id.toString(),
            lecturerId: nguoiDung.id,
            room: "attendance:" + id,
            members: new Set(),
            timer: null,
            running: null,
            qr: null,
          };
          states.set(id, state);
        }

        await socket.join(state.room);
        if (!socket.connected || turn !== revision || states.get(id) !== state) {
          socket.leave(state.room);
          if (!state.members.size) stop(state);
          return;
        }

        socket.data.attendanceSessionId = id;
        state.members.add(socket);
        await publish(state);

        if (socket.connected && turn === revision) {
          callback({
            ok: states.get(id) === state,
            attendanceSessionId: id,
            message: states.get(id) === state ? "Đã vào room của phiên." : "Phiên không còn khả dụng.",
          });
        }
      } catch (error) {
        callback({ ok: false, code: error.data?.code || 500, message: error.data ? error.message : "Không thể vào phiên." });
        if (error.data?.code === 401 || error.data?.code === 403) socket.disconnect(true);
      } finally {
        joining = false;
      }
    });

    socket.on("attendance:leave", (callback) => {
      revision += 1;
      leave(socket);
      if (typeof callback === "function") callback({ ok: true });
    });

    socket.on("disconnect", () => {
      revision += 1;
      leave(socket);
    });
  }

  function closeSession(sessionId) {
    const state = states.get(sessionId);
    if (state) stop(state, "attendance:closed", "Phiên điểm danh đã đóng.");
  }

  return { registerSocket, closeSession };
}

module.exports = taoPhongQrDiemDanh;