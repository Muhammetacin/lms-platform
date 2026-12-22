// LMS-160 (#170): bewaartermijnen, approved by the school owner on 15 December 2026.
// Pure helpers only; the database work lives in retention-prisma-store.ts.

/** A deactivated membership (and the account, when it was the last school) is deleted 12 months after deactivation. */
export const INACTIVE_MEMBER_RETENTION_MONTHS = 12;
/** The school sees the member on the "binnenkort verwijderd" list this many days before the deletion. */
export const DELETION_NOTICE_DAYS = 30;
/** Closed feedback tickets (text, comments) are deleted 2 years after closing. */
export const FEEDBACK_TEXT_RETENTION_MONTHS = 24;
/** AI generation log (who generated what, tokens, cost). */
export const AI_LOG_RETENTION_MONTHS = 12;
/** v1.6.0: an AI proposal that was not added disappears from "Eerder gemaakt" and loses its content after 30 days. */
export const AI_PROPOSAL_KEEP_DAYS = 30;
/** Invitations are removed 30 days after they expire. */
export const INVITATION_GRACE_DAYS = 30;
/** Password reset links are removed 24 hours after they expire. */
export const RESET_LINK_GRACE_HOURS = 24;

const DAY_MS = 24 * 60 * 60 * 1000;

export function addUtcMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

/** The moment a deactivated membership is deleted, or null for an active one. */
export function scheduledDeletionDate(deactivatedAt: Date | null | undefined): Date | null {
  return deactivatedAt ? addUtcMonths(deactivatedAt, INACTIVE_MEMBER_RETENTION_MONTHS) : null;
}

/** True when the deletion falls within the notice period (or is already overdue). */
export function isDeletionSoon(deletionDate: Date | null, now: Date, noticeDays = DELETION_NOTICE_DAYS): boolean {
  return deletionDate !== null && deletionDate.getTime() - now.getTime() <= noticeDays * DAY_MS;
}

export type RetentionCutoffs = {
  /** Memberships deactivated before this moment are deleted. */
  inactiveMembers: Date;
  /** Feedback tickets closed before this moment are deleted. */
  feedbackTickets: Date;
  /** AI generations created before this moment are deleted. */
  aiGenerations: Date;
  /** Proposals (not added) created before this moment lose their content; the log line stays. */
  aiProposals: Date;
  /** Sessions that expired before this moment are deleted. */
  sessions: Date;
  /** Invitations that expired before this moment are deleted. */
  invitations: Date;
  /** Password reset links that expired before this moment are deleted. */
  resetLinks: Date;
  /** Login rate-limit windows that ended before this moment are deleted. */
  loginAttempts: Date;
};

export function retentionCutoffs(now: Date): RetentionCutoffs {
  return {
    inactiveMembers: addUtcMonths(now, -INACTIVE_MEMBER_RETENTION_MONTHS),
    feedbackTickets: addUtcMonths(now, -FEEDBACK_TEXT_RETENTION_MONTHS),
    aiGenerations: addUtcMonths(now, -AI_LOG_RETENTION_MONTHS),
    aiProposals: new Date(now.getTime() - AI_PROPOSAL_KEEP_DAYS * DAY_MS),
    sessions: new Date(now),
    invitations: new Date(now.getTime() - INVITATION_GRACE_DAYS * DAY_MS),
    resetLinks: new Date(now.getTime() - RESET_LINK_GRACE_HOURS * 60 * 60 * 1000),
    loginAttempts: new Date(now),
  };
}

export type RetentionCounts = {
  inactiveMembers: number;
  deletedAccounts: number;
  feedbackTickets: number;
  aiGenerations: number;
  aiProposals: number;
  sessions: number;
  invitations: number;
  resetLinks: number;
  loginAttempts: number;
};

/** One line per category, without any record contents. */
export function formatRetentionReport(counts: RetentionCounts, dryRun: boolean): string {
  const verb = dryRun ? "Would remove" : "Removed";
  return [
    `${verb} ${counts.inactiveMembers} membership(s) deactivated more than ${INACTIVE_MEMBER_RETENTION_MONTHS} months ago (${counts.deletedAccounts} account(s) without another school).`,
    `${verb} ${counts.feedbackTickets} feedback ticket(s) closed more than ${FEEDBACK_TEXT_RETENTION_MONTHS} months ago.`,
    `${verb} ${counts.aiGenerations} AI log entr(ies) older than ${AI_LOG_RETENTION_MONTHS} months.`,
    `${dryRun ? "Would clear" : "Cleared"} ${counts.aiProposals} AI proposal(s) not added within ${AI_PROPOSAL_KEEP_DAYS} days.`,
    `${verb} ${counts.sessions} expired session(s).`,
    `${verb} ${counts.invitations} invitation(s) expired more than ${INVITATION_GRACE_DAYS} days ago.`,
    `${verb} ${counts.resetLinks} password reset link(s) expired more than ${RESET_LINK_GRACE_HOURS} hours ago.`,
    `${verb} ${counts.loginAttempts} old login rate-limit window(s).`,
  ].join("\n") + "\n";
}
