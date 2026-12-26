import { StudentProvider, useStudent } from "../../context/StudentContext";
import { StudentLayout } from "./StudentLayout";
import { StudentHomeView } from "./StudentHomeView";
import { StudentScanView } from "./StudentScanView";
import { StudentHistoryView } from "./StudentHistoryView";

function StudentViews() {
  const { activeView } = useStudent();

  return (
    <StudentLayout>
      {activeView === "scan" ? (
        <StudentScanView />
      ) : activeView === "history" ? (
        <StudentHistoryView />
      ) : (
        <StudentHomeView />
      )}
    </StudentLayout>
  );
}

export function StudentPortal() {
  return (
    <StudentProvider>
      <StudentViews />
    </StudentProvider>
  );
}
