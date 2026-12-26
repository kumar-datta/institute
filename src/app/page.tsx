import Link from "next/link";
import {
  Award,
  BookOpen,
  Compass,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  Sparkles,
  Users,
  ArrowRight,
  Clock,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCurrentUser, getDashboardPathForRole } from "@/lib/auth";
import { LandingNavbar } from "@/components/LandingNavbar";

interface HeroContent {
  instituteName: string;
  shortName: string;
  tagline: string;
  description: string;
  primaryCta: string;
  secondaryCta: string;
}

interface StatItem {
  label: string;
  value: string;
  detail: string;
}

interface CoursesContent {
  currentTitle: string;
  currentDescription: string;
  currentClasses: string[];
  expansionTitle: string;
  expansionDescription: string;
  expansionPhases: string[];
  nonAcademic: { title: string; description: string }[];
}

interface AchievementItem {
  category: string;
  title: string;
  detail: string;
}

interface AlumniContent {
  heading: string;
  subheading: string;
  destinations: { pathway: string; detail: string }[];
}

interface BeyondItem {
  name: string;
  schedule: string;
}

interface NoticeItem {
  date: string;
  title: string;
  summary: string;
}

interface ContactContent {
  address: string;
  phone: string;
  email: string;
  hours: string;
  socials: { label: string; href: string }[];
}

