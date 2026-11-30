import { interfaceText } from "@/lib/interface-language";
import { readInterfaceLanguage } from "@/lib/interface-language-server";
import { notFound, redirect } from "next/navigation";
import {
  AccessUnavailableView,
  AdminDataUnavailableView,
} from "@/components/admin-portal-view";
import { CourseDeleteControl } from "@/components/course-delete-control";
import { CourseForm } from "@/components/course-form";
import { CourseManagementDetailView } from "@/components/course-management-view";
import { CourseAwardControl } from "@/components/course-award-control";
import { CourseBuilder } from "@/components/course-builder";
import { CourseCatalogControl } from "@/components/course-catalog-control";
import { builderPageAccessMessage } from "@/lib/course-builder-core";
import { getManagedCourseBuilder } from "@/lib/course-builder-server";

export async function generateMetadata() {
  const t = interfaceText(await readInterfaceLanguage());
  return { title: t("Cursusbeheer | LMS Platform", "Kurs yönetimi | LMS Platform") };
}

export const dynamic = "force-dynamic";
export const revalidate = 0;

type CoursePageProps = { params: Promise<{ courseId: string }> };

export default async function CourseManagementPage({ params }: CoursePageProps) {
  const language = await readInterfaceLanguage();
  const { courseId } = await params;
  let result: Awaited<ReturnType<typeof getManagedCourseBuilder>>;
  try {
    result = await getManagedCourseBuilder(courseId);
  } catch (error) {
    const access = builderPageAccessMessage(error);
    if (access === "login") redirect("/login");
    if (access === "denied") return <AccessUnavailableView language={language} />;
    return <AdminDataUnavailableView language={language} />;
  }
  if (result.kind === "not_found") notFound();

  const course = result.course;
  return (
    <CourseManagementDetailView
      language={language}
      course={course}
      form={
        <CourseForm
          mode="edit"
          courseId={course.id}
          initialTitle={course.title}
          initialDescription={course.description}
        />
      }
      awardControl={<CourseAwardControl courseId={course.id} initialKind={result.awardKind} editable={course.status === "DRAFT"} />}
      builder={<CourseBuilder builder={result.builder} />}
      catalogControl={course.status === "PUBLISHED" ? <CourseCatalogControl courseId={course.id} initialListing={result.catalogListed} /> : null}
      deleteControl={<CourseDeleteControl courseId={course.id} allowDelete={course.status === "DRAFT"} />}
    />
  );
}
