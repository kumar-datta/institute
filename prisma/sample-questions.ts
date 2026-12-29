import type { AssessmentCategory, PrismaClient } from "@prisma/client";
import { questionHash } from "../src/lib/question-hash";

/**
 * Hand-written practice questions for three Class 8 State Board Biology
 * lessons. They let the tests work without an AI key, and are stored in the
 * question bank with origin SAMPLE.
 */

type Letter = "A" | "B" | "C" | "D";
type Mcq = [topic: string, prompt: string, options: [string, string, string, string], correct: Letter, explanation: string];
type Match = [topic: string, pairs: [string, string][], explanation: string];
type Written = [topic: string, prompt: string, keyConcepts: string[], referenceAnswer: string];

interface LessonSamples {
  lessonNumber: number;
  mcq: Mcq[];
  match: Match[];
  written: Written[];
}

export const SAMPLE_LESSONS: LessonSamples[] = [
  {
    lessonNumber: 2,
    mcq: [
      ["Discovery of the cell", "Who first described cells after looking at a thin slice of cork?",
        ["Louis Pasteur", "Robert Hooke", "Edward Jenner", "Alexander Fleming"], "B",
        "Robert Hooke saw small box-like spaces in cork in 1665 and called them cells."],
      ["Cell organelles", "Which part of the cell controls its activities?",
        ["Cell wall", "Vacuole", "Nucleus", "Cytoplasm"], "C",
        "The nucleus holds the genetic material and controls what the cell does."],
      ["Cell organelles", "Which organelle releases energy from food for the cell to use?",
        ["Mitochondria", "Chloroplast", "Vacuole", "Cell wall"], "A",
        "Respiration takes place in the mitochondria, which release energy for the cell."],
      ["Plant and animal cells", "Which of these is found in plant cells but not in animal cells?",
        ["Nucleus", "Cell membrane", "Cytoplasm", "Cell wall"], "D",
        "Plant cells have a stiff cell wall outside the cell membrane. Animal cells do not."],
      ["Plant and animal cells", "Which organelle in a leaf cell makes food using sunlight?",
        ["Mitochondria", "Chloroplast", "Nucleus", "Vacuole"], "B",
        "Chloroplasts contain chlorophyll, which traps sunlight for photosynthesis."],
      ["Types of cells", "What is missing in a prokaryotic cell such as a bacterium?",
        ["A cell membrane", "Cytoplasm", "A nucleus with a membrane around it", "Genetic material"], "C",
        "Prokaryotic cells have genetic material, but no membrane encloses it as a nucleus."],
    ],
    match: [
      ["Cell organelles", [
        ["Nucleus", "Controls the activities of the cell"],
        ["Mitochondria", "Release energy from food"],
        ["Chloroplast", "Makes food using sunlight"],
        ["Cell membrane", "Controls what enters and leaves the cell"],
      ], "Each organelle has its own job: control, energy, food making, and entry and exit."],
      ["Types of cells", [
        ["Bacterium", "Cell without a membrane-bound nucleus"],
        ["Cheek cell", "Animal cell without a cell wall"],
        ["Leaf cell", "Plant cell with chloroplasts"],
        ["Cork slice", "Where Robert Hooke first saw cells"],
      ], "Bacteria are prokaryotic. Cheek and leaf cells are eukaryotic, and only the plant cell has a wall and chloroplasts."],
    ],
    written: [
      ["Plant and animal cells", "Write three differences between a plant cell and an animal cell.",
        ["cell wall", "chloroplasts", "size of vacuole"],
        "A plant cell has a cell wall and an animal cell does not. Green plant cells have chloroplasts and animal cells do not. A plant cell usually has one large vacuole, while an animal cell has small vacuoles or none."],
      ["Cell organelles", "Why is the nucleus called the control centre of the cell?",
        ["controls cell activities", "contains genetic material", "cell division"],
        "The nucleus controls the activities of the cell. It contains the genetic material that carries instructions for how the cell works and is passed on when the cell divides."],
    ],
  },
  {
    lessonNumber: 4,
    mcq: [
      ["Useful microorganisms", "Which microorganism helps turn milk into curd?",
        ["Rhizobium", "Lactobacillus", "Plasmodium", "Amoeba"], "B",
        "Lactobacillus bacteria multiply in warm milk and turn it into curd."],
      ["Useful microorganisms", "Rhizobium bacteria in the roots of pea plants are useful because they",
        ["fix nitrogen from the air", "kill weeds", "store water", "make chlorophyll"], "A",
        "Rhizobium changes nitrogen from the air into a form that plants can use."],
      ["Fermentation", "Which gas makes bread dough rise when yeast is added?",
        ["Oxygen", "Nitrogen", "Hydrogen", "Carbon dioxide"], "D",
        "Yeast ferments sugar in the dough and gives off carbon dioxide, which makes it rise."],
      ["Medicines", "What are medicines that kill bacteria or stop their growth called?",
        ["Vitamins", "Hormones", "Antibiotics", "Enzymes"], "C",
        "Antibiotics act on bacteria. They do not work against viruses."],
      ["Medicines", "How does a vaccine protect us?",
        ["It cools the body", "It prepares the body to fight a germ", "It cleans the blood", "It gives the body energy"], "B",
        "A vaccine makes the body ready to recognise and fight a germ before it causes illness."],
      ["Food preservation", "Why does food last longer in a refrigerator?",
        ["Low temperature slows the growth of microorganisms", "Cold kills every microorganism", "Food loses all its water", "Light cannot reach the food"], "A",
        "Microorganisms grow slowly in the cold. Most are not killed, so food still spoils in the end."],
    ],
    match: [
      ["Useful microorganisms", [
        ["Lactobacillus", "Turns milk into curd"],
        ["Yeast", "Makes bread dough rise"],
        ["Rhizobium", "Fixes nitrogen in root nodules"],
        ["Penicillium", "Source of the antibiotic penicillin"],
      ], "These microorganisms help us in food, farming and medicine."],
      ["Food preservation", [
        ["Salting", "Draws water out of fish and pickles"],
        ["Refrigeration", "Slows the growth of microorganisms"],
        ["Pasteurisation", "Heats milk and then cools it quickly"],
        ["Sun drying", "Removes water from grains and papads"],
      ], "Each method removes water or changes the temperature, so microorganisms cannot grow easily."],
    ],
    written: [
      ["Useful microorganisms", "Explain two ways in which microorganisms are useful to us.",
        ["food such as curd or bread", "medicines such as antibiotics or vaccines", "soil fertility"],
        "Microorganisms help us make food: Lactobacillus turns milk into curd and yeast makes bread rise. They are also used to make medicines such as antibiotics. Rhizobium makes soil fertile by fixing nitrogen. Any two of these, explained, are enough."],
      ["Food preservation", "What is food spoilage? Describe two methods of preserving food.",
        ["microorganisms spoil food", "first method explained", "second method explained"],
        "Food spoils when microorganisms grow in it and change its smell, taste or colour, making it unsafe to eat. Salting preserves food by drawing out water. Refrigeration preserves it by keeping it cold so that microorganisms grow slowly. Drying and pasteurisation are other methods."],
    ],
  },
  {
    lessonNumber: 8,
    mcq: [
      ["Parts of an ecosystem", "Which of these is an abiotic part of a pond ecosystem?",
        ["Fish", "Water plants", "Sunlight", "Frogs"], "C",
        "Abiotic parts are non-living. Sunlight is non-living, while fish, plants and frogs are living."],
      ["Food chains", "What are green plants called in a food chain?",
        ["Producers", "Consumers", "Decomposers", "Predators"], "A",
        "Green plants make their own food, so they are the producers."],
      ["Food chains", "In the food chain grass, grasshopper, frog, snake, which is the primary consumer?",
        ["Grass", "Snake", "Frog", "Grasshopper"], "D",
        "The primary consumer eats the producer. Here the grasshopper eats the grass."],
      ["Decomposers", "What do decomposers such as fungi do in an ecosystem?",
        ["Make food from sunlight", "Break down dead plants and animals", "Hunt other animals", "Produce rain"], "B",
        "Decomposers break down dead matter and return nutrients to the soil."],
      ["Types of ecosystems", "Where do mangrove forests grow?",
        ["On snowy mountains", "In dry deserts", "Along coasts where fresh and salt water meet", "In deep oceans"], "C",
        "Mangroves grow in the salty, muddy places where rivers meet the sea."],
      ["Energy flow", "What is the main source of energy for most ecosystems?",
        ["The Sun", "The soil", "The wind", "The Moon"], "A",
        "Plants trap energy from the Sun, and it passes to other living things through food."],
    ],
    match: [
      ["Food chains", [
        ["Producer", "Grass"],
        ["Primary consumer", "Deer"],
        ["Secondary consumer", "Tiger"],
        ["Decomposer", "Fungus"],
      ], "Grass makes food, the deer eats grass, the tiger eats the deer, and fungi break down dead matter."],
      ["Types of ecosystems", [
        ["Desert", "Cactus and camel"],
        ["Pond", "Lotus and fish"],
        ["Mangrove", "Trees with breathing roots in salty mud"],
        ["Dense forest", "Tall trees with many layers of plants"],
      ], "Living things in each ecosystem are suited to its water, soil and climate."],
    ],
    written: [
      ["Food chains", "What is the difference between a food chain and a food web?",
        ["food chain is a single path", "food web is many linked chains", "shows who eats whom"],
        "A food chain is a single path that shows how food and energy pass from one living thing to the next. A food web is made of many food chains linked together, because most animals eat more than one kind of food."],
      ["Decomposers", "What would happen to an ecosystem if there were no decomposers?",
        ["dead matter would pile up", "nutrients would not return to soil", "plants would grow poorly"],
        "Dead plants and animals would pile up because nothing would break them down. Nutrients would not return to the soil, so plants would grow poorly and the animals that depend on them would suffer."],
    ],
  },
];

