/**
 * Sample data for showing the application to people.
 *   npm run demo:seed    replaces the sample data with a fresh set
 *   npm run demo:clear   removes it
 * Only records that belong to accounts named DEMO-..., or that are marked as
 * sample data, are ever changed or removed.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { PaymentMethod, Prisma, PrismaClient, TeacherType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { buildReport, percentageOf, performanceLevel } from "../src/lib/marking";
import { academicYear, addDays, monthKey, startOfDay, startOfMonth } from "../src/lib/time";
import { addMissingCharges } from "../src/lib/tuition";
import { addMonths, chargeFor, MonthAmount, sumPaise } from "../src/lib/tuition-math";
import { subjectCodes } from "./curriculum";
import { DEMO_QUESTIONS, DEMO_STUDENT_NAMES, DEMO_TUITION_STUDENTS } from "./demo-data";

const prisma = new PrismaClient();
const PASSWORD_FILE = path.join(__dirname, "local.db-demo-login.txt");
const HOUR = 60 * 60 * 1000;
const DEMO_USER = { loginId: { startsWith: "DEMO-" } };
/** Place in the list of tuition students, from 0. */
const PAID_AHEAD = 2;
const LEVELS = [5, 6, 7, 8];
const YEARLY_FEE_RUPEES: Record<number, number> = { 5: 18000, 6: 20000, 7: 22000, 8: 24000 };

const MONTHLY_FEE_RUPEES: Record<number, number> = { 5: 2000, 6: 2400, 7: 2700, 8: 3000 };

type Tx = Prisma.TransactionClient;

/** The same numbers on every run, so the sample data always looks the same. */
function makeRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

async function clearDemo(tx: Tx): Promise<string[]> {
  const notes: string[] = [];
  // A payment that reverses another one has to go first.
  const payments = { student: DEMO_USER };
  await tx.payment.deleteMany({ where: { ...payments, reversesId: { not: null } } });
  await tx.payment.deleteMany({ where: payments });

  const plans = await tx.feePlan.findMany({ where: { isDemo: true }, include: { grade: true } });
  for (const plan of plans) {
    const inUse = await tx.payment.count({
      where: {
        academicYear: plan.academicYear,
        student: { studentProfile: { gradeId: plan.gradeId } },
      },
    });
    if (inUse === 0) {
      await tx.feePlan.delete({ where: { id: plan.id } });
      // Real students of the class were reminded about a sample fee.
      await tx.feeReminder.deleteMany({
        where: { student: { studentProfile: { gradeId: plan.gradeId, courseType: "FULL_TIME" } } },
      });
    } else {
      await tx.feePlan.update({ where: { id: plan.id }, data: { isDemo: false } });
      notes.push(
        `Kept the ${plan.academicYear} fee for ${plan.grade.name}, as real payments depend on it.`
      );
    }
  }
  const tuitionPlans = await tx.tuitionPlan.findMany({
    where: { isDemo: true },
    include: { grade: true },
  });
  for (const plan of tuitionPlans) {
    const inUse = await tx.studentProfile.count({
      where: { gradeId: plan.gradeId, courseType: "TUITION", user: { NOT: DEMO_USER } },
    });
    if (inUse === 0) {
      await tx.tuitionPlan.delete({ where: { id: plan.id } });
    } else {
      await tx.tuitionPlan.update({ where: { id: plan.id }, data: { isDemo: false } });
      notes.push(`Kept the monthly tuition fee for ${plan.grade.name}, as real students pay it.`);
    }
  }
  await tx.announcement.deleteMany({ where: { isDemo: true } });
  // Tests, discounts, tuition charges, reminders, notes and sessions go with the account.
  await tx.user.deleteMany({ where: DEMO_USER });
  return notes;
}

function demoPassword(): string {
  if (fs.existsSync(PASSWORD_FILE)) {
    const saved = /^Password: (\S+)$/m.exec(fs.readFileSync(PASSWORD_FILE, "utf8"))?.[1];
    if (saved) return saved;
  }
  return `demo-${crypto.randomBytes(6).toString("hex")}`;
}

