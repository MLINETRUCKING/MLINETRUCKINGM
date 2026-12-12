export const STATUS_TONE = { DRAFT: "bg-secondary", APPROVED: "bg-primary text-primary-foreground", PAID: "text-muted-foreground" } as const;
export const money = (v: string | number) => Number(v).toLocaleString("en-US", { style: "currency", currency: "USD" });
