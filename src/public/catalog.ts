import catalogJson from '@/data/public-catalog.json';
import type { CatalogMatch, PublicCatalog } from './types';

export const catalog = catalogJson as PublicCatalog;

export function normalizePublicPath(pathname: string): string {
  const path = pathname.split('?')[0].split('#')[0].replace(/\/+$/, '');
  return path || '/';
}

export function resolveCatalogPath(pathname: string): CatalogMatch | null {
  const path = normalizePublicPath(pathname);
  if (path === catalog.index.path) return { kind: 'index', index: catalog.index };
  for (const school of catalog.schools) {
    if (path === school.path) return { kind: 'school', school };
    for (const course of school.courses) {
      if (path === course.path) return { kind: 'course', school, department: null, course };
    }
    for (const department of school.departments) {
      if (path === department.path) return { kind: 'department', school, department };
      for (const course of department.courses) {
        if (path === course.path) return { kind: 'course', school, department, course };
      }
    }
  }
  return null;
}

export function listCatalogPaths(): string[] {
  const paths = [catalog.index.path];
  for (const school of catalog.schools) {
    if (school.comingSoon || !school.path) continue;
    paths.push(school.path);
    for (const course of school.courses) paths.push(course.path);
    for (const department of school.departments) {
      paths.push(department.path);
      for (const course of department.courses) paths.push(course.path);
    }
  }
  return paths;
}
