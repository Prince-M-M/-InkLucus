import { db } from "./db";
import { DomainError } from "./errors";
import { ageOn } from "./age";

export const ID_TYPES = ["National ID", "Passport", "Driver's licence", "Other"] as const;

export type PersonalDetails = {
  legalName: string;
  dateOfBirth: string; // YYYY-MM-DD
  nationality: string;
  idType: string;
  idNumber: string;
  address: string;
  phone: string;
};

/** Checks the personal details authors give on the submission form (needed for contracts and payment). */
export function validatePersonal(d: PersonalDetails) {
  const t = (s: string, max: number) => s.trim().replace(/\s+/g, " ").slice(0, max);
  const v = {
    legalName: t(d.legalName, 120), nationality: t(d.nationality, 60), idType: t(d.idType, 40), idNumber: t(d.idNumber, 40),
    address: d.address.trim().slice(0, 500), phone: t(d.phone, 30),
  };
  if (v.legalName.length < 3) throw new DomainError("INVALID", "Enter your full legal name");
  if (!v.nationality) throw new DomainError("INVALID", "Enter your nationality");
  if (!ID_TYPES.includes(v.idType as (typeof ID_TYPES)[number])) throw new DomainError("INVALID", "Choose the type of ID");
  if (v.idNumber.length < 3) throw new DomainError("INVALID", "Enter your ID number");
  if (v.address.length < 8) throw new DomainError("INVALID", "Enter your mailing address");
  if (!/^\+?[0-9 ()-]{7,20}$/.test(v.phone)) throw new DomainError("INVALID", "Enter a contact phone number, e.g. +263 77 123 4567");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dateOfBirth)) throw new DomainError("INVALID", "Enter your date of birth");
  const dob = new Date(`${d.dateOfBirth}T00:00:00Z`);
  if (Number.isNaN(dob.getTime()) || dob > new Date() || ageOn(dob) < 13) throw new DomainError("INVALID", "Enter a valid date of birth (13 or older)");
  return { ...v, dateOfBirth: dob };
}

export async function saveAuthorDetails(userId: string, d: PersonalDetails) {
  const v = validatePersonal(d);
  return db.authorDetails.upsert({ where: { userId }, update: v, create: { ...v, userId } });
}
