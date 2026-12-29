import { prisma } from "./db";

export type AuditAction =
  | "LOGIN_SUCCESS"
  | "LOGIN_FAILED"
  | "ACCOUNT_LOCKED"
  | "LOGOUT"
  | "CHANGE_PASSWORD"
  | "CREATE_TEACHER"
  | "EDIT_TEACHER"
  | "RESET_TEACHER_PASSWORD"
  | "DEACTIVATE_TEACHER"
  | "REACTIVATE_TEACHER"
  | "CREATE_STUDENT"
  | "EDIT_STUDENT"
  | "RESET_STUDENT_PASSWORD"
  | "DEACTIVATE_STUDENT"
  | "REACTIVATE_STUDENT"
  | "BULK_IMPORT_STUDENTS"
  | "ADD_TEXTBOOK"
  | "EDIT_TEXTBOOK"
  | "REMOVE_TEXTBOOK"
  | "ADD_LESSON"
  | "EDIT_LESSON"
  | "REMOVE_LESSON"
  | "SET_FEE_PLAN"
  | "SET_FEE_DISCOUNT"
  | "RECORD_PAYMENT"
  | "REVERSE_PAYMENT"
  | "POST_ANNOUNCEMENT"
  | "REMOVE_ANNOUNCEMENT";

interface LogAuditParams {
  action: AuditAction;
  actorId?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function logAudit({
  action,
  actorId = null,
  targetId = null,
  metadata,
  ipAddress = null,
}: LogAuditParams) {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        actorId,
        targetId,
        metadata: metadata ? JSON.stringify(metadata) : null,
        ipAddress,
      },
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}
