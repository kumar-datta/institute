/** Fictional people and simple questions for the demonstration accounts. */

/** Tuition students: class, and how many months ago they joined, on which day. */
export const DEMO_TUITION_STUDENTS = [
  { name: "Ishaan Sample", level: 8, monthsAgo: 0, day: 5 },
  { name: "Jaya Sample", level: 7, monthsAgo: 2, day: 15 },
  { name: "Leela Sample", level: 6, monthsAgo: 3, day: 1 },
  { name: "Mohan Sample", level: 5, monthsAgo: 1, day: 20, ownFeeRupees: 1500 },
];

export const DEMO_STUDENT_NAMES = [
  "Aarav Sample", "Diya Sample", "Kiran Sample", "Meena Sample", "Rohan Sample", "Sita Sample",
  "Varun Sample", "Lakshmi Sample", "Nikhil Sample", "Pooja Sample", "Sanjay Sample", "Tara Sample",
  "Arjun Sample", "Bhavya Sample", "Charan Sample", "Deepa Sample", "Eswar Sample", "Gita Sample",
  "Harsha Sample", "Isha Sample", "Jai Sample", "Kavya Sample", "Manoj Sample", "Nandini Sample",
];

type Question = [
  topic: string,
  prompt: string,
  options: [string, string, string, string],
  correct: "A" | "B" | "C" | "D",
  explanation: string
];

