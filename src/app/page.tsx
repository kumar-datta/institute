import { getCurrentUser, getDashboardPathForRole } from "@/lib/auth";
import { BOARD_LABEL, BOARDS, sortSubjects } from "@/lib/boards";
import { prisma } from "@/lib/db";
import { schoolFrom, siteSections } from "@/lib/site";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { panelClass, primaryButton, secondaryButton } from "@/components/ui/styles";

interface Item {
  title: string;
  detail: string;
  category?: string;
}

/** Classes in a row that have the same subjects, such as Classes 1 to 7. */
async function subjectsByClass() {
  const grades = await prisma.grade.findMany({
    where: { isOffered: true },
    include: { subjects: { distinct: ["subjectId"], select: { subject: true } } },
    orderBy: { level: "asc" },
  });
  const groups: { from: number; to: number; subjects: string }[] = [];
  for (const g of grades) {
    const subjects = sortSubjects(g.subjects.map((s) => s.subject)).map((s) => s.name).join(", ");
    const last = groups.at(-1);
    if (last && last.subjects === subjects) last.to = g.level;
    else groups.push({ from: g.level, to: g.level, subjects });
  }
  return groups;
}

export default async function HomePage() {
  const [sections, user, classes] = await Promise.all([
    siteSections(),
    getCurrentUser(),
    subjectsByClass(),
  ]);
  const read = <T,>(name: string, empty: T) => (sections.get(name) as T | undefined) ?? empty;
  const { school, contact } = schoolFrom(sections);
  const stats = read<{ label: string; value: string; detail: string }[]>("stats", []);
  const courses = read<{
    currentTitle?: string;
    currentDescription?: string;
    nonAcademic?: { title: string; description: string }[];
  }>("courses", {});
  const achievements = read<Item[]>("achievements", []);
  const alumni = read<{
    heading?: string;
    subheading?: string;
    destinations?: { pathway: string; detail: string }[];
  }>("alumni", {});
  const clubs = read<{ name: string; schedule: string }[]>("beyond_academics", []);
  const notices = read<{ date: string; title: string; summary: string }[]>("notices", []);

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <SiteHeader
        school={school}
        contact={contact}
        signedIn={
          user && {
            name: user.name,
            href: user.mustChangePassword ? "/change-password" : getDashboardPathForRole(user.role),
          }
        }
      />
      <main>
        <section id="home" className="border-b border-slate-300 bg-navy-50">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-5 lg:gap-12 lg:py-14">
            <div className="lg:col-span-3">
              <h1 className="text-3xl font-semibold leading-tight text-navy-800 sm:text-4xl">
                {school.instituteName}
              </h1>
              <p className="mt-3 font-serif text-xl text-navy-700">{school.tagline}</p>
              <p className="mt-4 max-w-prose text-base leading-relaxed text-slate-700">
                {school.description}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a href="#classes" className={primaryButton}>
                  {school.primaryCta}
                </a>
                <a href="#contact" className={secondaryButton}>
                  {school.secondaryCta}
                </a>
              </div>
            </div>
            {notices.length > 0 && (
              <section id="notices" aria-labelledby="notices-title" className={`${panelClass} lg:col-span-2`}>
                <h2
                  id="notices-title"
                  className="border-b-2 border-gold-500 px-5 py-3 text-lg font-semibold text-navy-800"
                >
                  Notices
                </h2>
                <ul className="divide-y divide-slate-200">
                  {notices.map((n) => (
                    <li key={n.title} className="px-5 py-4">
                      <p className="text-xs font-semibold text-gold-700">{n.date}</p>
                      <h3 className="mt-0.5 font-sans text-base font-semibold">{n.title}</h3>
                      <p className="mt-1 text-sm text-slate-600">{n.summary}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </section>

        <Section id="about" title="About the School">
          <dl className="grid border-l border-t border-slate-300 sm:grid-cols-2 lg:grid-cols-5">
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col border-b border-r border-slate-300 p-5">
                <dt className="order-2 mt-1 text-sm font-semibold">{s.label}</dt>
                <dd className="order-1 text-3xl font-semibold text-navy-700">{s.value}</dd>
                <dd className="order-3 mt-1 text-xs text-slate-600">{s.detail}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="classes" title="Classes and Boards" shaded>
          <h3 className="text-lg font-semibold text-navy-700">{courses.currentTitle}</h3>
          <p className="mt-2 max-w-prose text-base text-slate-700">{courses.currentDescription}</p>
          <div className={`${panelClass} mt-5 overflow-x-auto`}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-300 bg-navy-50 text-navy-800">
                <tr>
                  <th className="px-5 py-3 font-semibold">Classes</th>
                  <th className="px-5 py-3 font-semibold">Boards</th>
                  <th className="px-5 py-3 font-semibold">Subjects</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {classes.map((c) => (
                  <tr key={c.from}>
                    <th className="whitespace-nowrap px-5 py-3 font-semibold">
                      {c.from === c.to ? `Class ${c.from}` : `Classes ${c.from} to ${c.to}`}
                    </th>
                    <td className="px-5 py-3">{BOARDS.map((b) => BOARD_LABEL[b]).join(" and ")}</td>
                    <td className="px-5 py-3">{c.subjects}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section id="achievements" title="Achievements">
          <ul className="grid gap-x-10 sm:grid-cols-2">
            {achievements.map((a) => (
              <li key={a.title} className="border-t border-slate-300 py-5">
                <p className="text-xs font-semibold text-gold-700">{a.category}</p>
                <h3 className="mt-1 text-lg font-semibold text-navy-700">{a.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{a.detail}</p>
              </li>
            ))}
          </ul>
          {alumni.destinations && (
            <>
              <h3 className="mt-8 text-xl font-semibold text-navy-800">{alumni.heading}</h3>
              <p className="mt-1 text-sm text-slate-600">{alumni.subheading}</p>
              <dl className="mt-4 divide-y divide-slate-200 border-y border-slate-300">
                {alumni.destinations.map((d) => (
                  <div key={d.pathway} className="gap-6 py-3 text-sm sm:grid sm:grid-cols-3">
                    <dt className="font-semibold">{d.pathway}</dt>
                    <dd className="text-slate-600 sm:col-span-2">{d.detail}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </Section>

        <Section id="activities" title="Activities and Skills" shaded>
          <div className="grid gap-8 lg:grid-cols-2">
            <DetailList
              title="Programs"
              rows={(courses.nonAcademic ?? []).map((p) => [p.title, p.description])}
            />
            <DetailList title="Clubs and events" rows={clubs.map((c) => [c.name, c.schedule])} />
          </div>
        </Section>

        <Section id="contact" title="Admissions and Contact">
          <div className="grid gap-8 lg:grid-cols-2">
            <p className="max-w-prose text-base text-slate-700">
              For admissions, fees and visits, please call, write to or visit the school office
              during office hours.
            </p>
            <dl className="divide-y divide-slate-200 border-y border-slate-300 text-sm">
              {[
                ["Address", contact.address],
                ["Phone", contact.phone],
                ["Email", contact.email],
                ["Office hours", contact.hours],
              ].map(([label, value]) => (
                <div key={label} className="grid grid-cols-3 gap-4 py-3">
                  <dt className="font-semibold">{label}</dt>
                  <dd className="col-span-2 break-words text-slate-700">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Section>
      </main>
      <SiteFooter school={school} contact={contact} />
    </div>
  );
}

function Section({
  id,
  title,
  shaded = false,
  children,
}: {
  id: string;
  title: string;
  shaded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={shaded ? "border-y border-slate-300 bg-slate-50" : ""}>
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="mb-6 text-2xl font-semibold text-navy-800 sm:text-3xl">
          {title}
          <span aria-hidden="true" className="mt-2 block h-0.5 w-14 bg-gold-500" />
        </h2>
        {children}
      </div>
    </section>
  );
}

function DetailList({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <div>
      <h3 className="text-lg font-semibold text-navy-700">{title}</h3>
      <dl className="mt-3 divide-y divide-slate-200 border-y border-slate-300 bg-white text-sm">
        {rows.map(([name, detail]) => (
          <div key={name} className="px-4 py-3">
            <dt className="font-semibold">{name}</dt>
            <dd className="mt-0.5 text-slate-600">{detail}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
