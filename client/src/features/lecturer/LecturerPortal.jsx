import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../lib/api";
import { Alert } from "../../components/ui/Alert";
import { LecturerLayout } from "./LecturerLayout";
import { LecturerCoursesView } from "./LecturerCoursesView";
import { CourseDetailView } from "./CourseDetailView";
import { AttendanceSessionView } from "./AttendanceSessionView";
import { CreateCourseModal } from "./CreateCourseModal";
import { DeleteCourseModal } from "./DeleteCourseModal";

export function LecturerPortal() {
  const [courses, setCourses] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState({ tone: "success", message: "" });

  // Navigation: { view: "home" | "course" | "attendance", courseId: string | null, tab: "sessions" | "students", sessionId: string | null }
  const [route, setRoute] = useState({
    view: "home",
    courseId: null,
    tab: "sessions",
    sessionId: null,
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const notify = useCallback((message, tone = "success") => {
    setNotice({ tone, message });
  }, []);

  const loadCoursesAndClasses = useCallback(async () => {
    setLoading(true);
    try {
      const [classesRes, coursesRes] = await Promise.all([
        api.get("/api/student-classes"),
        api.get("/api/course-sections"),
      ]);
      setClasses(classesRes.classes || []);
      setCourses(coursesRes.courseSections || []);
    } catch (err) {
      notify(err.message || "Chưa tải được dữ liệu giảng viên.", "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadCoursesAndClasses();
  }, [loadCoursesAndClasses]);

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === route.courseId) || null,
    [courses, route.courseId]
  );

  const goHome = useCallback((message = "") => {
    setRoute({ view: "home", courseId: null, tab: "sessions", sessionId: null });
    if (message) setNotice({ tone: "success", message });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openCourse = useCallback((courseId, tab = "sessions", message = "") => {
    setRoute({ view: "course", courseId, tab, sessionId: null });
    if (message) setNotice({ tone: "success", message });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openSession = useCallback((sessionId) => {
    setRoute((prev) => ({
      ...prev,
      view: "attendance",
      sessionId,
    }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openCourseSession = useCallback((courseId, sessionId) => {
    setRoute({
      view: "attendance",
      courseId,
      tab: "sessions",
      sessionId,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <LecturerLayout isHome={route.view === "home"} onGoHome={() => goHome()}>
      {notice.message ? (
        <div className="mb-5">
          <Alert
            tone={notice.tone}
            message={notice.message}
            onDismiss={() => setNotice({ tone: "success", message: "" })}
          />
        </div>
      ) : null}

      {route.view === "attendance" && activeCourse && route.sessionId ? (
        <AttendanceSessionView
          course={activeCourse}
          sessionId={route.sessionId}
          onBackToSessions={() => openCourse(activeCourse.id, "sessions")}
          onNotify={notify}
          onReloadCourses={loadCoursesAndClasses}
        />
      ) : route.view === "course" && activeCourse ? (
        <CourseDetailView
          course={activeCourse}
          classes={classes}
          activeTab={route.tab}
          onTabChange={(tab) => setRoute((prev) => ({ ...prev, tab }))}
          onBackHome={() => goHome()}
          onOpenSession={openSession}
          onReloadCourses={loadCoursesAndClasses}
          onNotify={notify}
        />
      ) : (
        <LecturerCoursesView
          courses={courses}
          loading={loading}
          onReload={loadCoursesAndClasses}
          onCreateCourse={() => setCreateOpen(true)}
          onOpenCourse={openCourse}
          onOpenSession={openCourseSession}
          onDeleteCourse={setDeleteTarget}
        />
      )}

      <CreateCourseModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        courses={courses}
        classes={classes}
        onReloadCourses={loadCoursesAndClasses}
        onOpenCourse={openCourse}
      />

      <DeleteCourseModal
        course={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onDeleted={async (msg) => {
          await loadCoursesAndClasses();
          notify(msg);
        }}
      />
    </LecturerLayout>
  );
}
