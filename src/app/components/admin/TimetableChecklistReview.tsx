import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Check,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Filter,
  Search,
  BookOpen,
  HelpCircle,
  X,
  Layers,
  ArrowDown,
} from 'lucide-react';
import type { ReconciledTimetableItem, ReconciliationAction } from '@/utils/documentImport';
import { formatOptionDisplay } from '@/data/curriculum';

interface TimetableChecklistReviewProps {
  reconciledItems: ReconciledTimetableItem[];
  departments: { id: string; name: string }[];
  importSourceFileName?: string;
  onUpdateAction: (itemId: string, action: ReconciliationAction) => void;
  onAssignDepartment: (itemId: string, deptId: string) => void;
  onApply: () => void;
  onCancel: () => void;
}

const LEVEL_ORDER = ['100L', '200L', '300L', '400L', '500L', 'ND1', 'ND2', 'HND1', 'HND2', 'Other'];

function normalizeLevelKey(levelStr?: string): string {
  if(levelStr && /^H?ND[12]$/.test(levelStr))return levelStr;
  const match = String(levelStr || '').match(/(100|200|300|400|500)/);
  return match ? `${match[1]}L` : 'Other';
}

export function TimetableChecklistReview({
  reconciledItems,
  departments,
  importSourceFileName,
  onUpdateAction,
  onAssignDepartment,
  onApply,
  onCancel,
}: TimetableChecklistReviewProps) {
  const storageKey = `paperstack_tt_checklist_${importSourceFileName || 'default'}`;

  // 1. Persistent checklist state
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [activeFilter, setActiveFilter] = useState<
    'all' | 'unprocessed' | 'warnings' | 'unassigned' | 'schedule_change' | 'multi_slot'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedDepts, setCollapsedDepts] = useState<Record<string, boolean>>({});

  // Save checklist to localStorage
  const saveCheckedState = useCallback(
    (next: Record<string, boolean>) => {
      setCheckedIds(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch (err) {
        console.warn('Could not save checklist state to localStorage:', err);
      }
    },
    [storageKey]
  );

  const toggleItemChecked = (id: string) => {
    saveCheckedState({
      ...checkedIds,
      [id]: !checkedIds[id],
    });
  };

  const markDepartmentChecked = (itemIds: string[], checked: boolean) => {
    const next = { ...checkedIds };
    for (const id of itemIds) {
      if (checked) next[id] = true;
      else delete next[id];
    }
    saveCheckedState(next);
  };

  // Group items by Department -> Level
  const groupedData = useMemo(() => {
    const map = new Map<
      string,
      {
        departmentName: string;
        isUnassigned: boolean;
        levels: Map<string, ReconciledTimetableItem[]>;
        allIds: string[];
      }
    >();

    for (const item of reconciledItems) {
      const isUnassigned = item.status === 'unassigned' || !item.targetDepartmentId;
      const deptName = isUnassigned
        ? 'Timetable entries with NO department found in curriculum'
        : item.targetDepartmentName || 'Selected Department';

      if (!map.has(deptName)) {
        map.set(deptName, {
          departmentName: deptName,
          isUnassigned,
          levels: new Map(),
          allIds: [],
        });
      }

      const deptGroup = map.get(deptName)!;
      deptGroup.allIds.push(item.id);

      const levelKey = normalizeLevelKey(item.incoming.level || item.incoming.levels?.[0]);
      if (!deptGroup.levels.has(levelKey)) {
        deptGroup.levels.set(levelKey, []);
      }
      deptGroup.levels.get(levelKey)!.push(item);
    }

    // Sort departments so normal depts come first, unassigned section at bottom
    return Array.from(map.values()).sort((a, b) => {
      if (a.isUnassigned) return 1;
      if (b.isUnassigned) return -1;
      return a.departmentName.localeCompare(b.departmentName);
    });
  }, [reconciledItems]);

  // Overall counts
  const totalCount = reconciledItems.length;
  const processedCount = useMemo(
    () => reconciledItems.filter(i => checkedIds[i.id]).length,
    [reconciledItems, checkedIds]
  );

  const unassignedCount = useMemo(
    () => reconciledItems.filter(i => i.status === 'unassigned').length,
    [reconciledItems]
  );

  const warningCount = useMemo(
    () => reconciledItems.filter(i => i.warnings.length > 0 || i.status === 'ambiguous').length,
    [reconciledItems]
  );

  const scheduleChangeCount = useMemo(
    () => reconciledItems.filter(i => i.status === 'schedule_change').length,
    [reconciledItems]
  );

  const multiSlotCount = useMemo(
    () => reconciledItems.filter(i => i.status === 'multi_slot').length,
    [reconciledItems]
  );

  const progressPercent = totalCount > 0 ? Math.round((processedCount / totalCount) * 100) : 0;

  // Filter check
  const passesFilter = useCallback(
    (item: ReconciledTimetableItem) => {
      if (activeFilter === 'unprocessed' && checkedIds[item.id]) return false;
      if (activeFilter === 'unassigned' && item.status !== 'unassigned') return false;
      if (activeFilter === 'schedule_change' && item.status !== 'schedule_change') return false;
      if (activeFilter === 'multi_slot' && item.status !== 'multi_slot') return false;
      if (activeFilter === 'warnings' && item.warnings.length === 0 && item.status !== 'ambiguous')
        return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const code = item.incoming.courseCode.toLowerCase();
        const title = (item.incoming.title || '').toLowerCase();
        const options = (item.incoming.options || []).join(' ').toLowerCase();
        const dept = (item.targetDepartmentName || '').toLowerCase();
        if (!code.includes(q) && !title.includes(q) && !options.includes(q) && !dept.includes(q)) {
          return false;
        }
      }

      return true;
    },
    [activeFilter, checkedIds, searchQuery]
  );

  const toggleDeptCollapse = (name: string) => {
    setCollapsedDepts(prev => ({
      ...prev,
      [name]: !prev[name],
    }));
  };

  const scrollToDepartment = (deptName: string) => {
    const el = document.getElementById(`dept-sec-${encodeURIComponent(deptName)}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="bg-card border border-primary/25 rounded-[2rem] p-4 sm:p-6 space-y-6 shadow-xl">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-black uppercase tracking-wider">
              Interactive Checklist
            </span>
            <span className="text-xs font-bold text-secondary">
              {importSourceFileName || 'STE Exam Timetable'}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-foreground tracking-tight">
            Official Timetable Checklist Review
          </h2>
          <p className="text-xs text-secondary max-w-3xl">
            Reproduces the exact departmental sections and levels of the timetable checklist. Check items
            as you review or enter them into PaperStack.
            <strong className="text-foreground ml-1">
              Checking an item is an administrative checklist state only — it does not automatically publish to students.
            </strong>
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="h-11 px-4 rounded-xl border border-border bg-card text-xs font-bold text-secondary hover:text-foreground hover:border-foreground/30 transition-colors"
          >
            Cancel / Close
          </button>
          <button
            type="button"
            onClick={onApply}
            className="h-11 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-black uppercase tracking-wider shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            Apply Reconciled Entries to Draft
          </button>
        </div>
      </div>

      {/* Progress & Persistence Notice Bar */}
      <div className="rounded-2xl border border-border bg-muted/30 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-bold">
          <div className="flex items-center gap-2 text-foreground">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>
              Review Progress: <b>{processedCount}</b> of <b>{totalCount}</b> entries checked ({progressPercent}%)
            </span>
          </div>
          <span className="text-[11px] text-secondary">
            Progress is automatically saved to your browser and survives page refresh.
          </span>
        </div>

        {/* Progress Bar */}
        <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all duration-300 rounded-full"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Department Summary Cards (Reference PDF Cover Page Representation) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-black uppercase tracking-wider text-secondary flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-primary" />
            Department Summary &amp; Entry Counts ({groupedData.length} sections)
          </p>
          <span className="text-[11px] text-secondary">Click any department to jump directly</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {groupedData.map(group => {
            const groupChecked = group.allIds.filter(id => checkedIds[id]).length;
            const isAllDone = groupChecked === group.allIds.length && group.allIds.length > 0;
            return (
              <button
                key={group.departmentName}
                type="button"
                onClick={() => scrollToDepartment(group.departmentName)}
                className={`p-3 rounded-xl border text-left transition-all hover:border-primary ${
                  group.isUnassigned
                    ? 'border-rose-500/30 bg-rose-500/5'
                    : isAllDone
                    ? 'border-emerald-500/30 bg-emerald-500/5'
                    : 'border-border bg-card'
                }`}
              >
                <p className="text-[11px] font-black text-foreground truncate" title={group.departmentName}>
                  {group.isUnassigned ? 'Unassigned Dept' : group.departmentName}
                </p>
                <div className="flex items-center justify-between mt-1 text-[10px]">
                  <span className="font-bold text-secondary">
                    {group.allIds.length} {group.allIds.length === 1 ? 'entry' : 'entries'}
                  </span>
                  <span
                    className={`font-black ${
                      isAllDone
                        ? 'text-emerald-500'
                        : groupChecked > 0
                        ? 'text-primary'
                        : 'text-secondary'
                    }`}
                  >
                    {groupChecked}/{group.allIds.length} ✓
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: `All (${totalCount})` },
            { id: 'unprocessed', label: `Pending Check (${totalCount - processedCount})` },
            { id: 'warnings', label: `Warnings / Notes (${warningCount})` },
            { id: 'unassigned', label: `Unassigned (${unassignedCount})` },
            { id: 'schedule_change', label: `Changes (${scheduleChangeCount})` },
            { id: 'multi_slot', label: `Multi-Slot (${multiSlotCount})` },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                activeFilter === tab.id
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-muted/40 text-secondary border-border hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search code, title, option..."
            className="w-full h-9 pl-8 pr-3 rounded-xl border border-border bg-card text-xs text-foreground placeholder:text-secondary focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      {/* Department Checklist Sections */}
      <div className="space-y-6">
        {groupedData.map(group => {
          const isCollapsed = collapsedDepts[group.departmentName];
          const groupCheckedCount = group.allIds.filter(id => checkedIds[id]).length;
          const isAllGroupDone = groupCheckedCount === group.allIds.length && group.allIds.length > 0;

          // Check if any item in this department passes the filter
          let deptHasMatchingItems = false;
          for (const levelItems of group.levels.values()) {
            if (levelItems.some(passesFilter)) {
              deptHasMatchingItems = true;
              break;
            }
          }

          if (!deptHasMatchingItems) return null;

          return (
            <div
              key={group.departmentName}
              id={`dept-sec-${encodeURIComponent(group.departmentName)}`}
              className={`rounded-2xl border transition-all ${
                group.isUnassigned
                  ? 'border-rose-500/40 bg-rose-500/5'
                  : 'border-border bg-card'
              }`}
            >
              {/* Department Header */}
              <div className="p-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => toggleDeptCollapse(group.departmentName)}
                    className="p-1 rounded-lg text-secondary hover:text-foreground hover:bg-muted"
                    aria-label="Toggle section"
                  >
                    {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  <div>
                    <h3 className="text-sm font-black text-foreground">
                      {group.departmentName}
                    </h3>
                    <p className="text-xs text-secondary font-medium">
                      {group.allIds.length} {group.allIds.length === 1 ? 'exam entry' : 'exam entries'} · {groupCheckedCount} marked processed
                      {group.isUnassigned && ' · Requires department assignment before publishing'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => markDepartmentChecked(group.allIds, !isAllGroupDone)}
                    className="h-8 px-3 rounded-lg border border-border bg-muted/40 hover:bg-muted text-secondary hover:text-foreground transition-colors"
                  >
                    {isAllGroupDone ? 'Uncheck All' : 'Mark Department Processed'}
                  </button>
                </div>
              </div>

              {/* Department Body (Levels & Table) */}
              {!isCollapsed && (
                <div className="p-4 space-y-6">
                  {LEVEL_ORDER.map(levelKey => {
                    const levelItems = group.levels.get(levelKey) || [];
                    const matchingLevelItems = levelItems.filter(passesFilter);
                    if (matchingLevelItems.length === 0) return null;

                    return (
                      <div key={levelKey} className="space-y-2.5">
                        {/* Level Section Heading */}
                        <div className="flex items-center gap-2 border-b border-border/60 pb-1.5">
                          <span className="px-2.5 py-0.5 rounded-lg bg-primary/10 text-primary font-black text-xs uppercase tracking-wider">
                            {levelKey === 'Other' ? 'Other / Multi-Level' : `${levelKey} LEVEL`}
                          </span>
                          <span className="text-[11px] font-bold text-secondary">
                            ({matchingLevelItems.length} {matchingLevelItems.length === 1 ? 'course' : 'courses'})
                          </span>
                        </div>

                        {/* Interactive Table reproducing the PDF layout */}
                        <div className="overflow-x-auto rounded-xl border border-border bg-muted/20">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="border-b border-border bg-muted/50 text-[11px] font-black uppercase tracking-wider text-secondary">
                                <th className="p-2.5 w-12 text-center">Done</th>
                                <th className="p-2.5 min-w-[95px]">Date</th>
                                <th className="p-2.5 min-w-[130px]">Session / Time</th>
                                <th className="p-2.5 min-w-[90px]">Course</th>
                                <th className="p-2.5 min-w-[180px]">Title</th>
                                <th className="p-2.5 min-w-[70px] text-center" title="Visual reference only — not written to database">
                                  Unit <span className="text-[9px] text-secondary font-normal">(ref)</span>
                                </th>
                                <th className="p-2.5 min-w-[180px]">Option(s) / Note</th>
                                <th className="p-2.5 min-w-[160px]">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {matchingLevelItems.map(item => {
                                const isDone = !!checkedIds[item.id];
                                const hasMultipleSlots =
                                  item.status === 'multi_slot' ||
                                  item.warnings.some(w => w.toLowerCase().includes('2+ slots'));

                                return (
                                  <tr
                                    key={item.id}
                                    className={`transition-colors ${
                                      isDone
                                        ? 'bg-emerald-500/5 text-foreground/80'
                                        : item.status === 'unassigned'
                                        ? 'bg-rose-500/5 hover:bg-rose-500/10'
                                        : 'hover:bg-muted/40'
                                    }`}
                                  >
                                    {/* Done Checkbox */}
                                    <td className="p-2.5 text-center">
                                      <input
                                        type="checkbox"
                                        checked={isDone}
                                        onChange={() => toggleItemChecked(item.id)}
                                        className="w-4 h-4 rounded text-primary focus:ring-primary cursor-pointer"
                                        aria-label={`Mark ${item.incoming.courseCode} as processed`}
                                      />
                                    </td>

                                    {/* Date */}
                                    <td className="p-2.5 font-bold text-foreground whitespace-nowrap">
                                      <div>
                                        <span>{item.incoming.rawDateLabel || item.incoming.date}</span>
                                        {item.incoming.dateUnspecified && (
                                          <span className="block text-[10px] text-amber-500 font-semibold">
                                            Date uncertain
                                          </span>
                                        )}
                                      </div>
                                    </td>

                                    {/* Session / Time */}
                                    <td className="p-2.5 text-secondary">
                                      <div className="font-bold text-foreground">
                                        {item.incoming.sessionLabel || item.incoming.time}
                                      </div>
                                      {item.incoming.timeUnspecified && (
                                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                                          Time not printed
                                        </span>
                                      )}
                                    </td>

                                    {/* Course Code */}
                                    <td className="p-2.5">
                                      <div className="flex flex-col gap-1 items-start">
                                        <span className="font-black text-foreground">
                                          {item.incoming.courseCode}
                                        </span>
                                        {hasMultipleSlots && (
                                          <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300 font-bold text-[9px] uppercase tracking-wider">
                                            2+ Slots
                                          </span>
                                        )}
                                      </div>
                                    </td>

                                    {/* Course Title */}
                                    <td className="p-2.5 text-foreground font-medium">
                                      {item.incoming.title || '—'}
                                    </td>

                                    {/* Unit (Visual Reference ONLY - Never written to DB) */}
                                    <td className="p-2.5 text-center font-bold text-secondary">
                                      <span
                                        className="px-2 py-0.5 rounded bg-muted text-[11px]"
                                        title="Display/reference only from PDF — not saved to timetable document"
                                      >
                                        {item.incoming.units !== null && item.incoming.units !== undefined
                                          ? item.incoming.units
                                          : '—'}
                                      </span>
                                    </td>

                                    {/* Options & Notes */}
                                    <td className="p-2.5 space-y-1">
                                      {item.incoming.options && item.incoming.options.length > 0 && (
                                        <div className="flex flex-wrap gap-1">
                                          {item.incoming.options.map(opt => (
                                            <span
                                              key={opt}
                                              className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] font-bold"
                                            >
                                              {formatOptionDisplay(opt)}
                                            </span>
                                          ))}
                                        </div>
                                      )}

                                      {item.warnings.length > 0 && (
                                        <div className="flex flex-wrap gap-1 pt-0.5">
                                          {item.warnings.map((w, wIdx) => (
                                            <span
                                              key={wIdx}
                                              className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-200 text-[9px] font-bold"
                                            >
                                              ⚠ {w}
                                            </span>
                                          ))}
                                        </div>
                                      )}

                                      {item.diffSummary && (
                                        <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                                          {item.diffSummary}
                                        </p>
                                      )}
                                    </td>

                                    {/* Action Selector */}
                                    <td className="p-2.5 space-y-1.5">
                                      {item.status === 'unassigned' && (
                                        <select
                                          value={item.targetDepartmentId}
                                          onChange={e => onAssignDepartment(item.id, e.target.value)}
                                          className="h-8 w-full px-2 rounded-lg border border-border bg-card text-[11px] font-bold text-foreground"
                                        >
                                          <option value="">-- Assign Dept --</option>
                                          {departments.map(d => (
                                            <option key={d.id} value={d.id}>
                                              {d.name}
                                            </option>
                                          ))}
                                        </select>
                                      )}

                                      <select
                                        value={item.selectedAction}
                                        onChange={e =>
                                          onUpdateAction(item.id, e.target.value as ReconciliationAction)
                                        }
                                        className="h-8 w-full px-2 rounded-lg border border-border bg-card text-[11px] font-bold text-foreground"
                                      >
                                        <option value="create">Create New Entry</option>
                                        <option value="update">Update Schedule</option>
                                        <option value="keep_both">Keep Both Slots</option>
                                        <option value="skip">Skip Duplicate</option>
                                        <option value="stage_unassigned">Stage Unassigned</option>
                                      </select>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Sticky Bottom Actions */}
      <div className="sticky bottom-4 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-primary/30 bg-card/95 backdrop-blur-xl shadow-2xl">
        <div className="text-xs">
          <p className="font-black text-foreground">
            {processedCount} of {totalCount} items verified
          </p>
          <p className="text-[11px] text-secondary">
            Click &quot;Apply Reconciled Entries to Draft&quot; to stage your changes. Entries remain draft until you explicitly publish.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 px-4 rounded-xl border border-border bg-card text-xs font-bold text-secondary hover:text-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onApply}
            className="h-10 px-5 rounded-xl bg-primary text-primary-foreground text-xs font-black uppercase tracking-wider shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all"
          >
            Apply Reconciled Entries to Draft
          </button>
        </div>
      </div>
    </div>
  );
}
