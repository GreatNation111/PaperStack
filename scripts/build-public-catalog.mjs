/**
 * Build the public course catalog used by prerendered pages.
 *
 * Reads Firestore (project paperstack-96201) when Firebase admin credentials
 * are present. Otherwise uses YABATECH UNN courses.json plus
 * data/repeated-questions/production-seed.json.
 *
 * The file written to src/data/public-catalog.json is public. It must not
 * contain PDFs, storage URLs, answers, or full papers.
 *
 * Env (all optional; the build succeeds when they are unset):
 *   FB_SA_PROJECT_ID, FB_SA_CLIENT_EMAIL, FB_SA_PRIVATE_KEY
 *   or FIREBASE_SERVICE_ACCOUNT_JSON (JSON string or file path)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { robotsTxt, sitemapXml } from './publicSite.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED_PROJECT_ID = 'paperstack-96201';
const OUTPUT = path.join(root, 'src/data/public-catalog.json');
const PUBLIC_RQ_STATUS = new Set(['approved', 'published']);
const SCHOOLS_INDEX_PATH = '/schools';

const DEPARTMENTS = [
  {
    id: 'art_ed',
    name: 'Fine and Applied Arts Education',
    slug: 'fine-and-applied-arts-education',
    aliases: ['fine and applied arts education', 'fine and applied arts', 'art education', 'art_ed', 'faa ed'],
  },
  {
    id: 'business_ed',
    name: 'Business Education',
    slug: 'business-education',
    aliases: ['business education', 'business_ed', 'bus ed'],
  },
  {
    id: 'computer_ed',
    name: 'Computer Education',
    slug: 'computer-education',
    aliases: ['computer education', 'computer science education', 'computer_ed', 'csc ed'],
  },
  {
    id: 'home_economics_ed',
    name: 'Home Economics Education',
    slug: 'home-economics-education',
    aliases: [
      'home economics education',
      'home economics and hospitality management education',
      'home economics',
      'home_economics_ed',
      'hec ed',
    ],
  },
  {
    id: 'industrial_tech',
    name: 'Industrial Technical Education',
    slug: 'industrial-technical-education',
    aliases: ['industrial technical education', 'industrial tech education', 'technical education', 'industrial_tech', 'ite'],
  },
  {
    id: 'biology_ed',
    name: 'Biology Education',
    slug: 'biology-education',
    aliases: ['biology education', 'biology_ed', 'bio ed', 'biology'],
  },
  {
    id: 'chemistry',
    name: 'Chemistry Education',
    slug: 'chemistry-education',
    aliases: ['chemistry education', 'chemistry_ed', 'chemistry', 'chm ed'],
  },
  {
    id: 'integrated_science_ed',
    name: 'Integrated Science Education',
    slug: 'integrated-science-education',
    aliases: ['integrated science education', 'integrated science', 'integrated_science_ed', 'isc ed'],
  },
  {
    id: 'mathematics',
    name: 'Mathematics Education',
    slug: 'mathematics-education',
    aliases: ['mathematics education', 'maths education', 'mathematics', 'mathematics_ed', 'mth ed'],
  },
  {
    id: 'physics_ed',
    name: 'Physics Education',
    slug: 'physics-education',
    aliases: ['physics education', 'physics_ed', 'physics', 'phy ed'],
  },
];

const SCHOOLS = {
  yabatech: {
    id: 'yabatech',
    slug: 'yabatech',
    name: 'Yaba College of Technology',
    shortName: 'YABATECH',
    comingSoon: true,
    summary: 'ND and HND past questions are on the way.',
  },
  unn: {
    id: 'unn',
    slug: 'unn',
    name: 'University of Nigeria, Nsukka',
    shortName: 'UNN',
    summary: 'B.Sc. (Ed.) programmes and General Studies past questions, listed by course code.',
  },
};

function loadEnvLocal() {
  const envPath = path.join(root, '.env.local');
  if (!existsSync(envPath)) return;
  const text = readFileSync(envPath, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    if (process.env[key] !== undefined) continue;
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] = value.replace(/\\n/g, '\n');
  }
}

function applyServiceAccountJson() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return;
  let parsed;
  if (raw.startsWith('{')) {
    parsed = JSON.parse(raw);
  } else if (existsSync(raw)) {
    parsed = JSON.parse(readFileSync(raw, 'utf8'));
  } else {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is set but is neither JSON nor a readable file path.');
  }
  if (!process.env.FB_SA_PROJECT_ID) process.env.FB_SA_PROJECT_ID = parsed.project_id || '';
  if (!process.env.FB_SA_CLIENT_EMAIL) process.env.FB_SA_CLIENT_EMAIL = parsed.client_email || '';
  if (!process.env.FB_SA_PRIVATE_KEY) process.env.FB_SA_PRIVATE_KEY = parsed.private_key || '';
}

function hasAdminCredentials() {
  return Boolean(process.env.FB_SA_PROJECT_ID && process.env.FB_SA_CLIENT_EMAIL && process.env.FB_SA_PRIVATE_KEY);
}

function normalizeAlias(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\bed\.?(?=\s|$)/g, 'education')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveDepartment(raw) {
  const alias = normalizeAlias(raw);
  if (!alias) return null;
  return (
    DEPARTMENTS.find((department) => {
      if (department.id === raw || department.slug === raw) return true;
      if (normalizeAlias(department.name) === alias || normalizeAlias(department.id) === alias) return true;
      return department.aliases.some((candidate) => normalizeAlias(candidate) === alias);
    }) || null
  );
}

function normalizeCode(value) {
  return String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function displayCode(value) {
  const compact = normalizeCode(value);
  const match = compact.match(/^([A-Z]{2,6})(\d{3,4}[A-Z]?)$/);
  return match ? `${match[1]} ${match[2]}` : '';
}

function slugify(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function isGeneralStudies(code) {
  return /^GSP\d/.test(normalizeCode(code));
}

function normalizeLevel(value) {
  if (value == null || value === '') return null;
  const match = String(value).toUpperCase().match(/(\d{3})/);
  if (!match) return null;
  const level = Number(match[1]);
  if (level < 100 || level > 900 || level % 100 !== 0) return null;
  return `${level}L`;
}

function normalizeYear(value) {
  const text = String(value || '').trim();
  const range = text.match(/(20\d{2})\s*[\/-]\s*(20\d{2})/);
  if (range) return `${range[1]}/${range[2]}`;
  const single = text.match(/\b(20\d{2})\b/);
  return single ? single[1] : '';
}

function cleanQuestion(value) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (text.length < 12) return '';
  if (/https?:\/\/|firebasestorage|googleapis|\/papers\/|token=/i.test(text)) return '';
  if (text.length <= 320) return text;
  const cut = text.slice(0, 317);
  const boundary = cut.lastIndexOf(' ');
  return `${(boundary > 180 ? cut.slice(0, boundary) : cut).trim()}…`;
}

function listedPaper(status) {
  const value = String(status || 'published').trim().toLowerCase();
  return value !== 'draft' && value !== 'deleted' && value !== 'archived' && value !== 'rejected';
}

function chooseLevel(levels) {
  const counts = new Map();
  for (const level of levels) {
    if (!level) continue;
    counts.set(level, (counts.get(level) || 0) + 1);
  }
  let best = null;
  let bestCount = -1;
  for (const [level, count] of counts) {
    const number = Number(level.replace(/\D/g, ''));
    const bestNumber = best ? Number(best.replace(/\D/g, '')) : Number.POSITIVE_INFINITY;
    if (count > bestCount || (count === bestCount && number < bestNumber)) {
      best = level;
      bestCount = count;
    }
  }
  return best;
}

function chooseTitle(titles) {
  const counts = new Map();
  for (const title of titles) {
    const cleaned = String(title || '').replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;
    counts.set(cleaned, (counts.get(cleaned) || 0) + 1);
  }
  let best = '';
  let bestCount = -1;
  for (const [title, count] of counts) {
    if (count > bestCount || (count === bestCount && title.length > best.length)) {
      best = title;
      bestCount = count;
    }
  }
  return best;
}

function lastmodFor(years, generatedDate) {
  let best = '';
  for (const year of years) {
    const parts = String(year).split(/[/-]/);
    const end = parts[parts.length - 1];
    if (!/^\d{4}$/.test(end)) continue;
    const candidate = `${end}-07-01`;
    if (candidate <= generatedDate && candidate > best) best = candidate;
  }
  return best || generatedDate;
}

function clipMeta(text, max = 158) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const boundary = cut.lastIndexOf(' ');
  const kept = (boundary > 90 ? cut.slice(0, boundary) : cut).replace(/[.,;:\s]+$/, '');
  return `${kept}…`;
}

function joinList(items) {
  if (items.length <= 1) return items[0] || '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function courseHome(school, department) {
  return department ? `${department.name} at ${school.name}` : `General Studies at ${school.name}`;
}

function courseIntro(course, school, department) {
  const home = courseHome(school, department);
  const level = course.level ? ` Students usually take it in ${course.level}.` : '';
  if (course.paperCount > 0) {
    const count = course.paperCount === 1 ? 'One paper is ready' : `${course.paperCount} papers are ready`;
    const years = course.years.length ? `, covering ${joinList(course.years)}` : '';
    return `${course.code} past questions for ${course.title}, in ${home}.${level} ${count}${years}. Sign in when you want the full paper.`;
  }
  return `${course.code} past questions for ${course.title}, in ${home}.${level} No paper is listed yet, so the code is here while we add it.`;
}

function courseFaqs(course, school, department) {
  const place = department ? department.name : 'General Studies';
  const yearAnswer = course.years.length
    ? `Right now: ${joinList(course.years)}.`
    : `None yet. ${course.code} stays on the list so you can find the code, and the year will appear once a paper is added.`;
  const levelAnswer = course.level
    ? `${course.level}, under ${place} at ${school.shortName}.`
    : `It is not pinned to one level here. Look for ${course.code} under ${place}.`;
  const answerNote = course.paperCount > 0
    ? `This page shows the course, the years, and a short preview when we have one. The full ${course.code} paper opens in your account. Answers are not published here.`
    : `Not on this page. When a ${course.code} paper is added, you will read it after you sign in. We do not publish answers.`;
  return [
    { question: `Which years of ${course.code} are up?`, text: yearAnswer },
    { question: `What level is ${course.code}?`, text: levelAnswer },
    { question: `Can I see the ${course.code} answers here?`, text: answerNote },
  ];
}

function departmentDescription(name, schoolShort, courses) {
  const ready = courses.filter((course) => course.paperCount > 0);
  const lead = ready.slice(0, 2).map((course) => course.code);
  const readyLine = ready.length === 0
    ? 'Papers are still being added.'
    : `${ready.length} already have papers${lead.length ? ` (${lead.join(', ')})` : ''}.`;
  return clipMeta(`${name} past questions at ${schoolShort}. ${courses.length} course codes. ${readyLine}`);
}

function departmentIntro(name, schoolName, courses) {
  const ready = courses.filter((course) => course.paperCount > 0);
  const lead = ready.slice(0, 2).map((course) => course.code);
  const readyLine = ready.length === 0
    ? 'Papers are still being added. The codes are here whenever you need them.'
    : ready.length === 1
      ? `${lead[0]} already has a paper you can open.`
      : `${ready.length} codes already have papers, including ${joinList(lead)}.`;
  return `${name} past questions for ${schoolName}. ${courses.length} course codes are on this page. ${readyLine}`;
}

function departmentFaqs(name, courses) {
  const ready = courses.filter((course) => course.paperCount > 0);
  const names = ready.slice(0, 3).map((course) => course.code);
  const start = ready.length
    ? `Start with a code that already has a paper${names.length ? `: ${joinList(names)}` : ''}. Check the year, then read the full paper in your account.`
    : `Use the list to find your course code. ${name} papers are still being added.`;
  return [
    { question: `Where should I start with ${name}?`, text: start },
    {
      question: `How many ${name} courses are listed?`,
      text: `${courses.length} course codes. ${ready.length} of them have at least one paper today.`,
    },
    {
      question: `Who are these ${name} papers for?`,
      text: `${name} is a University of Nigeria B.Sc. (Ed.) programme. If that is what you are studying, you are in the right place.`,
    },
  ];
}

function schoolFaqs(departments, gspCourses) {
  const readyGsp = gspCourses.filter((course) => course.paperCount > 0).map((course) => course.code);
  const gspLine = readyGsp.length
    ? ` General Studies papers you can open now include ${joinList(readyGsp.slice(0, 4))}.`
    : ' General Studies codes are listed even when a paper is still on the way.';
  return [
    {
      question: 'What can I find for UNN?',
      text: `${departments.length} B.Sc. (Ed.) departments, plus General Studies.${gspLine}`,
    },
    {
      question: 'Why are the education programmes under UNN?',
      text:
        'They are University of Nigeria B.Sc. (Ed.) programmes. Some of them run on the YABATECH campus, and the degree is still UNN, so the papers live here. YABATECH ND and HND papers will get their own place when they are ready.',
    },
    {
      question: 'Are the full papers free?',
      text: 'Yes. Create a free account and open the paper. These pages show the course and the years we have.',
    },
  ];
}

function readCurriculumCourses() {
  const file = JSON.parse(readFileSync(path.join(root, 'YABATECH UNN courses.json'), 'utf8'));
  const courses = [];
  for (const row of file.courses || []) {
    if (row?.is_duplicate) continue;
    const code = displayCode(row.code);
    if (!normalizeCode(code)) continue;
    const department = isGeneralStudies(code) ? null : resolveDepartment(row.department);
    if (!isGeneralStudies(code) && !department) continue;
    courses.push({
      id: normalizeCode(code).toLowerCase(),
      code,
      title: row.title || '',
      level: normalizeLevel(row.level),
      departmentIds: department ? [department.id] : [],
    });
  }
  return courses;
}

function readSeedRecords() {
  const seed = JSON.parse(readFileSync(path.join(root, 'data/repeated-questions/production-seed.json'), 'utf8'));
  const papers = [];
  const groups = [];
  const seenPapers = new Set();
  for (const group of seed.groups || []) {
    const code = displayCode(group.courseCode || group.courseId || '');
    const departmentIds = []
      .concat(group.departmentId || [])
      .concat(group.departmentIds || [])
      .map((id) => String(id))
      .filter(Boolean);
    groups.push({
      status: group.status,
      code,
      title: group.courseTitle || '',
      level: group.level || '',
      courseId: group.courseId || '',
      departmentIds,
      canonicalText: group.canonicalText || '',
      appearanceCount: Number(group.appearanceCount) || (group.appearances || []).length,
    });
    for (const appearance of group.appearances || []) {
      const paperId = String(appearance.paperId || '').trim();
      if (!paperId || seenPapers.has(paperId)) continue;
      seenPapers.add(paperId);
      const appearanceDepartments = []
        .concat(appearance.departmentId || [])
        .concat(appearance.departmentIds || [])
        .concat(departmentIds);
      papers.push({
        id: paperId,
        code: displayCode(appearance.courseCode || code),
        courseId: group.courseId || '',
        departmentIds: appearanceDepartments.map((id) => String(id)).filter(Boolean),
        year: normalizeYear(appearance.academicYear || appearance.academicYearKey || ''),
        status: 'published',
      });
    }
  }
  return { papers, groups };
}

async function readFirestoreRecords() {
  const projectId = process.env.FB_SA_PROJECT_ID;
  if (projectId !== EXPECTED_PROJECT_ID) {
    throw new Error(`Public catalog Firestore project must be ${EXPECTED_PROJECT_ID}.`);
  }
  const { cert, getApps, initializeApp } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  if (!getApps().length) {
    initializeApp({
      credential: cert({
        projectId,
        clientEmail: process.env.FB_SA_CLIENT_EMAIL,
        privateKey: String(process.env.FB_SA_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
      }),
    });
  }
  const db = getFirestore();
  const [coursesSnap, papersSnap, departmentsSnap, groupsSnap] = await Promise.all([
    db.collection('courses').get(),
    db.collection('papers').get(),
    db.collection('departments').get(),
    db.collection('repeated_question_groups').get(),
  ]);

  const extraDepartments = [];
  for (const docSnap of departmentsSnap.docs) {
    const data = docSnap.data() || {};
    if (resolveDepartment(docSnap.id) || resolveDepartment(data.name)) continue;
    const name = String(data.name || docSnap.id).trim();
    if (!name) continue;
    extraDepartments.push({ id: docSnap.id, name, slug: slugify(name) || docSnap.id, aliases: [docSnap.id, name] });
  }

  const courses = coursesSnap.docs.map((docSnap) => {
    const data = docSnap.data() || {};
    const departmentIds = []
      .concat(data.departmentId || [])
      .concat(Array.isArray(data.departmentIds) ? data.departmentIds : []);
    return {
      id: docSnap.id,
      code: displayCode(data.code || data.courseCode || docSnap.id),
      title: data.title || '',
      level: normalizeLevel(data.level),
      departmentIds: departmentIds.map((id) => String(id)).filter(Boolean),
    };
  });

  const papers = [];
  for (const docSnap of papersSnap.docs) {
    const data = docSnap.data() || {};
    if (!listedPaper(data.status)) continue;
    const departmentIds = []
      .concat(data.departmentId || [])
      .concat(Array.isArray(data.departmentIds) ? data.departmentIds : []);
    papers.push({
      id: docSnap.id,
      code: displayCode(data.code || data.courseCode || ''),
      courseId: data.courseId || '',
      departmentIds: departmentIds.map((id) => String(id)).filter(Boolean),
      year: normalizeYear(data.academicYear || data.year || data.academicYearKey || ''),
      status: data.status || 'published',
    });
  }

  const groups = groupsSnap.docs.map((docSnap) => {
    const data = docSnap.data() || {};
    const departmentIds = []
      .concat(data.departmentId || [])
      .concat(Array.isArray(data.departmentIds) ? data.departmentIds : []);
    return {
      status: data.status,
      code: displayCode(data.courseCode || data.code || ''),
      title: data.courseTitle || data.title || '',
      level: data.level || '',
      courseId: data.courseId || '',
      departmentIds: departmentIds.map((id) => String(id)).filter(Boolean),
      canonicalText: data.canonicalText || '',
      appearanceCount: Number(data.appearanceCount) || 0,
    };
  });

  return { courses, papers, groups, extraDepartments };
}

function departmentDirectory(extraDepartments) {
  const directory = new Map(DEPARTMENTS.map((department) => [department.id, { ...department, courses: new Map() }]));
  for (const extra of extraDepartments || []) {
    if (directory.has(extra.id)) continue;
    directory.set(extra.id, { ...extra, courses: new Map() });
  }
  return directory;
}

function locateDepartment(directory, rawId) {
  const known = resolveDepartment(rawId);
  if (known && directory.has(known.id)) return directory.get(known.id);
  if (directory.has(rawId)) return directory.get(rawId);
  const alias = normalizeAlias(rawId);
  for (const department of directory.values()) {
    if (normalizeAlias(department.name) === alias || department.aliases?.some((item) => normalizeAlias(item) === alias)) {
      return department;
    }
  }
  return null;
}

function ensureBucket(map, code) {
  const key = normalizeCode(code);
  if (!key) return null;
  if (!map.has(key)) {
    map.set(key, {
      titles: [],
      levels: [],
      paperIds: new Set(),
      years: new Set(),
      teaserCandidates: [],
      repeatedQuestionCount: 0,
    });
  }
  return map.get(key);
}

function buildCatalog(records, source) {
  const directory = departmentDirectory(records.extraDepartments);
  const unnCourses = new Map();
  const codeByCourseId = new Map();
  const generatedAt = source === 'firestore' ? new Date().toISOString() : repositoryTimestamp();

  const rememberCourse = (course) => {
    const code = displayCode(course.code);
    const key = normalizeCode(code);
    if (!key) return;
    codeByCourseId.set(String(course.id || '').toLowerCase(), code);
    codeByCourseId.set(key.toLowerCase(), code);
    if (isGeneralStudies(code)) {
      const bucket = ensureBucket(unnCourses, code);
      if (!bucket) return;
      if (course.title) bucket.titles.push(course.title);
      const level = normalizeLevel(course.level);
      if (level) bucket.levels.push(level);
      return;
    }
    const departmentIds = course.departmentIds?.length ? course.departmentIds : [];
    const targets = departmentIds.map((id) => locateDepartment(directory, id)).filter(Boolean);
    for (const department of targets) {
      const bucket = ensureBucket(department.courses, code);
      if (!bucket) continue;
      if (course.title) bucket.titles.push(course.title);
      const level = normalizeLevel(course.level);
      if (level) bucket.levels.push(level);
    }
  };

  for (const course of records.courses) rememberCourse(course);

  const touchCourse = (code, departmentIds, title, level) => {
    if (!normalizeCode(code)) return [];
    const buckets = [];
    if (isGeneralStudies(code)) {
      const bucket = ensureBucket(unnCourses, code);
      if (bucket) buckets.push(bucket);
    } else {
      for (const id of departmentIds || []) {
        const department = locateDepartment(directory, id);
        if (!department) continue;
        const bucket = ensureBucket(department.courses, code);
        if (bucket) buckets.push(bucket);
      }
    }
    for (const bucket of buckets) {
      if (title) bucket.titles.push(title);
      const normalized = normalizeLevel(level);
      if (normalized) bucket.levels.push(normalized);
    }
    return buckets;
  };

  const placementsFor = (code, departmentIds) => {
    const placements = [];
    if (isGeneralStudies(code)) {
      const bucket = unnCourses.get(normalizeCode(code));
      if (bucket) placements.push(bucket);
      return placements;
    }
    const targets = (departmentIds || []).map((id) => locateDepartment(directory, id)).filter(Boolean);
    if (targets.length) {
      for (const department of targets) {
        const bucket = department.courses.get(normalizeCode(code));
        if (bucket) placements.push(bucket);
      }
      return placements;
    }
    const only = [];
    for (const department of directory.values()) {
      const bucket = department.courses.get(normalizeCode(code));
      if (bucket) only.push(bucket);
    }
    return only.length === 1 ? only : [];
  };

  const resolveCode = (record) => {
    const direct = displayCode(record.code || '');
    if (normalizeCode(direct)) return direct;
    const fromId = codeByCourseId.get(String(record.courseId || '').toLowerCase());
    return fromId ? displayCode(fromId) : '';
  };

  for (const group of records.groups) {
    touchCourse(resolveCode(group), group.departmentIds, group.title, group.level);
  }
  for (const paper of records.papers) {
    touchCourse(resolveCode(paper), paper.departmentIds, '', '');
  }

  for (const paper of records.papers) {
    if (!listedPaper(paper.status)) continue;
    const code = resolveCode(paper);
    if (!normalizeCode(code)) continue;
    for (const bucket of placementsFor(code, paper.departmentIds)) {
      bucket.paperIds.add(paper.id);
      const year = normalizeYear(paper.year);
      if (year) bucket.years.add(year);
    }
  }

  for (const group of records.groups) {
    const status = String(group.status || '').toLowerCase();
    if (!PUBLIC_RQ_STATUS.has(status)) continue;
    const code = resolveCode(group);
    if (!normalizeCode(code)) continue;
    const question = cleanQuestion(group.canonicalText);
    for (const bucket of placementsFor(code, group.departmentIds)) {
      bucket.repeatedQuestionCount += 1;
      if (!question) continue;
      bucket.teaserCandidates.push({
        text: question,
        published: status === 'published' ? 1 : 0,
        count: Number(group.appearanceCount) || 0,
      });
    }
  }

  return serializeCatalog(directory, unnCourses, source, generatedAt);
}

function teasersFrom(bucket) {
  const seen = new Set();
  return bucket.teaserCandidates
    .sort((a, b) => b.published - a.published || b.count - a.count || a.text.localeCompare(b.text))
    .filter((candidate) => {
      if (seen.has(candidate.text)) return false;
      seen.add(candidate.text);
      return true;
    })
    .slice(0, 2)
    .map((candidate) => candidate.text);
}

function serializeCourse(codeKey, bucket, school, department, generatedDate) {
  const code = displayCode(codeKey);
  const slug = slugify(code);
  const course = {
    code,
    slug,
    title: chooseTitle(bucket.titles) || code,
    level: chooseLevel(bucket.levels),
    years: [...bucket.years].sort(),
    paperCount: bucket.paperIds.size,
    repeatedQuestionCount: bucket.repeatedQuestionCount,
    teasers: teasersFrom(bucket),
  };
  course.path = department
    ? `/${school.slug}/${department.slug}/${slug}-past-questions`
    : `/${school.slug}/${slug}-past-questions`;
  course.h1 = `${course.code} past questions`;
  const place = department ? department.name : 'General Studies';
  course.titleTag = `${course.code} Past Questions | ${place} | PaperStack Nigeria`;
  course.intro = courseIntro(course, school, department);
  const papers = course.paperCount === 0
    ? 'Papers are still being added.'
    : course.paperCount === 1
      ? 'One paper is ready.'
      : `${course.paperCount} papers are ready.`;
  course.description = clipMeta(`${course.code} past questions at ${school.shortName}: ${course.title}. ${papers}`);
  course.faqs = courseFaqs(course, school, department);
  course.lastmod = lastmodFor(course.years, generatedDate);
  return course;
}

function repositoryTimestamp() {
  const seed = JSON.parse(readFileSync(path.join(root, 'data/repeated-questions/production-seed.json'), 'utf8'));
  const generatedAt = String(seed.generatedAt || '').trim();
  return generatedAt || '2026-11-07T00:00:00.000Z';
}

function serializeCatalog(directory, unnCourses, source, generatedAt) {
  const generatedDate = generatedAt.slice(0, 10);

  const index = {
    path: SCHOOLS_INDEX_PATH,
    kind: 'index',
    h1: 'Past questions by school in Nigeria',
    titleTag: 'Nigerian Past Questions by School | PaperStack Nigeria',
    description:
      'Find Nigerian past questions by school, department or course code. See what is available for UNN and check which schools are coming next.',
    intro:
      'Use this directory to check which Nigerian schools have past papers on PaperStack. The archive currently covers UNN education programmes and General Studies. YABATECH ND and HND papers are not available yet.',
    faqs: [
      {
        question: 'How do I find past questions for my course?',
        text: 'Open your school, choose your department, and look for the course code on your timetable. General Studies courses are listed on the school page. Browsing is free; opening the full paper requires a free account.',
      },
      {
        question: 'My school is not here yet.',
        text: 'If your school is not listed, its past papers are not in the public archive yet. If your school is listed but a course is missing, try the course code and check your department or General Studies.',
      },
    ],
    lastmod: generatedDate,
  };

  const unnCourseList = [...unnCourses.entries()]
    .map(([code, bucket]) => serializeCourse(code, bucket, SCHOOLS.unn, null, generatedDate))
    .sort((a, b) => a.code.localeCompare(b.code));

  const unnDepartments = [];
  for (const department of directory.values()) {
    if (department.courses.size === 0) continue;
    const courses = [...department.courses.entries()]
      .map(([code, bucket]) => serializeCourse(code, bucket, SCHOOLS.unn, department, generatedDate))
      .sort((a, b) => a.code.localeCompare(b.code));
    const intro = departmentIntro(department.name, SCHOOLS.unn.name, courses);
    unnDepartments.push({
      id: department.id,
      slug: department.slug,
      name: department.name,
      path: `/unn/${department.slug}`,
      kind: 'department',
      h1: `${department.name} past questions`,
      titleTag: `${department.name} Past Questions | UNN | PaperStack Nigeria`,
      intro,
      description: departmentDescription(department.name, SCHOOLS.unn.shortName, courses),
      faqs: departmentFaqs(department.name, courses),
      lastmod: generatedDate,
      courses,
    });
  }
  unnDepartments.sort((a, b) => a.name.localeCompare(b.name));

  const unnLastmod = [...unnCourseList, ...unnDepartments.flatMap((department) => department.courses)].reduce(
    (latest, course) => (course.lastmod > latest ? course.lastmod : latest),
    generatedDate
  );
  const unnIntro =
    'Past questions for the University of Nigeria. Open a B.Sc. (Ed.) department, or start with General Studies if that is the paper you need. Some education programmes run on the YABATECH campus. The degree is UNN, so the papers are listed here.';
  const unn = {
    ...SCHOOLS.unn,
    path: '/unn',
    kind: 'school',
    h1: 'UNN past questions',
    titleTag: 'UNN Past Questions | PaperStack Nigeria',
    intro: unnIntro,
    description: clipMeta(
      'University of Nigeria past questions for B.Sc. (Ed.) departments and General Studies. Find your course code on PaperStack.'
    ),
    faqs: schoolFaqs(unnDepartments, unnCourseList),
    lastmod: unnLastmod,
    departments: unnDepartments,
    courses: unnCourseList,
  };

  const yabatech = {
    ...SCHOOLS.yabatech,
    path: '',
    kind: 'school',
    h1: 'YABATECH past questions',
    titleTag: '',
    description: '',
    lastmod: generatedDate,
    departments: [],
    courses: [],
    faqs: [],
  };

  const paths = [index.path, unn.path];
  let courseCount = unnCourseList.length;
  let indexableCourses = unnCourseList.filter((course) => course.paperCount > 0).length;
  for (const department of unn.departments) {
    paths.push(department.path);
    courseCount += department.courses.length;
    indexableCourses += department.courses.filter((course) => course.paperCount > 0).length;
    for (const course of department.courses) paths.push(course.path);
  }
  for (const course of unnCourseList) paths.push(course.path);
  const unique = new Set(paths);
  if (unique.size !== paths.length) {
    const duplicates = paths.filter((item, index) => paths.indexOf(item) !== index);
    throw new Error(`Public catalog produced duplicate paths: ${[...new Set(duplicates)].join(', ')}`);
  }

  const catalog = {
    version: 1,
    generatedAt,
    source,
    projectId: EXPECTED_PROJECT_ID,
    index,
    schools: [unn, yabatech],
    stats: {
      source,
      schools: 2,
      departments: unn.departments.length,
      courses: courseCount,
      indexableCourses,
      noindexCourses: courseCount - indexableCourses,
      pages: paths.length + 1,
    },
  };
  assertPublicSafe(catalog);
  return catalog;
}

function assertPublicSafe(value, pointer = '$') {
  if (typeof value === 'string') {
    if (/firebasestorage|storage\.googleapis|\/o\/papers%2F|pdfUrl|FB_SA_PRIVATE_KEY/i.test(value)) {
      throw new Error(`Public catalog leaked a private value at ${pointer}`);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertPublicSafe(item, `${pointer}[${index}]`));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (/^(pdfUrl|pdfURL|storagePath|downloadUrl|richTextContent|answer|answers|markingScheme|privateKey|token)$/i.test(key)) {
      throw new Error(`Public catalog included forbidden field ${pointer}.${key}`);
    }
    assertPublicSafe(child, `${pointer}.${key}`);
  }
}

async function loadRecords() {
  loadEnvLocal();
  applyServiceAccountJson();
  const curriculum = readCurriculumCourses();
  if (!hasAdminCredentials()) {
    console.log('Public catalog: no Firebase admin credentials. Using repository course JSON and repeated-question seed.');
    const seed = readSeedRecords();
    return {
      source: 'repository',
      records: {
        courses: curriculum,
        papers: seed.papers,
        groups: seed.groups,
        extraDepartments: [],
      },
    };
  }

  console.log(`Public catalog: reading Firestore project ${EXPECTED_PROJECT_ID}.`);
  const firestore = await readFirestoreRecords();
  const seen = new Set(
    firestore.courses.map((course) => `${(course.departmentIds || []).join(',')}:${normalizeCode(course.code)}`)
  );
  for (const course of curriculum) {
    const key = `${(course.departmentIds || []).join(',')}:${normalizeCode(course.code)}`;
    if (seen.has(key)) continue;
    firestore.courses.push(course);
    seen.add(key);
  }
  return { source: 'firestore', records: firestore };
}

const { source, records } = await loadRecords();
const catalog = buildCatalog(records, source);
writeFileSync(OUTPUT, `${JSON.stringify(catalog, null, 2)}\n`);
writeFileSync(path.join(root, 'public/sitemap.xml'), sitemapXml());
writeFileSync(path.join(root, 'public/robots.txt'), robotsTxt());
console.log(
  `Public catalog (${catalog.source}): ${catalog.stats.departments} departments, ${catalog.stats.courses} courses, ${catalog.stats.indexableCourses} indexable course pages, ${catalog.stats.noindexCourses} noindex course pages, ${catalog.stats.pages} public pages including home.`
);