async function seedDemo(tx: Tx, passwordHash: string): Promise<string[]> {
  const notes = await clearDemo(tx);
  const random = makeRandom(2026);
  const now = new Date();
  const today = startOfDay(now);

  const admin = await tx.user.findFirst({ where: { role: "ADMIN", status: "ACTIVE" } });
  if (!admin) throw new Error("Create the admin account first with: npm run db:seed");
  const grades = await tx.grade.findMany({ where: { level: { in: LEVELS } } });
  const gradeOf = new Map(grades.map((g) => [g.level, g]));
  const [sectionA, sectionB] = await Promise.all(
    ["A", "B"].map((name) => tx.section.findUniqueOrThrow({ where: { name } }))
  );
  const subjects = await tx.subject.findMany({
    where: { code: { in: Object.keys(DEMO_QUESTIONS) } },
  });
  const subjectOf = new Map(subjects.map((s) => [s.code, s]));
  const class8 = gradeOf.get(8)!;
  const class7 = gradeOf.get(7)!;

  // Teachers, one of each type
  const addTeacher = (
    loginId: string,
    name: string,
    type: TeacherType,
    extra: Prisma.TeacherProfileCreateWithoutUserInput | object = {}
  ) =>
    tx.user.create({
      data: {
        loginId,
        name,
        role: "TEACHER",
        passwordHash,
        mustChangePassword: false,
        teacherProfile: {
          create: { employeeId: loginId, designation: "Sample account", type, ...extra },
        },
      },
      include: { teacherProfile: true },
    });
  const head = await addTeacher("DEMO-HEAD", "Head Teacher Sample", "HEADMASTER");
  const inCharge = await addTeacher("DEMO-INCHARGE", "In-charge Sample", "IN_CHARGE", {
    inChargeGrade: { connect: { id: class8.id } },
    inChargeSection: { connect: { id: sectionA.id } },
  });
  await addTeacher("DEMO-SUBJECT", "Science Teacher Sample", "SUBJECT_TEACHER", {
    assignments: {
      create: [
        [class8.id, sectionA.id, "BIO"],
        [class8.id, sectionB.id, "BIO"],
        [class7.id, sectionA.id, "SCI"],
      ].map(([gradeId, sectionId, code]) => ({
        gradeId,
        sectionId,
        subjectId: subjectOf.get(code)!.id,
      })),
    },
  });
  const mentor = await addTeacher("DEMO-MENTOR", "Mentor Sample", "MENTOR");
  await addTeacher("DEMO-STAFF", "Office Staff Sample", "OTHER");

  // Students: six in each class
  const students = [];
  for (const [i, name] of DEMO_STUDENT_NAMES.entries()) {
    const level = LEVELS[LEVELS.length - 1 - Math.floor(i / 6)];
    const grade = gradeOf.get(level)!;
    const loginId = `DEMO-S${String(i + 1).padStart(2, "0")}`;
    const user = await tx.user.create({
      data: {
        loginId,
        name,
        role: "STUDENT",
        passwordHash,
        mustChangePassword: false,
        studentProfile: {
          create: {
            studentId: loginId,
            gradeId: grade.id,
            sectionId: i % 6 < 4 ? sectionA.id : sectionB.id,
            rollNumber: String((i % 6) + 1),
            mentorId: i % 3 === 0 ? mentor.teacherProfile!.id : null,
          },
        },
      },
    });
    students.push({ user, grade, board: i % 2 === 0 ? ("STATE" as const) : ("CBSE" as const), i });
  }

  // Fee plans. A fee the admin has already set is used as it is.
  const planPaise = new Map<string, number>();
  const months = [-5, -4, -3, -2, -1, 0].map((offset) => startOfMonth(now, offset));
  const years = [...new Set([...months, now].map((d) => academicYear(d)))];
  for (const grade of grades) {
    for (const year of years) {
      const key = { gradeId: grade.id, academicYear: year };
      const plan =
        (await tx.feePlan.findUnique({ where: { gradeId_academicYear: key } })) ??
        (await tx.feePlan.create({
          data: { ...key, amountPaise: YEARLY_FEE_RUPEES[grade.level] * 100, isDemo: true },
        }));
      planPaise.set(`${grade.id}|${year}`, plan.amountPaise);
    }
  }

  for (const grade of grades) {
    await tx.tuitionPlan.upsert({
      where: { gradeId: grade.id },
      update: {},
      create: {
        gradeId: grade.id,
        amountPaise: MONTHLY_FEE_RUPEES[grade.level] * 100,
        isDemo: true,
      },
    });
  }

  // Payments: up to one instalment of a tenth of the fee each month
  const methods: PaymentMethod[] = ["CASH", "UPI", "BANK", "CHEQUE"];
  let receipt = 0;
  const pay = (studentId: string, amountPaise: number, paidOn: Date, method: PaymentMethod, note?: string, months: MonthAmount[] = []) =>
    tx.payment.create({
      data: {
        receiptNo: `DEMO/${academicYear(paidOn)}/${String(++receipt).padStart(4, "0")}`,
        studentId,
        academicYear: academicYear(paidOn),
        amountPaise,
        tuitionPaise: sumPaise(months),
        tuitionMonths: months.length > 0 ? JSON.stringify(months) : null,
        method,
        paidOn,
        note: note ?? "Sample payment",
        recordedById: admin.id,
      },
    });
  for (const { user, grade, i } of students) {
    if (i % 8 === 3) {
      await tx.feeDiscount.create({
        data: {
          studentId: user.id,
          academicYear: academicYear(now),
          amountPaise: Math.round(planPaise.get(`${grade.id}|${academicYear(now)}`)! / 10),
          reason: "Sample discount",
        },
      });
    }
    for (const [m, month] of months.entries()) {
      if (random() < 0.25) continue;
      const lastDay = m === months.length - 1 ? today : addDays(startOfMonth(month, 1), -1);
      const days = Math.round((lastDay.getTime() - month.getTime()) / (24 * HOUR));
      const day = addDays(month, Math.floor(random() * (days + 1)));
      const paidOn = new Date(Math.min(day.getTime() + 11 * HOUR, now.getTime()));
      const share = Math.round(planPaise.get(`${grade.id}|${academicYear(paidOn)}`)! / 10);
      await pay(user.id, share, paidOn, methods[Math.floor(random() * methods.length)]);
    }
  }
  // Three payments today, and one mistake that was corrected
  for (const { user, grade, i } of students.filter((s) => [0, 7, 14].includes(s.i))) {
    await pay(user.id, planPaise.get(`${grade.id}|${academicYear(now)}`)! / 10, now, methods[i % 4]);
  }
  const wrong = await pay(students[5].user.id, 100000, addDays(now, -3), "CASH", "Sample mistake");
  const reversal = await pay(students[5].user.id, -100000, addDays(now, -3), "CASH", "Sample correction");
  await tx.payment.update({ where: { id: reversal.id }, data: { reversesId: wrong.id } });

  // An online payment keeps its own record next to the receipt.
  const payOnline = async (studentId: string, amountPaise: number, paidOn: Date, months: MonthAmount[] = []) => {
    const { id } = await pay(studentId, amountPaise, paidOn, "ONLINE_DEMO", undefined, months);
    await tx.onlinePayment.create({
      data: {
        studentId,
        amountPaise,
        paidThrough: months.length > 1 ? months.at(-1)!.month : null,
        gateway: "DEMO",
        status: "SUCCEEDED",
        requestId: `demo-${id}`,
        paymentId: id,
        createdAt: paidOn,
        finishedAt: paidOn,
      },
    });
  };
  await payOnline(students[1].user.id, 200000, now);
  await payOnline(students[8].user.id, 150000, addDays(now, -2));

  // Tuition students. The first joined on the 5th, so 25 of 30 days are charged.
  for (const [i, t] of DEMO_TUITION_STUDENTS.entries()) {
    const loginId = `DEMO-T${String(i + 1).padStart(2, "0")}`;
    let joinedOn = addDays(startOfMonth(now, -t.monthsAgo), t.day - 1);
    if (joinedOn > now) joinedOn = addDays(startOfMonth(now, -1), t.day - 1);
    const { id } = await tx.user.create({
      data: {
        loginId,
        name: t.name,
        role: "STUDENT",
        passwordHash,
        mustChangePassword: false,
        studentProfile: {
          create: {
            studentId: loginId,
            gradeId: gradeOf.get(t.level)!.id,
            sectionId: sectionA.id,
            rollNumber: String(20 + i),
            courseType: "TUITION",
            joinedOn,
            tuitionFrom: monthKey(joinedOn),
            monthlyFeePaise: t.ownFeeRupees ? t.ownFeeRupees * 100 : null,
          },
        },
      },
    });
    await addMissingCharges(tx, { studentId: id }, now);
    // The first student has paid nothing. The others owe only the latest month.
    const charges = await tx.tuitionCharge.findMany({
      where: { studentId: id },
      orderBy: { month: "asc" },
    });
    for (const [c, charge] of (i === 0 ? [] : charges.slice(0, -1)).entries()) {
      const paidOn = new Date(
        Math.min(startOfMonth(now, c - charges.length + 2).getTime() + 35 * HOUR, now.getTime())
      );
      const month = [{ month: charge.month, paise: charge.amountPaise }];
      if ((c + i) % 2 === 0) await payOnline(id, charge.amountPaise, paidOn, month);
      else await pay(id, charge.amountPaise, paidOn, "CASH", undefined, month);
    }
    // One student has paid the latest month and two more ahead.
    if (i === PAID_AHEAD) {
      const latest = charges.at(-1)!;
      const ahead = [1, 2].map((n) =>
        chargeFor(addMonths(latest.month, n), "", latest.feePaise)
      );
      await tx.tuitionCharge.createMany({ data: ahead.map((c) => ({ studentId: id, ...c })) });
      const months = [latest, ...ahead].map((c) => ({ month: c.month, paise: c.amountPaise }));
      await payOnline(id, sumPaise(months), now, months);
    }
  }

  // Past tests. Every sixth student finds them hard.
  for (const { user, grade, board, i } of students) {
    const ability = i % 6 === 4 ? 0.3 : 0.55 + random() * 0.4;
    const own = subjectCodes(grade.level).map((code) => subjectOf.get(code)!);
    const count = i === 0 ? 9 : 4 + Math.floor(random() * 3);
    for (let t = 0; t < count; t++) {
      const subject = own[(i + t) % own.length];
      const daysAgo = Math.round(((count - t) * 100) / count) - Math.floor(random() * 6);
      const startedAt = new Date(addDays(today, -Math.max(daysAgo, 1)).getTime() + 17 * HOUR);
      const reason = random() < 0.08 ? "TAB_SWITCH" : random() < 0.08 ? "TIME" : "STUDENT";
      const questions = DEMO_QUESTIONS[subject.code!].map(
        ([topic, prompt, o, correctOption, explanation], orderIndex) => {
          const correct = random() < ability;
          const wrongOption = ["A", "B", "C", "D"].filter((l) => l !== correctOption)[
            Math.floor(random() * 3)
          ];
          return {
            orderIndex,
            lessonTitle: "Sample questions",
            topic,
            prompt,
            optionsJson: JSON.stringify({ A: o[0], B: o[1], C: o[2], D: o[3] }),
            answerKeyJson: JSON.stringify({ correctOption }),
            explanation,
            studentAnswerJson: JSON.stringify({ selectedOption: correct ? correctOption : wrongOption }),
            timeSpentSeconds: 15 + Math.floor(random() * 40),
            isCorrect: correct,
            marksAwarded: correct ? 1 : 0,
            maxMarks: 1,
          };
        }
      );
      const totalScore = questions.filter((q) => q.isCorrect).length;
      const percentage = percentageOf(totalScore, questions.length);
      await tx.assessment.create({
        data: {
          studentId: user.id,
          board,
          gradeId: grade.id,
          subjectId: subject.id,
          lessonLabel: "Sample test",
          category: "MCQ",
          questionCount: questions.length,
          timeLimitSeconds: 600,
          status: reason === "TIME" ? "EXPIRED" : "SUBMITTED",
          generalLevel: true,
          createdAt: startedAt,
          startedAt,
          expiresAt: new Date(startedAt.getTime() + 600_000),
          submittedAt: new Date(startedAt.getTime() + (reason === "TIME" ? 600_000 : 280_000)),
          submitReason: reason,
          markingStatus: "DONE",
          totalScore,
          maxScore: questions.length,
          percentage,
          performanceLevel: performanceLevel(percentage),
          aiReportJson: JSON.stringify(buildReport(questions)),
          questions: { create: questions },
        },
      });
    }
  }

  // Progress notes and announcements
  for (const [index, text] of [
    "Reads well and asks good questions. We agreed on ten minutes of revision every evening.",
    "Needs more practice with fractions. Will bring the maths notebook next week.",
    "Joined the group activity this week with more confidence.",
  ].entries()) {
    await tx.progressNote.create({
      data: {
        studentId: students[index * 3].user.id,
        authorId: mentor.id,
        text,
        createdAt: addDays(now, -7 * (index + 1)),
      },
    });
  }
  await tx.announcement.createMany({
    data: [
      {
        title: "Sample: Parent and teacher meeting",
        body: "Parents are welcome on Saturday from 10 am to 1 pm. This is sample text.",
        audience: "EVERYONE",
        authorId: admin.id,
        isDemo: true,
        createdAt: addDays(now, -6),
      },
      {
        title: "Sample: Staff meeting",
        body: "All teachers please meet in the library on Friday at 4 pm. This is sample text.",
        audience: "TEACHERS",
        authorId: head.id,
        isDemo: true,
        createdAt: addDays(now, -3),
      },
      {
        title: "Sample: Science project for Class 8 A",
        body: "Bring a labelled drawing of a plant cell on Monday. This is sample text.",
        audience: "STUDENTS",
        gradeId: class8.id,
        sectionId: sectionA.id,
        authorId: inCharge.id,
        isDemo: true,
        createdAt: addDays(now, -1),
      },
    ],
  });
  return notes;
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Sample data is not for a live site.");
  }
  const command = process.argv[2];
  const options = { maxWait: 10_000, timeout: 60_000 };
  let notes: string[];
  if (command === "clear") {
    notes = await prisma.$transaction(clearDemo, options);
    fs.rmSync(PASSWORD_FILE, { force: true });
    console.log("Sample data removed.");
  } else if (command === "seed") {
    const password = demoPassword();
    const hash = await bcrypt.hash(password, 12);
    notes = await prisma.$transaction((tx) => seedDemo(tx, hash), options);
    fs.writeFileSync(
      PASSWORD_FILE,
      `Sample accounts. All of them use this password.\nPassword: ${password}\n\n` +
        "Teachers: DEMO-HEAD, DEMO-INCHARGE, DEMO-SUBJECT, DEMO-MENTOR, DEMO-STAFF\n" +
        "Students: DEMO-S01 to S06 (Class 8), S07 to S12 (Class 7), S13 to S18 (Class 6), S19 to S24 (Class 5)\n" +
        "Tuition students: DEMO-T01 to T04. T03 has paid 2 months ahead.\n",
      { mode: 0o600 }
    );
    console.log(`Sample data added. The login details are in ${PASSWORD_FILE}`);
  } else {
    throw new Error("Use: npm run demo:seed or npm run demo:clear");
  }
  notes.forEach((n) => console.log(n));
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
