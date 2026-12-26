import crypto from "crypto";
import { PrismaClient, Role, UserStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  // 1. Seed default Admin account for Bala Edu Center (idempotent)
  const adminLoginId = "BALA@EDU.AC.IN";
  const adminEmail = "bala@edu.ac.in";
  const generatedRandom = crypto.randomBytes(8).toString("base64url");
  const initialPassword = process.env.SEED_ADMIN_PASSWORD || generatedRandom;
  const adminPasswordHash = await bcrypt.hash(initialPassword, 12);

  await prisma.user.deleteMany({
    where: { loginId: "ADMIN-001", role: Role.ADMIN },
  });

  const existingAdmin = await prisma.user.findUnique({
    where: { loginId: adminLoginId },
  });

  if (!existingAdmin) {
    await prisma.user.create({
      data: {
        loginId: adminLoginId,
        email: adminEmail,
        name: "Bala",
        role: Role.ADMIN,
        passwordHash: adminPasswordHash,
        status: UserStatus.ACTIVE,
        mustChangePassword: true,
      },
    });
    console.log(`Created Admin Login ID: ${adminEmail}`);
    console.log(`One-time Random Password: ${initialPassword}`);
  } else {
    console.log(`Admin ${adminEmail} already exists (password unchanged).`);
  }

  // 2. Seed Grades 1–12 (1–8 currently offered, 9–12 planned expansion)
  const grades = [];
  for (let level = 1; level <= 12; level++) {
    const grade = await prisma.grade.upsert({
      where: { level },
      update: { isOffered: level <= 8 },
      create: {
        level,
        name: `Class ${level}`,
        isOffered: level <= 8,
      },
    });
    grades.push(grade);
  }

  // 3. Seed Sections A, B, C
  const sectionNames = ["A", "B", "C"];
  const sectionMap = new Map<string, string>();
  for (const name of sectionNames) {
    const section = await prisma.section.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    sectionMap.set(name, section.id);
  }

  // 4. Seed Standard-Wise Subjects
  const subjectList = [
    { name: "Telugu", code: "TEL" },
    { name: "Hindi", code: "HIN" },
    { name: "English", code: "ENG" },
    { name: "Maths", code: "MATH" },
    { name: "Science", code: "SCI" },
    { name: "Physics", code: "PHY" },
    { name: "Chemistry", code: "CHE" },
    { name: "Biology", code: "BIO" },
    { name: "Social", code: "SOC" },
  ];

  const subjectMap = new Map<string, string>();
  for (const sub of subjectList) {
    const subject = await prisma.subject.upsert({
      where: { code: sub.code },
      update: { name: sub.name },
      create: sub,
    });
    subjectMap.set(sub.name, subject.id);
  }

  const subjectsByStandard: Record<number, string[]> = {
    1: ["Telugu", "Hindi", "English", "Maths", "Science", "Social"],
    2: ["Telugu", "Hindi", "English", "Maths", "Science", "Social"],
    3: ["Telugu", "Hindi", "English", "Maths", "Science", "Social"],
    4: ["Telugu", "Hindi", "English", "Maths", "Science", "Social"],
    5: ["Telugu", "Hindi", "English", "Maths", "Science", "Social"],
    6: ["Telugu", "Hindi", "English", "Maths", "Science", "Social"],
    7: ["Telugu", "Hindi", "English", "Maths", "Science", "Social"],
    8: ["Telugu", "Hindi", "English", "Maths", "Physics", "Chemistry", "Biology", "Social"],
  };

  // Reset grade-subject mappings for seeded standards 1–8 so only applicable subjects appear
  for (const grade of grades) {
    const allowedNames = subjectsByStandard[grade.level];
    if (!allowedNames) continue;

    await prisma.gradeSubject.deleteMany({
      where: { gradeId: grade.id },
    });

    for (const subName of allowedNames) {
      const subjectId = subjectMap.get(subName);
      if (!subjectId) continue;
      await prisma.gradeSubject.upsert({
        where: {
          gradeId_subjectId: {
            gradeId: grade.id,
            subjectId,
          },
        },
        update: {},
        create: {
          gradeId: grade.id,
          subjectId,
        },
      });
    }
  }

  // 4b. Seed 8th Standard Biology Textbook & 12 Lessons
  const grade8 = grades.find((g) => g.level === 8);
  const biologyId = subjectMap.get("Biology");
  if (grade8 && biologyId) {
    const bioTextbook = await prisma.textbook.upsert({
      where: {
        gradeId_subjectId_fileName: {
          gradeId: grade8.id,
          subjectId: biologyId,
          fileName: "8 bio sci em 2020-21.pdf",
        },
      },
      update: {
        title: "Class 8 Biology (English Medium, 2020–21)",
      },
      create: {
        title: "Class 8 Biology (English Medium, 2020–21)",
        fileName: "8 bio sci em 2020-21.pdf",
        gradeId: grade8.id,
        subjectId: biologyId,
      },
    });

    const bioLessons = [
      {
        num: 1,
        title: "What is Science?",
        summary:
          "Nature of science, scientific method (observation, hypothesis, experimentation, analysis, conclusion), and role of biologists in understanding living organisms.",
      },
      {
        num: 2,
        title: "Cell – The Basic Unit of Life",
        summary:
          "Discovery of the cell by Robert Hooke, cell theory, prokaryotic vs eukaryotic cells, plant cell vs animal cell, cell organelles (nucleus, mitochondria, chloroplast, vacuole, cell wall, cell membrane, cytoplasm).",
      },
      {
        num: 3,
        title: "Story of Microorganisms – Part 1",
        summary:
          "Discovery of microorganisms by Antonie van Leeuwenhoek, types of microorganisms (bacteria, fungi, protozoa, algae, viruses), observing microbes under a microscope.",
      },
      {
        num: 4,
        title: "Story of Microorganisms – Part 2",
        summary:
          "Useful microorganisms (curd formation by Lactobacillus, fermentation, vaccines, antibiotics, nitrogen fixation by Rhizobium, soil fertility) and harmful microorganisms (diseases, food spoilage, food preservation methods).",
      },
      {
        num: 5,
        title: "Reproduction in Animals",
        summary:
          "Asexual reproduction (budding in Hydra, binary fission in Amoeba) and sexual reproduction in animals, fertilization (internal and external), oviparous vs viviparous animals, life cycle of frog and metamorphosis.",
      },
      {
        num: 6,
        title: "Reaching the Age of Adolescence",
        summary:
          "Puberty and adolescence, physical and emotional changes, role of endocrine glands and hormones (pituitary, thyroid, adrenal, pancreas, testes, ovaries), personal hygiene and balanced diet.",
      },
      {
        num: 7,
        title: "Biodiversity and its Conservation",
        summary:
          "Levels of biodiversity, endemic species, endangered and extinct species, Red Data Book, deforestation causes and effects, national parks, wildlife sanctuaries, and biosphere reserves.",
      },
      {
        num: 8,
        title: "Different Ecosystems",
        summary:
          "Biotic and abiotic components of ecosystems, producers, consumers, decomposers, food chains and food webs, desert, pond, forest, and mangrove ecosystems, energy flow.",
      },
      {
        num: 9,
        title: "Production of Food from Plants",
        summary:
          "Agricultural practices: soil preparation, sowing, manuring and fertilizers, irrigation (drip and sprinkler), weeding, harvesting, storage, crop rotation, and high-yielding varieties.",
      },
      {
        num: 10,
        title: "Production of Food from Animals",
        summary:
          "Animal husbandry, dairy farming, poultry farming, apiculture (beekeeping), fisheries (aquaculture), nutrition value of milk, eggs, meat, and honey, care and shelter for livestock.",
      },
      {
        num: 11,
        title: "Not for Drinking – Not for Breathing",
        summary:
          "Air pollution (sources, greenhouse effect, acid rain, ozone depletion) and water pollution (industrial effluents, sewage, eutrophication, potable water, water purification and conservation).",
      },
      {
        num: 12,
        title: "Why Do We Fall Ill?",
        summary:
          "Health vs disease, acute and chronic diseases, infectious and non-infectious diseases, modes of transmission, immunity, vaccination, hygiene, and prevention strategies.",
      },
    ];

    for (const l of bioLessons) {
      const lesson = await prisma.lesson.upsert({
        where: {
          gradeId_subjectId_lessonNumber: {
            gradeId: grade8.id,
            subjectId: biologyId,
            lessonNumber: l.num,
          },
        },
        update: { title: l.title, summary: l.summary },
        create: {
          gradeId: grade8.id,
          subjectId: biologyId,
          lessonNumber: l.num,
          title: l.title,
          summary: l.summary,
        },
      });

      const existingChunk = await prisma.textbookChunk.findFirst({
        where: {
          textbookId: bioTextbook.id,
          lessonId: lesson.id,
          chunkIndex: l.num,
        },
      });

      if (!existingChunk) {
        await prisma.textbookChunk.create({
          data: {
            textbookId: bioTextbook.id,
            gradeId: grade8.id,
            subjectId: biologyId,
            lessonId: lesson.id,
            chunkIndex: l.num,
            content: `Class 8 Biology - Lesson ${l.num}: ${l.title}. Key syllabus concepts: ${l.summary}`,
          },
        });
      }
    }
  }

  // 4c. Seed example student Kumar (BEC2601, Standard 8)
  const sectionAId = sectionMap.get("A");
  if (grade8 && sectionAId) {
    const existingKumar = await prisma.user.findUnique({
      where: { loginId: "BEC2601" },
    });
    if (!existingKumar) {
      const kumarHash = await bcrypt.hash("Kumar@2026", 12);
      await prisma.user.create({
        data: {
          loginId: "BEC2601",
          name: "Kumar",
          role: Role.STUDENT,
          passwordHash: kumarHash,
          status: UserStatus.ACTIVE,
          mustChangePassword: false,
          studentProfile: {
            create: {
              studentId: "BEC2601",
              admissionNumber: "BEC2601",
              gradeId: grade8.id,
              sectionId: sectionAId,
              rollNumber: "01",
            },
          },
        },
      });
      console.log("Seeded Student: Kumar | ID: BEC2601 | Standard: 8 | Password: Kumar@2026");
    }
  }

  // 5. Seed Landing Page Content (site_content)
  const siteSections: Record<string, unknown> = {
    hero: {
      instituteName: "Bala Edu Center",
      shortName: "BEC",
      tagline: "Nurturing Curiosity, Character, and Academic Excellence",
      description:
        "A forward-thinking learning community building strong foundations from Class 1 to Class 7, with structured expansion underway through Class 12.",
      primaryCta: "Explore Programs",
      secondaryCta: "Contact Admissions",
    },
    stats: [
      { label: "Years of Service", value: "12+", detail: "Serving families since 2014" },
      { label: "Active Students", value: "200+", detail: "Across Classes 1 to 7" },
      { label: "Dedicated Faculty", value: "24", detail: "Subject & activity mentors" },
      { label: "Annual Pass Rate", value: "100%", detail: "Consistent academic mastery" },
      { label: "Regional Awards", value: "35+", detail: "Olympiads, sports & arts" },
    ],
    courses: {
      currentTitle: "Current Academic Programs (Classes 1 – 7)",
      currentDescription:
        "Concept-driven foundational learning with small class sizes, hands-on science labs, and digital literacy.",
      currentClasses: [
        "Primary Wing (Classes 1 – 5): English, Mathematics, Environmental Science, Computer Basics, Arts",
        "Middle Wing (Classes 6 – 7): English, Mathematics, Science, Social Studies, Computer Science, Second Language",
      ],
      expansionTitle: "Planned Expansion (Classes 8 – 12)",
      expansionDescription:
        "Phased senior-school expansion preparing students for board examinations, STEM Olympiads, and higher education pathways.",
      expansionPhases: [
        "High School Wing (Classes 8 – 10): Integrated Science, Mathematics, Humanities & Coding",
        "Senior Secondary (Classes 11 – 12): Science, Commerce & Liberal Arts streams",
      ],
      nonAcademic: [
        { title: "Athletics & Team Sports", description: "Football, basketball, athletics, and yoga." },
        { title: "Visual & Performing Arts", description: "Music, classical & contemporary art, theatre." },
        { title: "Life Skills & Leadership", description: "Public speaking, teamwork, and civic responsibility." },
        { title: "Computer & Maker Skills", description: "Coding fundamentals, logic puzzles, and robotics club." },
      ],
    },
    achievements: [
      {
        category: "Academic Toppers",
        title: "98.4% Average Mastery in Annual Assessments",
        detail: "18 students awarded Academic Excellence Honors across Classes 5–7.",
      },
      {
        category: "Olympiads",
        title: "12 Regional Medals in Math & Science Olympiads",
        detail: "Gold and Silver distinctions at state-level STEM competitions.",
      },
      {
        category: "Sports",
        title: "Inter-School Athletics & Football Runners-Up",
        detail: "Under-13 squad recognized for sportsmanship and endurance.",
      },
      {
        category: "Milestones",
        title: "Smart Classroom & Digital Library Rollout",
        detail: "Interactive learning spaces integrated across all active classrooms.",
      },
    ],
    alumni: {
      heading: "Higher Education & Alumni Pathways",
      subheading:
        "Where our graduating cohorts progress after middle and senior milestones (verified records only).",
      destinations: [
        {
          pathway: "Premier Senior Secondary & Magnet Schools",
          detail: "Graduates transitioning smoothly into top regional Class 8–12 institutions.",
        },
        {
          pathway: "STEM & Olympiad Scholars",
          detail: "Alumni participating in national science camps and coding fellowships.",
        },
        {
          pathway: "Arts & Sports Academies",
          detail: "Students selected for district-level athletics and fine arts scholarships.",
        },
      ],
    },
    beyond_academics: [
      { name: "Robotics & Coding Club", schedule: "Weekly hands-on sessions" },
      { name: "Debate & Literary Society", schedule: "Bi-weekly elocution & writing" },
      { name: "Eco & Gardening Club", schedule: "Campus sustainability projects" },
      { name: "Annual Science & Art Expo", schedule: "Every Spring semester" },
    ],
    notices: [
      {
        date: "Dec 2026",
        title: "Admissions Open for Academic Session 2027–28 (Classes 1–7)",
        summary: "Campus visits and parent orientation available Monday through Saturday.",
      },
      {
        date: "Dec 2026",
        title: "Student & Teacher Portal Phase 1 Live",
        summary: "Use your issued Employee ID or Student ID at the top-right portal buttons to sign in.",
      },
    ],
    contact: {
      address: "42 Knowledge Park Road, Greenview District",
      phone: "+1 (555) 234-5678",
      email: "bala@edu.ac.in",
      hours: "Mon – Sat: 8:00 AM – 4:00 PM",
      socials: [
        { label: "Website", href: "#home" },
        { label: "Admissions Desk", href: "mailto:bala@edu.ac.in" },
      ],
    },
  };

  for (const [section, payload] of Object.entries(siteSections)) {
    await prisma.siteContent.upsert({
      where: { section },
      update: { data: JSON.stringify(payload) },
      create: { section, data: JSON.stringify(payload) },
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
