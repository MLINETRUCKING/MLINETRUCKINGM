export const ROLES = ["OWNER", "OFFICE", "ACCOUNTANT", "DRIVER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  OWNER: "Owner",
  OFFICE: "Office / dispatch",
  ACCOUNTANT: "Accountant",
  DRIVER: "Driver",
};

/** Which roles may open each console section. Drivers see only their own records inside a section. */
export const SECTIONS = [
  { to: "/", label: "Dashboard", roles: ROLES, phase: 6 },
  { to: "/drivers", label: "Drivers", roles: ["OWNER", "OFFICE", "ACCOUNTANT"], phase: 1 },
  { to: "/fleet", label: "Fleet", roles: ["OWNER", "OFFICE", "ACCOUNTANT"], phase: 1 },
  { to: "/compliance", label: "Compliance", roles: ROLES, phase: 2 },
  { to: "/loads", label: "Loads", roles: ROLES, phase: 3 },
  { to: "/dispatch", label: "Dispatch", roles: ["OWNER", "OFFICE", "ACCOUNTANT"], phase: 3 },
  { to: "/billing", label: "Billing", roles: ["OWNER", "OFFICE", "ACCOUNTANT"], phase: 5 },
  { to: "/settlements", label: "Settlements", roles: ROLES, phase: 4 },
  { to: "/money", label: "Money", roles: ["OWNER", "ACCOUNTANT"], phase: 5 },
  { to: "/ifta", label: "IFTA", roles: ["OWNER", "OFFICE", "ACCOUNTANT"], phase: 5 },
  { to: "/reports", label: "Reports", roles: ["OWNER", "ACCOUNTANT"], phase: 6 },
  { to: "/settings", label: "Settings", roles: ["OWNER"], phase: 0 },
] as const satisfies readonly { to: string; label: string; roles: readonly Role[]; phase: number }[];

export function canSee(role: Role, section: { roles: readonly Role[] }) {
  return section.roles.includes(role);
}

/** Accountants read only. */
export function canWrite(role: Role) {
  return role !== "ACCOUNTANT";
}
