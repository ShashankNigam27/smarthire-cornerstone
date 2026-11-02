// The developer profile shown on the Developer page, taken from Shashank Nigam's résumé. The page reads only this file, so changing
// what it says means editing values here. Fields marked `placeholder: true` would show as "To be added"; an empty href shows the
// label as plain text; an empty location hides that line. The phone number on the résumé is left out on purpose: this page is
// visible to every signed-in recruiter.

export interface TimelineItem {
  title: string
  place: string
  period: string
  note?: string
  placeholder?: boolean
}

export interface LinkItem {
  label: string
  href: string // an empty href shows the label as plain text
  placeholder?: boolean
}

export interface DeveloperProfile {
  name: string
  role: string
  tagline: string
  location: string
  about: string[]
  facts: { label: string; value: string }[]
  skills: { group: string; items: string[] }[]
  project: { name: string; summary: string; highlights: string[]; stack: string[] }
  education: TimelineItem[]
  experience: TimelineItem[]
  links: LinkItem[]
}

export const developer: DeveloperProfile = {
  name: 'Shashank Nigam',
  role: 'Software developer · backend systems · data structures and algorithms',
  tagline: 'I build secure, modular backend services, and I like software that can explain its own decisions.',
  location: 'Gwalior, Madhya Pradesh',
  about: [
    'I am a B.Tech student in Information Technology at the Madhav Institute of Technology and Science (MITS), Gwalior, graduating in 2028, with strong foundations in data structures and algorithms, object-oriented design, operating systems and databases. I build secure, modular backend services and REST APIs on relational databases.',
    'SmartHire is the project I built for the Cornerstone programme: a résumé screening system that ranks candidates and, more importantly, shows exactly why. I worked across the whole stack, from the React screens and the Node API to the Python service that reads résumés with OCR and compares them to a job with a sentence-embedding model, and a small language model that runs on the same computer to explain each score. Before it I built Chayan, an election platform for my institute, and NoteStack, an exam preparation app.',
    'Outside coursework I have solved more than 600 algorithm problems on CodeChef and LeetCode and reached the finals of Hacksagon 2026 at ABV-IIITM Gwalior. I am looking for a full-time, six-month software development internship from January to June 2027.',
  ],
  facts: [
    { label: 'Looking for', value: 'SDE internship, Jan to Jun 2027' },
    { label: 'Studying', value: 'B.Tech IT, MITS Gwalior (2028), CGPA 8.07 / 10' },
    { label: 'Problems solved', value: '600+ (400+ CodeChef, 200+ LeetCode)' },
    { label: 'Hackathons', value: 'Hacksagon 2026 finalist, and other national finals' },
    { label: 'Languages spoken', value: 'English, Hindi, Japanese' },
  ],
  skills: [
    { group: 'Programming languages', items: ['C++', 'C', 'Python', 'JavaScript', 'SQL'] },
    { group: 'Core', items: ['Data structures and algorithms', 'System design', 'Complexity analysis', 'Object-oriented design'] },
    { group: 'CS fundamentals', items: ['DBMS', 'Operating systems', 'Computer networks'] },
    { group: 'Web', items: ['React', 'Node.js', 'Flask', 'RESTful APIs', 'HTML', 'CSS', 'Tailwind CSS'] },
    { group: 'Databases', items: ['MySQL', 'PostgreSQL', 'MongoDB Atlas', 'Firebase'] },
    { group: 'Machine learning', items: ['NumPy', 'Pandas', 'Scikit-learn', 'TF-IDF', 'OCR'] },
    { group: 'Tools', items: ['Git and GitHub', 'Postman', 'Netlify', 'Agile workflow'] },
  ],
  project: {
    name: 'SmartHire: explainable résumé screening',
    summary:
      'A full-stack system that reads PDF, Word and scanned résumés, scores each one against a job in four parts, and ranks the candidates with a plain explanation behind every number.',
    highlights: [
      'A four-part score (skills, experience, education, text similarity) with weights recruiters can change, and server-side paging, filtering and sorting of the ranking',
      'Meaning-based matching with Sentence-BERT, blended with keyword matching',
      'Written explanations and interview questions from a small language model on the same computer, with every answer fact-checked and a plain fallback',
      'Blind screening that removes identity details and is verified, plus an audit trail that cannot be edited',
      'OCR for scanned résumés, CSV and PDF export, an admin dashboard, and 232 automated tests',
    ],
    stack: ['React', 'TypeScript', 'Node.js', 'Express', 'MongoDB', 'FastAPI', 'spaCy', 'SBERT', 'Ollama'],
  },
  education: [
    { title: 'B.Tech, Information Technology', place: 'Madhav Institute of Technology and Science (MITS), Gwalior', period: 'Aug 2024 to Jun 2028', note: 'CGPA 8.07 / 10' },
    { title: 'Class XII', place: 'BBS Higher Secondary School, Rewa, M.P.', period: '87.6%' },
    { title: 'Class X', place: 'Maharaja Public School, Bela, Satna, M.P.', period: '91.6%' },
  ],
  experience: [
    {
      title: 'Chayan: institute election platform',
      place: 'Backend design and build',
      period: 'Jan 2026 to Jun 2026',
      note: 'An e-voting backend that enforces one person, one vote with server-side checks that reject duplicate or invalid ballots, voter identity verification, and live election results.',
    },
    {
      title: 'NoteStack: smart exam preparation app',
      place: 'Backend and frontend',
      period: 'Mar 2026 to Apr 2026',
      note: 'A layered backend with secure REST APIs for uploading study material and generating practice questions, so machine learning features can be added without redesigning the core, plus the screens that use it.',
    },
    {
      title: 'Competitive programming',
      place: 'CodeChef and LeetCode',
      period: 'Ongoing',
      note: 'More than 600 problems solved, over 400 on CodeChef and over 200 on LeetCode, with regular rated contests.',
    },
    {
      title: 'Finalist, Hacksagon 2026',
      place: 'ABV-IIITM Gwalior',
      period: '2026',
      note: 'Also a finalist in other national and institute-level hackathons, shipping backend-driven solutions under tight deadlines.',
    },
  ],
  links: [
    { label: 'Email', href: 'mailto:nigamshashank27@gmail.com' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/shashanknigam2712' },
    { label: 'GitHub', href: 'https://github.com/ShashankNigam27' },
  ],
}
