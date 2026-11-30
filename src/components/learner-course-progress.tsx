import { interfaceText } from "@/lib/interface-language";
import { progressCount, progressStatus, type CourseProgress } from "@/lib/learning-progress";
import { readInterfaceLanguage } from "@/lib/interface-language-server";

export async function LearnerCourseProgress({ progress }: { progress: CourseProgress }) {
  const language = await readInterfaceLanguage();
  const t = interfaceText(language);
  return (
    <div className="learner-course-progress">
      <p><strong>{progressStatus(progress, language)}</strong> · {progressCount(progress, language)}</p>
      {progress.total > 0 ? (
        <progress value={progress.completed} max={progress.total} aria-label={t("Afgeronde lessen", "Tamamlanan dersler")} />
      ) : null}
    </div>
  );
}
