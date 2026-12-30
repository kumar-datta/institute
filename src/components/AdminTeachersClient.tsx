"use client";

import { useState } from "react";
import {
  Search,
  UserPlus,
  Edit2,
  KeyRound,
  UserX,
  UserCheck,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { TeacherType } from "@prisma/client";
import { TEACHER_TYPE_HELP, TEACHER_TYPE_LABEL } from "@/lib/teacher-types";
import { TempPasswordModal } from "./TempPasswordModal";
import { primaryButton, secondaryButton } from "@/components/ui/styles";
import { Badge } from "@/components/ui/Badge";

interface OptionItem {
  id: string;
  name: string;
}

interface AssignmentItem {
  id?: string;
  gradeId: string;
  gradeName?: string;
  sectionId: string;
  sectionName?: string;
  subjectId: string;
  subjectName?: string;
}

export interface TeacherRow {
  id: string;
  loginId: string;
  name: string;
  email: string | null;
  status: "ACTIVE" | "INACTIVE";
  employeeId: string;
  phone: string;
  designation: string;
  type: TeacherType;
  inChargeGradeId: string;
  inChargeSectionId: string;
  assignments: AssignmentItem[];
}

interface AdminTeachersClientProps {
  initialTeachers: TeacherRow[];
  /** Each class with the subjects it has. */
  grades: (OptionItem & { subjects: OptionItem[] })[];
  sections: OptionItem[];
  openAddInitially?: boolean;
}

export function AdminTeachersClient({
  initialTeachers,
  grades,
  sections,
  openAddInitially = false,
}: AdminTeachersClientProps) {
  const [teachers, setTeachers] = useState<TeacherRow[]>(initialTeachers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  // Modal state
  const [formOpen, setFormOpen] = useState(openAddInitially);
  const [editingTeacher, setEditingTeacher] = useState<TeacherRow | null>(null);
  const [name, setName] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [designation, setDesignation] = useState("");
  const [type, setType] = useState<TeacherType>("SUBJECT_TEACHER");
  const [inChargeGradeId, setInChargeGradeId] = useState("");
  const [inChargeSectionId, setInChargeSectionId] = useState("");
  const [assignments, setAssignments] = useState<
    { gradeId: string; sectionId: string; subjectId: string }[]
  >([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Confirm deactivate modal
  const [confirmTarget, setConfirmTarget] = useState<TeacherRow | null>(null);

  // One-time temp password modal
  const [tempCreds, setTempCreds] = useState<{
    title: string;
    name: string;
    loginId: string;
    tempPassword: string;
  } | null>(null);

  async function refreshTeachers() {
    const res = await fetch("/api/admin/teachers");
    if (res.ok) {
      const data = await res.json();
      setTeachers(data.teachers);
    }
  }

  function openAddModal() {
    setEditingTeacher(null);
    setName("");
    setEmployeeId("");
    setEmail("");
    setPhone("");
    setDesignation("");
    setType("SUBJECT_TEACHER");
    setInChargeGradeId("");
    setInChargeSectionId("");
    setAssignments([]);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditModal(teacher: TeacherRow) {
    setEditingTeacher(teacher);
    setName(teacher.name);
    setEmployeeId(teacher.employeeId);
    setEmail(teacher.email ?? "");
    setPhone(teacher.phone);
    setDesignation(teacher.designation);
    setType(teacher.type);
    setInChargeGradeId(teacher.inChargeGradeId);
    setInChargeSectionId(teacher.inChargeSectionId);
    setAssignments(
      teacher.assignments.map((a) => ({
        gradeId: a.gradeId,
        sectionId: a.sectionId,
        subjectId: a.subjectId,
      }))
    );
    setFormError(null);
    setFormOpen(true);
  }

  const subjectsOf = (gradeId: string) => grades.find((g) => g.id === gradeId)?.subjects ?? [];

  function addAssignmentRow() {
    const first = grades[0]?.subjects[0];
    if (!first || !sections[0]) return;
    setAssignments((prev) => [
      ...prev,
      {
        gradeId: grades[0].id,
        sectionId: sections[0].id,
        subjectId: first.id,
      },
    ]);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);

    try {
      // Deduplicate assignments
      const uniqueAssignments = Array.from(
        new Map(
          assignments.map((a) => [
            `${a.gradeId}|${a.sectionId}|${a.subjectId}`,
            a,
          ])
        ).values()
      );

      if (editingTeacher) {
        const res = await fetch(`/api/admin/teachers/${editingTeacher.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            email,
            phone,
            designation,
            type,
            inChargeGradeId,
            inChargeSectionId,
            assignments: uniqueAssignments,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(data.error || "Failed to update teacher.");
          return;
        }
        setFormOpen(false);
        await refreshTeachers();
      } else {
        const res = await fetch("/api/admin/teachers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            employeeId: employeeId.trim() || undefined,
            email,
            phone,
            designation,
            type,
            inChargeGradeId,
            inChargeSectionId,
            assignments: uniqueAssignments,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(data.error || "Failed to create teacher.");
          return;
        }
        setFormOpen(false);
        await refreshTeachers();
        setTempCreds({
          title: "Teacher Account Created",
          name: data.teacher.name,
          loginId: data.teacher.loginId,
          tempPassword: data.tempPassword,
        });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword(teacher: TeacherRow) {
    const res = await fetch(`/api/admin/teachers/${teacher.id}/reset-password`, {
      method: "POST",
    });
    const data = await res.json();
    if (res.ok) {
      setTempCreds({
        title: "Teacher Password Reset",
        name: data.name,
        loginId: data.loginId,
        tempPassword: data.tempPassword,
      });
    }
  }

  async function handleToggleStatus(
    teacher: TeacherRow,
    nextStatus: "ACTIVE" | "INACTIVE"
  ) {
    const res = await fetch(`/api/admin/teachers/${teacher.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setConfirmTarget(null);
      await refreshTeachers();
    }
  }

  const filteredTeachers = teachers.filter((t) => {
    if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      t.name.toLowerCase().includes(q) ||
      t.employeeId.toLowerCase().includes(q) ||
      (t.email ?? "").toLowerCase().includes(q) ||
      t.phone.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-navy-800 sm:text-3xl">
            Teacher Management
          </h1>
          <p className="text-sm text-slate-600">
            Add teachers, assign classes and subjects, reset passwords, or
            deactivate accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className={primaryButton}
        >
          <UserPlus className="h-4 w-4" />
          Add Teacher
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-panel border border-slate-300 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
          <input
            aria-label="Search by name, employee ID, email, or phone"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, employee ID, email, or phone..."
            className="w-full rounded-control border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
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
              <th className="px-4 py-3">Employee ID</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Assigned Classes / Subjects</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filteredTeachers.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-8 text-center text-sm text-slate-600"
                >
                  No teachers found matching your criteria.
                </td>
              </tr>
            ) : (
              filteredTeachers.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{t.name}</div>
                    {t.designation && (
                      <div className="text-xs text-slate-600">
                        {t.designation}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold tabular-nums text-navy-700">
                    {t.employeeId}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{t.email || "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{t.phone || "—"}</td>
                  <td className="px-4 py-3">
                    <div className="whitespace-nowrap text-slate-900">
                      {TEACHER_TYPE_LABEL[t.type]}
                    </div>
                    {t.type === "IN_CHARGE" && (
                      <div className="text-xs text-slate-600">
                        {grades.find((g) => g.id === t.inChargeGradeId)?.name}{" "}
                        {sections.find((s) => s.id === t.inChargeSectionId)?.name}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {t.assignments.length === 0 ? (
                      <span className="text-xs text-slate-600">
                        Not assigned
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {t.assignments.map((a, idx) => (
                          <span
                            key={a.id ?? idx}
                            className="rounded-control bg-navy-50 px-2 py-0.5 text-xs font-medium text-navy-700"
                          >
                            {a.gradeName} {a.sectionName} · {a.subjectName}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={t.status === "ACTIVE" ? "good" : "neutral"}>
                      {t.status === "ACTIVE" ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(t)}
                        title="Edit teacher"
                        className="rounded-control border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResetPassword(t)}
                        title="Reset password"
                        className="rounded-control border border-slate-300 p-1.5 text-amber-600 hover:bg-amber-50"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </button>
                      {t.status === "ACTIVE" ? (
                        <button
                          type="button"
                          onClick={() => setConfirmTarget(t)}
                          title="Deactivate teacher"
                          className="rounded-control border border-slate-300 p-1.5 text-red-600 hover:bg-red-50"
                        >
                          <UserX className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(t, "ACTIVE")}
                          title="Reactivate teacher"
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

      {/* Add / Edit Teacher Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-panel border border-slate-300 bg-white p-6 shadow-lg my-8">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-800">
                {editingTeacher ? "Edit Teacher" : "Add Teacher"}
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
                  <label htmlFor="teacher-full-name" className="block text-xs font-semibold text-slate-700">
                    Full Name *
                  </label>
                  <input
                    id="teacher-full-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="teacher-employee-id-editingteach" className="block text-xs font-semibold text-slate-700">
                    Employee ID {editingTeacher ? "(Login ID)" : "(Blank = auto)"}
                  </label>
                  <input
                    id="teacher-employee-id-editingteach"
                    type="text"
                    disabled={Boolean(editingTeacher)}
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    placeholder="e.g. TCH-0001"
                    className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="teacher-email" className="block text-xs font-semibold text-slate-700">
                    Email
                  </label>
                  <input
                    id="teacher-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="teacher-phone" className="block text-xs font-semibold text-slate-700">
                    Phone
                  </label>
                  <input
                    id="teacher-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="teacher-designation" className="block text-xs font-semibold text-slate-700">
                  Designation
                </label>
                <input
                  id="teacher-designation"
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Senior Mathematics Teacher"
                  className="mt-1 w-full rounded-control border border-slate-400 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="teacher-type"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Type of teacher *
                </label>
                <select
                  id="teacher-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as TeacherType)}
                  className="mt-1 w-full rounded-control border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {Object.entries(TEACHER_TYPE_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-600">{TEACHER_TYPE_HELP[type]}</p>
              </div>

              {type === "IN_CHARGE" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <select
                    aria-label="In charge of class"
                    required
                    value={inChargeGradeId}
                    onChange={(e) => setInChargeGradeId(e.target.value)}
                    className="rounded-control border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">In charge of class</option>
                    {grades.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="In charge of section"
                    required
                    value={inChargeSectionId}
                    onChange={(e) => setInChargeSectionId(e.target.value)}
                    className="rounded-control border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Section</option>
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        Section {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Class & Subject Assignments */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">
                    Assign Classes and Subjects (Optional)
                  </label>
                  <button
                    type="button"
                    onClick={addAssignmentRow}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-navy-600 hover:text-navy-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Assignment
                  </button>
                </div>

                {assignments.length > 0 && (
                  <div className="mt-2 space-y-2 max-h-44 overflow-y-auto pr-1">
                    {assignments.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <select
                          aria-label="Class"
                          value={row.gradeId}
                          onChange={(e) => {
                            const next = [...assignments];
                            const gradeId = e.target.value;
                            const offered = subjectsOf(gradeId);
                            // Science becomes two subjects from Class 8, so the choice may not carry over.
                            const subjectId = offered.some((s) => s.id === row.subjectId)
                              ? row.subjectId
                              : offered[0]?.id ?? "";
                            next[idx] = { ...row, gradeId, subjectId };
                            setAssignments(next);
                          }}
                          className="flex-1 rounded-control border border-slate-300 px-2 py-1.5 text-xs"
                        >
                          {grades.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Section"
                          value={row.sectionId}
                          onChange={(e) => {
                            const next = [...assignments];
                            next[idx] = { ...row, sectionId: e.target.value };
                            setAssignments(next);
                          }}
                          className="w-24 rounded-control border border-slate-300 px-2 py-1.5 text-xs"
                        >
                          {sections.map((s) => (
                            <option key={s.id} value={s.id}>
                              Sec {s.name}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Subject"
                          value={row.subjectId}
                          onChange={(e) => {
                            const next = [...assignments];
                            next[idx] = { ...row, subjectId: e.target.value };
                            setAssignments(next);
                          }}
                          className="flex-1 rounded-control border border-slate-300 px-2 py-1.5 text-xs"
                        >
                          {subjectsOf(row.gradeId).map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setAssignments((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="rounded-control p-1 text-red-500 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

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
                    : editingTeacher
                    ? "Save Changes"
                    : "Create Teacher"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deactivate Confirmation Modal */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-panel border border-slate-300 bg-white p-6 shadow-lg">
            <h3 className="text-lg font-bold text-slate-900">
              Deactivate Teacher Account?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Deactivating <strong>{confirmTarget.name}</strong> (
              {confirmTarget.employeeId}) will immediately end any active
              sessions and prevent them from logging in. Their record and audit
              history will remain preserved.
            </p>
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
                Deactivate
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
