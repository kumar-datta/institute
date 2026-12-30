"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Search,
  UserPlus,
  Edit2,
  KeyRound,
  UserX,
  UserCheck,
  X,
} from "lucide-react";
import type { ClassFee } from "@/lib/class-fees";
import type { StudentRow } from "@/lib/student-rows";
import { planTerms } from "@/lib/terms";
import { academicYear } from "@/lib/time";
import type { Course } from "@/lib/tuition-math";
import { CourseFields, CourseForm } from "./CourseFields";
import { useIdentityCheck } from "./IdentityCheck";
import { TermsFields, termRequestOf, termsBody } from "./TermsFields";
import { TempPasswordModal } from "./TempPasswordModal";
import { primaryButton, secondaryButton } from "@/components/ui/styles";
import { Badge } from "@/components/ui/Badge";

interface OptionItem {
  id: string;
  name: string;
}

interface AdminStudentsClientProps {
  initialStudents: StudentRow[];
  grades: ClassFee[];
  today: string;
  sections: OptionItem[];
  mentors: OptionItem[];
  openAddInitially?: boolean;
  /** True until the admin has set up the identity check. */
  locked: boolean;
}

export function AdminStudentsClient({
  initialStudents,
  grades,
  today,
  sections,
  mentors,
  openAddInitially = false,
  locked,
}: AdminStudentsClientProps) {
  const { send, dialog: identityDialog } = useIdentityCheck();
  const [students, setStudents] = useState<StudentRow[]>(initialStudents);
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [sectionFilter, setSectionFilter] = useState("");
  const [courseFilter, setCourseFilter] = useState<"" | Course>("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  // Modal state
  const [formOpen, setFormOpen] = useState(openAddInitially);
  const [editingStudent, setEditingStudent] = useState<StudentRow | null>(null);
  const [name, setName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [gradeId, setGradeId] = useState(grades[0]?.id ?? "");
  const [sectionId, setSectionId] = useState(sections[0]?.id ?? "");
  const [rollNumber, setRollNumber] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [email, setEmail] = useState("");
  const [mentorId, setMentorId] = useState("");
  const [course, setCourse] = useState<CourseForm>({
    courseType: "FULL_TIME",
    joinedOn: today,
    monthlyFee: "",
  });
  const [termRequest, setTermRequest] = useState(() => termRequestOf(null));
  // What saving would do to the student's fees, waiting for the admin's yes.
  const [toConfirm, setToConfirm] = useState<string[] | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState<StudentRow | null>(null);
  // What the admin should know before deactivating, such as money paid in advance.
  const [statusNotes, setStatusNotes] = useState<string[] | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [tempCreds, setTempCreds] = useState<{
    title: string;
    name: string;
    loginId: string;
    tempPassword: string;
  } | null>(null);

  async function refreshStudents() {
    const res = await fetch("/api/admin/students");
    if (res.ok) {
      const data = await res.json();
      setStudents(data.students);
    }
  }

  function openAddModal() {
    setEditingStudent(null);
    setName("");
    setStudentId("");
    setAdmissionNumber("");
    setGradeId(grades[0]?.id ?? "");
    setSectionId(sections[0]?.id ?? "");
    setRollNumber("");
    setGuardianName("");
    setGuardianPhone("");
    setEmail("");
    setMentorId("");
    setCourse({ courseType: "FULL_TIME", joinedOn: today, monthlyFee: "" });
    setTermRequest(termRequestOf(null));
    setToConfirm(null);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditModal(student: StudentRow) {
    setEditingStudent(student);
    setName(student.name);
    setStudentId(student.studentId);
    setAdmissionNumber(student.admissionNumber);
    setGradeId(student.gradeId);
    setSectionId(student.sectionId);
    setRollNumber(student.rollNumber);
    setGuardianName(student.guardianName);
    setGuardianPhone(student.guardianPhone);
    setEmail(student.email);
    setMentorId(student.mentorId);
    setCourse({
      courseType: student.courseType,
      joinedOn: student.joinedOn,
      monthlyFee: student.monthlyFeePaise ? String(student.monthlyFeePaise / 100) : "",
    });
    setTermRequest(termRequestOf(student.yearly?.termPlan));
    setToConfirm(null);
    setFormError(null);
    setFormOpen(true);
  }

  const yearly = editingStudent?.yearly;
  const yearlyFee = grades.find((g) => g.id === gradeId)?.yearlyPaise ?? null;
  const termPlan = planTerms({
    request: termRequest,
    feePaise: yearlyFee === null ? null : Math.max(yearlyFee - (yearly?.discountPaise ?? 0), 0),
    paidPaise: yearly?.yearlyPaidPaise ?? 0,
    existing: yearly?.termPlan ?? null,
    year: academicYear(),
    joinedDay: course.joinedOn,
  });
  const terms =
    course.courseType === "FULL_TIME" ? { terms: termsBody(termRequest, termPlan) } : {};

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (course.courseType === "FULL_TIME" && termPlan.error) return setFormError(termPlan.error);
    setFormError(null);
    setSaving(true);

    try {
      if (editingStudent) {
        const { ok, data } = await send(`/api/admin/students/${editingStudent.id}`, "PATCH", {
          name,
          admissionNumber,
          gradeId,
          sectionId,
          rollNumber,
          guardianName,
          guardianPhone,
          email,
          mentorId,
          ...course,
          ...terms,
          confirmed: toConfirm ?? undefined,
        });
        if (!ok) {
          setToConfirm((data.confirm as string[] | undefined) ?? null);
          if (!data.confirm) setFormError(String(data.error));
          return;
        }
        setFormOpen(false);
        await refreshStudents();
      } else {
        const { ok, data } = await send("/api/admin/students", "POST", {
          name,
          studentId: studentId.trim() || undefined,
          admissionNumber,
          gradeId,
          sectionId,
          rollNumber,
          guardianName,
          guardianPhone,
          email,
          mentorId,
          ...course,
          ...terms,
        });
        if (!ok) {
          setFormError(String(data.error));
          return;
        }
        const created = data as {
          student: { name: string; loginId: string };
          tempPassword: string;
        };
        setFormOpen(false);
        await refreshStudents();
        setTempCreds({
          title: "Student Account Created",
          name: created.student.name,
          loginId: created.student.loginId,
          tempPassword: created.tempPassword,
        });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword(student: StudentRow) {
    const res = await fetch(`/api/admin/students/${student.id}/reset-password`, {
      method: "POST",
    });
    const data = await res.json();
    if (res.ok) {
      setTempCreds({
        title: "Student Password Reset",
        name: data.name,
        loginId: data.loginId,
        tempPassword: data.tempPassword,
      });
    }
  }

  async function handleToggleStatus(
    student: StudentRow,
    nextStatus: "ACTIVE" | "INACTIVE"
  ) {
    const res = await fetch(`/api/admin/students/${student.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus, confirmed: statusNotes ?? undefined }),
    });
    if (res.ok) {
      setConfirmTarget(null);
      await refreshStudents();
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (data.confirm) setStatusNotes(data.confirm);
    else setStatusError(data.error || "Something went wrong. Please try again.");
  }

  const filteredStudents = students.filter((s) => {
    if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
    if (gradeFilter && s.gradeId !== gradeFilter) return false;
    if (courseFilter && s.courseType !== courseFilter) return false;
    if (sectionFilter && s.sectionId !== sectionFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.studentId.toLowerCase().includes(q) ||
      s.admissionNumber.toLowerCase().includes(q) ||
      s.gradeName.toLowerCase().includes(q) ||
      s.guardianPhone.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-navy-800 sm:text-3xl">
            Student Management
          </h1>
          <p className="text-sm text-slate-600">
            Enroll students, assign class and section, reset passwords, or
            deactivate accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className={primaryButton}
        >
          <UserPlus className="h-4 w-4" />
          Add Student
        </button>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-panel border border-slate-300 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative sm:col-span-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
          <input
            aria-label="Search name, student ID, admission no, or guardian phone"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, student ID, admission no, or guardian phone..."
            className="w-full rounded-control border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          aria-label="All Classes"
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="rounded-control border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Classes</option>
          {grades.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <select
          aria-label="All Sections"
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="rounded-control border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Sections</option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              Section {s.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Course"
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value as "" | Course)}
          className="rounded-control border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Courses</option>
          <option value="FULL_TIME">Full-time</option>
          <option value="TUITION">Tuition</option>
        </select>
        <select
          aria-label="All Statuses"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")
          }
          className="rounded-control border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-panel border border-slate-300 bg-white">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="border-b border-slate-300 bg-navy-50 text-left text-xs font-semibold text-navy-800">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Student ID</th>
              <th className="px-4 py-3">Admission No.</th>
              <th className="px-4 py-3">Class</th>
              <th className="px-4 py-3">Section</th>
              <th className="px-4 py-3">Course</th>
              <th className="px-4 py-3">Roll No.</th>
              <th className="px-4 py-3">Guardian Contact</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filteredStudents.length === 0 ? (
              <tr>
                <td
                  colSpan={10}
                  className="px-4 py-8 text-center text-sm text-slate-600"
                >
                  No students found matching your criteria.
                </td>
              </tr>
            ) : (
              filteredStudents.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    <Link
                      href={`/admin/students/${s.id}`}
                      className="text-navy-700 underline decoration-slate-300 underline-offset-2 hover:decoration-navy-700"
                    >
                      {s.name}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold tabular-nums text-navy-700">
                    {s.studentId}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {s.admissionNumber || "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700">{s.gradeName}</td>
                  <td className="px-4 py-3 text-slate-700">{s.sectionName}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                    {s.courseType === "TUITION" ? "Tuition" : "Full-time"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {s.rollNumber || "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {s.guardianName || s.guardianPhone ? (
                      <div>
                        <div className="text-xs font-medium text-slate-800">
                          {s.guardianName || "Guardian"}
                        </div>
                        <div className="text-xs text-slate-600">
                          {s.guardianPhone}
                        </div>
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={s.status === "ACTIVE" ? "good" : "neutral"}>
                      {s.status === "ACTIVE" ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(s)}
                        title="Edit student"
                        className="rounded-control border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResetPassword(s)}
                        title="Reset password"
                        className="rounded-control border border-slate-300 p-1.5 text-amber-600 hover:bg-amber-50"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </button>
                      {s.status === "ACTIVE" ? (
                        <button
                          type="button"
                          onClick={() => {
                            setStatusNotes(null);
                            setStatusError(null);
                            setConfirmTarget(s);
                          }}
                          title="Deactivate student"
                          className="rounded-control border border-slate-300 p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <UserX className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(s, "ACTIVE")}
                          title="Reactivate student"
                          className="rounded-control border border-slate-300 p-1.5 text-emerald-600 hover:bg-emerald-50"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Student Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div role="dialog" aria-modal="true" aria-label={editingStudent ? "Edit student" : "Add student"} className="w-full max-w-lg rounded-panel border border-slate-300 bg-white p-6 shadow-lg my-8">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-800">
                {editingStudent ? "Edit Student" : "Add Student"}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-control p-1 text-slate-600 hover:bg-slate-100"
               aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-3 rounded-control border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="student-full-name" className="block text-xs font-semibold text-slate-700">
                    Full Name *
                  </label>
                  <input
                    id="student-full-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="student-student-id-editingstuden" className="block text-xs font-semibold text-slate-700">
                    Student ID {editingStudent ? "(Login ID)" : "(Blank = auto)"}
                  </label>
                  <input
                    id="student-student-id-editingstuden"
                    type="text"
                    disabled={Boolean(editingStudent)}
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="e.g. BEC2603"
                    className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="student-admission-number" className="block text-xs font-semibold text-slate-700">
                    Admission Number
                  </label>
                  <input
                    id="student-admission-number"
                    type="text"
                    value={admissionNumber}
                    onChange={(e) => setAdmissionNumber(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="student-roll-number" className="block text-xs font-semibold text-slate-700">
                    Roll Number
                  </label>
                  <input
                    id="student-roll-number"
                    type="text"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="student-class" className="block text-xs font-semibold text-slate-700">
                    Class *
                  </label>
                  <select
                    id="student-class"
                    required
                    value={gradeId}
                    onChange={(e) => setGradeId(e.target.value)}
                    className="mt-1 w-full rounded-control border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {grades.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="student-section" className="block text-xs font-semibold text-slate-700">
                    Section *
                  </label>
                  <select
                    id="student-section"
                    required
                    value={sectionId}
                    onChange={(e) => setSectionId(e.target.value)}
                    className="mt-1 w-full rounded-control border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        Section {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="student-mentor"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Mentor
                  </label>
                  <select
                    id="student-mentor"
                    value={mentorId}
                    onChange={(e) => setMentorId(e.target.value)}
                    className="mt-1 w-full rounded-control border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">
                      {mentors.length === 0 ? "No mentors yet" : "No mentor"}
                    </option>
                    {mentors.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  {mentors.length === 0 && (
                    <p className="mt-1 text-xs text-slate-600">
                      No mentors yet, add one under{" "}
                      <Link href="/admin/teachers" className="font-semibold text-navy-700 underline">
                        Teachers
                      </Link>
                      .
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="student-guardian-name" className="block text-xs font-semibold text-slate-700">
                    Guardian Name
                  </label>
                  <input
                    id="student-guardian-name"
                    type="text"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="student-guardian-phone" className="block text-xs font-semibold text-slate-700">
                    Guardian Phone
                  </label>
                  <input
                    id="student-guardian-phone"
                    type="text"
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="student-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Parent&apos;s Email (recommended)
                  </label>
                  <input
                    id="student-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-describedby="student-email-help"
                    placeholder="parent@example.com"
                    className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm"
                  />
                  <p id="student-email-help" className="mt-1 text-xs text-slate-600">
                    Fee reminders go here. Results will use it too, once they are sent by email.
                  </p>
                </div>
              </div>

              <CourseFields
                value={course}
                onChange={(next) => {
                  setCourse(next);
                  setToConfirm(null);
                }}
                fees={grades.find((g) => g.id === gradeId)}
                today={today}
                isNew={!editingStudent}
                locked={locked}
              />
              {course.courseType === "FULL_TIME" && (
                <TermsFields request={termRequest} plan={termPlan} onChange={setTermRequest} />
              )}

              {toConfirm && (
                <div
                  role="alert"
                  className="rounded-control border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
                >
                  <p className="font-semibold">Saving changes this student&apos;s fees:</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5">
                    {toConfirm.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className={secondaryButton}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={primaryButton}
                >
                  {saving
                    ? "Saving..."
                    : toConfirm
                    ? "Confirm and save"
                    : editingStudent
                    ? "Save Changes"
                    : "Create Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {identityDialog}

      {/* Deactivate Confirmation Modal */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-panel border border-slate-300 bg-white p-6 shadow-lg">
            <h3 className="text-lg font-bold text-slate-900">
              Deactivate Student Account?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Deactivating <strong>{confirmTarget.name}</strong> (
              {confirmTarget.studentId}) will immediately end any active
              sessions and prevent them from logging in. No tuition is charged for
              later months. Their record and audit
              history will remain preserved.
            </p>
            {statusNotes && (
              <ul
                role="alert"
                className="mt-3 list-disc space-y-1 rounded-control border border-amber-300 bg-amber-50 py-3 pl-8 pr-4 text-sm text-amber-950"
              >
                {statusNotes.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
            {statusError && (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {statusError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className={secondaryButton}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleToggleStatus(confirmTarget, "INACTIVE")}
                className="rounded-control bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                {statusNotes ? "Deactivate anyway" : "Deactivate"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* One-time Temp Password Modal */}
      {tempCreds && (
        <TempPasswordModal
          title={tempCreds.title}
          name={tempCreds.name}
          loginId={tempCreds.loginId}
          tempPassword={tempCreds.tempPassword}
          onClose={() => setTempCreds(null)}
        />
      )}
    </div>
  );
}
