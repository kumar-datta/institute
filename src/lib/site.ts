import { prisma } from "./db";

/** Words used when the home page text has not been added to the database yet. */
const SCHOOL = {
  instituteName: "Bala Edu Center",
  shortName: "BEC",
  tagline: "",
  description: "",
  primaryCta: "Explore Programs",
  secondaryCta: "Contact Admissions",
};
const CONTACT = { address: "", phone: "", email: "", hours: "" };

export type School = typeof SCHOOL;
export type Contact = typeof CONTACT;

/** Reads home page sections, which are stored as text in the SiteContent table. */
export async function siteSections(names?: string[]): Promise<Map<string, unknown>> {
  const rows = await prisma.siteContent.findMany({
    where: names ? { section: { in: names } } : undefined,
  });
  return new Map(
    rows.flatMap((row) => {
      try {
        return [[row.section, JSON.parse(row.data) as unknown] as const];
      } catch {
        return [];
      }
    })
  );
}

export function schoolFrom(sections: Map<string, unknown>): { school: School; contact: Contact } {
  return {
    school: { ...SCHOOL, ...(sections.get("hero") as Partial<School> | undefined) },
    contact: { ...CONTACT, ...(sections.get("contact") as Partial<Contact> | undefined) },
  };
}

/** The school's name and contact details, for the header and footer. */
export async function schoolDetails() {
  return schoolFrom(await siteSections(["hero", "contact"]));
}
