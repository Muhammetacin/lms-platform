import { progressCount, progressStatus, type CourseProgress } from "@/lib/learning-progress";
import { readInterfaceLanguage } from "@/lib/interface-language-server";

export async function LearnerCourseProgress({ progress }: { progress: CourseProgress }) {
  const language = await readInterfaceLanguage();
  const turkish = language === "tr";
  const status = turkish
    ? progress.completed === 0 ? "Başlanmadı" : progress.completed === progress.total ? "Tamamlandı" : "Devam ediyor"
    : progressStatus(progress);
  const count = turkish ? `${progress.total} dersten ${progress.completed} tanesi tamamlandı` : progressCount(progress);
  return (
    <div className="learner-course-progress">
      <p><strong>{status}</strong> · {count}</p>
      {progress.total > 0 ? (
        <progress value={progress.completed} max={progress.total} aria-label={turkish ? "Tamamlanan dersler" : "Afgeronde lessen"} />
      ) : null}
    </div>
  );
}
