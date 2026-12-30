"use client";

import { useState } from "react";
import type { StudentFees } from "@/lib/fees";
import { formatPaise } from "@/lib/money";
import { AdvanceChoice } from "./AdvanceChoice";
import { TermChoice } from "./TermChoice";
import { inputClass, labelClass } from "./ui/styles";

/** The fields for a payment at the office, inside a form that sends them by name. */
export function PaymentFields({
  students,
  initialStudentId,
  today,
}: {
  students: StudentFees[];
  initialStudentId: string;
  today: string;
}) {
  const [studentId, setStudentId] = useState(initialStudentId);
  const [through, setThrough] = useState("");
  const [amount, setAmount] = useState("");
  const student = students.find((s) => s.id === studentId);
  const chosen = student?.advance.find((o) => o.through === through);

  return (
    <>
      <label className={labelClass}>
        Student
        <select
          name="studentId"
          required
          value={studentId}
          onChange={(e) => {
            setStudentId(e.target.value);
            setThrough("");
            setAmount("");
          }}
          className={inputClass}
        >
          <option value="">Choose a student</option>
          {students
            .filter((s) => s.balancePaise > 0 || s.advance.length > 0)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.gradeName}, {s.loginId}),{" "}
                {s.duePaise > 0 ? `due now ${formatPaise(s.duePaise)}` : "nothing due now"}
              </option>
            ))}
        </select>
      </label>
      {student && student.advance.length > 0 && (
        <AdvanceChoice
          options={student.advance}
          duePaise={student.duePaise}
          through={through}
          onChange={setThrough}
        />
      )}
      {student && student.terms.length > 0 && (
        <TermChoice
          terms={student.terms}
          otherDuePaise={student.tuitionDuePaise}
          amount={amount}
          onChoose={setAmount}
        />
      )}
      <input type="hidden" name="through" value={through} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Amount (₹)
          {chosen ? (
            <input
              key="total"
              name="amount"
              readOnly
              value={chosen.totalPaise / 100}
              className={`${inputClass} bg-slate-100`}
            />
          ) : (
            <input
              key="amount"
              name="amount"
              required
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={inputClass}
            />
          )}
        </label>
        <label className={labelClass}>
          Date
          <input
            name="date"
            type="date"
            required
            max={today}
            defaultValue={today}
            className={inputClass}
          />
        </label>
      </div>
      <label className={labelClass}>
        Paid by
        <select name="method" defaultValue="CASH" className={inputClass}>
          <option value="CASH">Cash</option>
          <option value="UPI">UPI</option>
          <option value="BANK">Bank transfer</option>
          <option value="CHEQUE">Cheque</option>
        </select>
      </label>
      <label className={labelClass}>
        Note (optional)
        <input
          name="note"
          maxLength={300}
          placeholder="Such as a cheque number"
          className={inputClass}
        />
      </label>
    </>
  );
}
