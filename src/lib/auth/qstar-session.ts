export type QstarRole = "pentadbir" | "peneraju" | "ptj";

export type QstarSession = {
  authUserId: string;
  qstarUserId: string;
  email: string;
  roles: QstarRole[];
  criterionIds: string[];
  ptjIds: string[];
};

export function isUpmEmail(email: string): boolean {
  return /^[A-Z0-9._%+-]+@upm\.edu\.my$/i.test(email.trim());
}
