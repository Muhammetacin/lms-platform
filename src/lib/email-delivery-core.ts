export type TransactionalEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export interface TransactionalEmailProvider {
  send(message: TransactionalEmail): Promise<void>;
}

export type EmailDeliveryFailureCode =
  | "configuration"
  | "provider_rejected"
  | "network"
  | "timeout";

export type EmailDeliveryDiagnostics = {
  providerStatus: number;
  providerCode?: string;
  ipNotAuthorized?: true;
};

/** A deliberately sanitized provider error; never attach request/response data. */
export class EmailDeliveryError extends Error {
  readonly code: EmailDeliveryFailureCode;
  readonly diagnostics?: EmailDeliveryDiagnostics;

  constructor(code: EmailDeliveryFailureCode, diagnostics?: EmailDeliveryDiagnostics) {
    super("Transactional email delivery failed.");
    this.name = "EmailDeliveryError";
    this.code = code;
    this.diagnostics = diagnostics;
  }
}
