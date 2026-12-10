/** Decide what a spam report should do after the message is marked junk. */
export function describeSpamReport(input: {
  reportTo: string | null;
  hasRaw: boolean;
  canSend: boolean;
}): { shouldForward: boolean; message: string } {
  const reportTo = input.reportTo?.trim() || "";
  if (!reportTo) {
    return {
      shouldForward: false,
      message: "已标为垃圾。没有设置举报收件人，原信没有外送。",
    };
  }
  if (!input.hasRaw) {
    return {
      shouldForward: false,
      message: "已标为垃圾。这封信没有保存原始邮件，无法外送。",
    };
  }
  if (!input.canSend) {
    return {
      shouldForward: false,
      message: "已标为垃圾。这台账册还不能外送邮件，原信没有外送。",
    };
  }
  return {
    shouldForward: true,
    message: `已标为垃圾，并把原信转到 ${reportTo}。`,
  };
}