export interface SampleQuestion {
  category: AssessmentCategory;
  topic: string;
  prompt: string;
  optionsJson: string | null;
  answerKeyJson: string;
  explanation: string;
  maxMarks: number;
}

export function toSampleQuestions(lesson: LessonSamples): SampleQuestion[] {
  return [
    ...lesson.mcq.map(([topic, prompt, o, correctOption, explanation]) => ({
      category: "MCQ" as const,
      topic,
      prompt,
      optionsJson: JSON.stringify({ A: o[0], B: o[1], C: o[2], D: o[3] }),
      answerKeyJson: JSON.stringify({ correctOption }),
      explanation,
      maxMarks: 1,
    })),
    ...lesson.match.map(([topic, pairs, explanation]) => ({
      category: "MATCH" as const,
      topic,
      prompt: "Match each item in Column A with the right item in Column B.",
      optionsJson: JSON.stringify({
        columnA: pairs.map((p) => p[0]),
        columnB: pairs.map((p) => p[1]),
      }),
      answerKeyJson: JSON.stringify({ mapping: Object.fromEntries(pairs) }),
      explanation,
      maxMarks: pairs.length,
    })),
    ...lesson.written.map(([topic, prompt, keyConcepts, referenceAnswer]) => ({
      category: "DESCRIPTIVE" as const,
      topic,
      prompt,
      optionsJson: null,
      answerKeyJson: JSON.stringify({
        keyConcepts,
        referenceAnswer,
        evaluationCriteria: "Give marks for each key idea explained correctly in the student's own words.",
      }),
      explanation: referenceAnswer,
      maxMarks: 5,
    })),
  ];
}

/** Adds any sample questions that are missing. Returns how many were added. */
export async function loadSampleQuestions(prisma: PrismaClient): Promise<number> {
  const book = await prisma.textbook.findFirst({
    where: { board: "STATE", grade: { level: 8 }, title: { contains: "Biology" } },
    include: { lessons: true },
  });
  if (!book) return 0;

  let added = 0;
  for (const samples of SAMPLE_LESSONS) {
    const lesson = book.lessons.find((l) => l.lessonNumber === samples.lessonNumber);
    if (!lesson) continue;
    for (const q of toSampleQuestions(samples)) {
      const scope = {
        board: book.board,
        gradeId: book.gradeId,
        subjectId: book.subjectId,
        lessonId: lesson.id,
      };
      const contentHash = questionHash({ ...scope, ...q });
      const exists = await prisma.bankQuestion.findUnique({ where: { contentHash } });
      if (exists) continue;
      await prisma.bankQuestion.create({
        data: {
          ...scope,
          ...q,
          origin: "SAMPLE",
          lessonTitle: `Lesson ${lesson.lessonNumber}: ${lesson.title}`,
          contentHash,
        },
      });
      added += 1;
    }
  }
  return added;
}