export default async function HomePage() {
  const [contentRows, currentUser] = await Promise.all([
    prisma.siteContent.findMany(),
    getCurrentUser(),
  ]);

  const sections = new Map<string, unknown>();
  for (const row of contentRows) {
    try {
      sections.set(row.section, JSON.parse(row.data));
    } catch {
      sections.set(row.section, {});
    }
  }

  const hero = (sections.get("hero") as HeroContent) ?? {
    instituteName: "Bala Edu Center",
    shortName: "BEC",
    tagline: "Nurturing Curiosity, Character, and Academic Excellence",
    description:
      "A forward-thinking learning community building strong foundations from Class 1 to Class 7, with structured expansion underway through Class 12.",
    primaryCta: "Explore Programs",
    secondaryCta: "Contact Admissions",
  };
  const stats = (sections.get("stats") as StatItem[]) ?? [];
  const courses = (sections.get("courses") as CoursesContent) ?? {
    currentTitle: "Current Programs",
    currentDescription: "",
    currentClasses: [],
    expansionTitle: "Planned Expansion",
    expansionDescription: "",
    expansionPhases: [],
    nonAcademic: [],
  };
  const achievements = (sections.get("achievements") as AchievementItem[]) ?? [];
  const alumni = (sections.get("alumni") as AlumniContent) ?? {
    heading: "Higher Education & Alumni Pathways",
    subheading: "",
    destinations: [],
  };
  const beyond = (sections.get("beyond_academics") as BeyondItem[]) ?? [];
  const notices = (sections.get("notices") as NoticeItem[]) ?? [];
  const contact = (sections.get("contact") as ContactContent) ?? {
    address: "",
    phone: "",
    email: "",
    hours: "",
    socials: [],
  };

  const loggedInDashboardPath = currentUser
    ? currentUser.mustChangePassword
      ? "/change-password"
      : getDashboardPathForRole(currentUser.role)
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <LandingNavbar
        instituteName={hero.instituteName}
        shortName={hero.shortName}
        loggedInDashboardPath={loggedInDashboardPath}
        loggedInName={currentUser?.name ?? null}
      />

      {/* 1. Hero Section */}
      <section
        id="home"
        className="relative overflow-hidden bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-900 text-white"
      >
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-semibold tracking-wide text-indigo-200 ring-1 ring-indigo-400/30">
              <Sparkles className="h-3.5 w-3.5" />
              Academic Excellence &amp; Holistic Growth
            </span>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
              {hero.instituteName}
            </h1>
            <p className="mt-3 text-xl font-medium text-indigo-200 sm:text-2xl">
              {hero.tagline}
            </p>
            <p className="mt-5 text-base leading-relaxed text-slate-300 sm:text-lg">
              {hero.description}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#courses"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-indigo-950 shadow-sm hover:bg-indigo-50 transition"
              >
                {hero.primaryCta}
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#contact"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white hover:bg-white/20 transition"
              >
                {hero.secondaryCta}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Institute at a Glance */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            Institute at a Glance
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Verified milestones and community strength.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="text-3xl font-extrabold text-indigo-600">
                {stat.value}
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-900">
                {stat.label}
              </div>
              <div className="mt-1 text-xs text-slate-500">{stat.detail}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Courses and Programs */}
      <section
        id="courses"
        className="border-y border-slate-200 bg-white py-16"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 flex items-center gap-2.5">
            <BookOpen className="h-6 w-6 text-indigo-600" />
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Courses &amp; Programs
            </h2>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-6">
              <span className="inline-block rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
                Currently Offered
              </span>
              <h3 className="mt-3 text-xl font-bold text-slate-900">
                {courses.currentTitle}
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                {courses.currentDescription}
              </p>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                {courses.currentClasses.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-indigo-600 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
              <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                Planned Expansion
              </span>
              <h3 className="mt-3 text-xl font-bold text-slate-900">
                {courses.expansionTitle}
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                {courses.expansionDescription}
              </p>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                {courses.expansionPhases.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-600 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Non-Academic Programs */}
          <div className="mt-8">
            <h3 className="text-lg font-bold text-slate-900">
              Co-Curricular &amp; Skill Programs
            </h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {courses.nonAcademic.map((prog) => (
                <div
                  key={prog.title}
                  className="rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="font-semibold text-slate-900">
                    {prog.title}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {prog.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Achievements & Results */}
      <section
        id="achievements"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="mb-8 flex items-center gap-2.5">
          <Award className="h-6 w-6 text-indigo-600" />
          <div>
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Achievements &amp; Results
            </h2>
            <p className="text-sm text-slate-600">
              Academic toppers, Olympiads, sports, and campus milestones.
            </p>
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {achievements.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <span className="inline-block rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                {item.category}
              </span>
              <h3 className="mt-3 text-base font-bold text-slate-900">
                {item.title}
              </h3>
              <p className="mt-2 text-sm text-slate-600">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Alumni / Higher Education Destinations & 6. Beyond Academics */}
      <section className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <div className="flex items-center gap-2.5">
              <Compass className="h-6 w-6 text-indigo-600" />
              <h2 className="text-2xl font-bold text-slate-900">
                {alumni.heading}
              </h2>
            </div>
            <p className="mt-2 text-sm text-slate-600">{alumni.subheading}</p>
            <div className="mt-5 space-y-3">
              {alumni.destinations.map((dest) => (
                <div
                  key={dest.pathway}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="font-semibold text-slate-900">
                    {dest.pathway}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{dest.detail}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2.5">
              <Users className="h-6 w-6 text-indigo-600" />
              <h2 className="text-2xl font-bold text-slate-900">
                Beyond Academics
              </h2>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Clubs, student societies, and annual campus events.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {beyond.map((club) => (
                <div
                  key={club.name}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                >
                  <div className="font-semibold text-slate-900">
                    {club.name}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{club.schedule}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 7. Notices / Updates */}
      {notices.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-center gap-2.5">
            <Megaphone className="h-6 w-6 text-indigo-600" />
            <h2 className="text-2xl font-bold text-slate-900">
              Notices &amp; Updates
            </h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {notices.map((notice) => (
              <div
                key={notice.title}
                className="rounded-2xl border border-slate-200 bg-white p-5"
              >
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                  {notice.date}
                </span>
                <h3 className="mt-1 text-base font-bold text-slate-900">
                  {notice.title}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  {notice.summary}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8. Contact & Footer */}
      <footer
        id="contact"
        className="bg-slate-900 text-slate-300"
      >
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <h3 className="text-lg font-bold text-white">
                {hero.instituteName}
              </h3>
              <p className="mt-2 text-sm text-slate-400">{hero.tagline}</p>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="font-semibold text-white">Contact Details</div>
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 text-indigo-400 shrink-0" />
                <span>{contact.address}</span>
              </p>
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-indigo-400 shrink-0" />
                <span>{contact.phone}</span>
              </p>
              <p className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-indigo-400 shrink-0" />
                <span>{contact.email}</span>
              </p>
              <p className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-indigo-400 shrink-0" />
                <span>{contact.hours}</span>
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="font-semibold text-white">Portal Access</div>
              <div className="flex flex-col gap-1.5">
                <Link href="/login/admin" className="hover:text-white transition">
                  Admin Portal Login
                </Link>
                <Link href="/login/teacher" className="hover:text-white transition">
                  Teacher Portal Login
                </Link>
                <Link href="/login/student" className="hover:text-white transition">
                  Student Portal Login
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-10 border-t border-slate-800 pt-6 text-center text-xs text-slate-500">
            © {new Date().getFullYear()} {hero.instituteName}. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