/** Five questions for each subject, by subject code. */
export const DEMO_QUESTIONS: Record<string, Question[]> = {
  TEL: [
    ["Vocabulary", "What does the Telugu word “నీరు” mean?", ["Fire", "Water", "Tree", "House"], "B", "“నీరు” means water."],
    ["Vocabulary", "What does the Telugu word “పుస్తకం” mean?", ["Book", "Pen", "Chair", "School"], "A", "“పుస్తకం” means book."],
    ["Numbers", "Which number is “మూడు”?", ["One", "Two", "Three", "Four"], "C", "“మూడు” is three. One is ఒకటి, two is రెండు and four is నాలుగు."],
    ["Numbers", "Which number is “పది”?", ["Five", "Seven", "Eight", "Ten"], "D", "“పది” is ten."],
    ["Opposites", "What is the opposite of “పగలు” (day)?", ["రాత్రి", "ఉదయం", "సూర్యుడు", "వెలుగు"], "A", "“రాత్రి” means night, the opposite of day."],
  ],
  ENG: [
    ["Grammar", "Choose the correct word: She ___ to school every day.", ["go", "goes", "going", "gone"], "B", "With “she” in the simple present, the verb takes -es: goes."],
    ["Grammar", "Which word is an adjective in “The tall boy ran quickly”?", ["boy", "ran", "tall", "quickly"], "C", "“Tall” describes the noun “boy”."],
    ["Plurals", "What is the plural of “child”?", ["childs", "childes", "childrens", "children"], "D", "“Child” has an irregular plural: children."],
    ["Vocabulary", "Which word means the opposite of “ancient”?", ["modern", "old", "huge", "quiet"], "A", "Ancient means very old, and modern means of the present time."],
    ["Tenses", "What is the past tense of “write”?", ["writed", "wrote", "writing", "writes"], "B", "“Write” is irregular. Its simple past is “wrote”."],
  ],
  HIN: [
    ["Vocabulary", "What does the Hindi word “पानी” mean?", ["Water", "Milk", "Air", "Food"], "A", "“पानी” means water."],
    ["Vocabulary", "What does the Hindi word “किताब” mean?", ["Pencil", "Bag", "Book", "Table"], "C", "“किताब” means book."],
    ["Numbers", "Which number is “पाँच”?", ["Three", "Five", "Six", "Nine"], "B", "“पाँच” is five."],
    ["Opposites", "What is the opposite of “दिन” (day)?", ["सुबह", "सूरज", "शाम", "रात"], "D", "“रात” means night, the opposite of day."],
    ["Grammar", "What is the plural of “लड़का” (boy)?", ["लड़के", "लड़की", "लड़कियाँ", "लड़का"], "A", "“लड़का” becomes “लड़के” in the plural."],
  ],
  MATH: [
    ["Fractions", "What is 1/2 + 1/4?", ["2/6", "1/6", "3/4", "1/8"], "C", "1/2 is 2/4, and 2/4 + 1/4 = 3/4."],
    ["Multiplication", "What is 12 × 15?", ["150", "180", "170", "190"], "B", "12 × 10 = 120 and 12 × 5 = 60, which add up to 180."],
    ["Area", "What is the area of a rectangle 8 cm long and 5 cm wide?", ["13 cm²", "26 cm²", "45 cm²", "40 cm²"], "D", "Area is length × width: 8 × 5 = 40 cm²."],
    ["Percentages", "What is 25% of 200?", ["50", "25", "75", "100"], "A", "25% is one quarter, and a quarter of 200 is 50."],
    ["Angles", "How many degrees are there in a right angle?", ["45", "90", "180", "360"], "B", "A right angle is 90 degrees."],
  ],
  SCI: [
    ["Plants", "Which gas do plants take in to make food in sunlight?", ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"], "C", "Plants use carbon dioxide and water to make food by photosynthesis."],
    ["Human body", "Which organ pumps blood around the body?", ["Heart", "Lungs", "Stomach", "Kidney"], "A", "The heart pumps blood through the blood vessels."],
    ["States of matter", "What is it called when a liquid changes into a gas at its surface?", ["Melting", "Evaporation", "Freezing", "Condensation"], "B", "Evaporation is the change from liquid to gas at the surface."],
    ["Solar system", "Which planet is closest to the Sun?", ["Venus", "Earth", "Mars", "Mercury"], "D", "Mercury is the closest planet to the Sun."],
    ["Magnets", "Which of these is attracted by a magnet?", ["Wood", "Iron nail", "Plastic", "Glass"], "B", "Iron is a magnetic material. Wood, plastic and glass are not."],
  ],
  PHY: [
    ["Force", "What is a push or a pull on an object called?", ["Force", "Heat", "Light", "Sound"], "A", "A force is a push or a pull."],
    ["Friction", "Which surface gives the least friction?", ["Sandpaper", "Rough cement", "Smooth ice", "Grass"], "C", "Smooth surfaces give less friction than rough ones."],
    ["States of matter", "What is it called when a liquid changes into a gas at its surface?", ["Melting", "Evaporation", "Freezing", "Condensation"], "B", "Evaporation is the change from liquid to gas at the surface."],
    ["Metals", "Which of these is a good conductor of electricity?", ["Rubber", "Wood", "Glass", "Copper"], "D", "Copper is a metal and lets electricity pass easily."],
    ["Sound", "Sound cannot travel through which of these?", ["Water", "Vacuum", "Air", "Steel"], "B", "Sound needs a material to travel through, and a vacuum has none."],
  ],
  BIO: [
    ["Plants", "Which gas do plants take in to make food in sunlight?", ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"], "C", "Plants use carbon dioxide and water to make food by photosynthesis."],
    ["Human body", "Which organ pumps blood around the body?", ["Heart", "Lungs", "Stomach", "Kidney"], "A", "The heart pumps blood through the blood vessels."],
    ["Cells", "What is the basic unit of life?", ["Tissue", "Cell", "Organ", "Atom"], "B", "Every living thing is made of cells."],
    ["Microorganisms", "Which microorganism helps turn milk into curd?", ["Virus", "Algae", "Amoeba", "Lactobacillus"], "D", "Lactobacillus bacteria turn milk into curd."],
    ["Food chain", "Which of these makes its own food?", ["Grass", "Deer", "Tiger", "Mushroom"], "A", "Green plants such as grass make their own food."],
  ],
  SOC: [
    ["Geography", "What is the capital of India?", ["New Delhi", "Mumbai", "Chennai", "Kolkata"], "A", "New Delhi is the capital of India."],
    ["Geography", "Which is the largest ocean?", ["Atlantic Ocean", "Indian Ocean", "Pacific Ocean", "Arctic Ocean"], "C", "The Pacific Ocean is the largest and deepest."],
    ["Civics", "On which date does India celebrate Republic Day?", ["15 August", "26 January", "2 October", "14 November"], "B", "The Constitution came into force on 26 January 1950."],
    ["History", "Who was the first Prime Minister of India?", ["Sardar Patel", "B. R. Ambedkar", "Rajendra Prasad", "Jawaharlal Nehru"], "D", "Jawaharlal Nehru became the first Prime Minister in 1947."],
    ["Maps", "Which direction is opposite to east?", ["West", "North", "South", "North-east"], "A", "West is directly opposite to east."],
  ],
};
