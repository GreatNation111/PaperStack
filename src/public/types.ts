export interface CatalogFaq {
  question: string;
  text: string;
}

export interface CatalogCourse {
  code: string;
  slug: string;
  title: string;
  level: string | null;
  years: string[];
  paperCount: number;
  repeatedQuestionCount: number;
  teasers: string[];
  path: string;
  h1: string;
  titleTag: string;
  description: string;
  intro?: string;
  faqs?: CatalogFaq[];
  lastmod: string;
}

export interface CatalogDepartment {
  id: string;
  slug: string;
  name: string;
  path: string;
  kind: 'department';
  h1: string;
  titleTag: string;
  description: string;
  intro?: string;
  faqs?: CatalogFaq[];
  lastmod: string;
  courses: CatalogCourse[];
}

export interface CatalogSchool {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  summary: string;
  comingSoon?: boolean;
  path: string;
  kind: 'school';
  h1: string;
  titleTag: string;
  description: string;
  intro?: string;
  faqs?: CatalogFaq[];
  lastmod: string;
  departments: CatalogDepartment[];
  courses: CatalogCourse[];
}

export interface CatalogIndex {
  path: string;
  kind: 'index';
  h1: string;
  titleTag: string;
  description: string;
  intro?: string;
  faqs?: CatalogFaq[];
  lastmod: string;
}

export interface PublicCatalog {
  version: 1;
  generatedAt: string;
  source: 'repository' | 'firestore';
  projectId: string;
  index: CatalogIndex;
  schools: CatalogSchool[];
  stats: {
    source: string;
    schools: number;
    departments: number;
    courses: number;
    pages: number;
  };
}

export type CatalogMatch =
  | { kind: 'index'; index: CatalogIndex }
  | { kind: 'school'; school: CatalogSchool }
  | { kind: 'department'; school: CatalogSchool; department: CatalogDepartment }
  | { kind: 'course'; school: CatalogSchool; department: CatalogDepartment | null; course: CatalogCourse };
