import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';

type RepeatFilter = 'all' | 'exact' | 'near';

interface RepeatSegment {
  text: string;
  kind?: 'plain' | 'exact' | 'near';
}

interface RepeatGroup {
  id: string;
  kind: 'exact' | 'near';
  badge: string;
  shortTitle: string;
  appearances: number;
  question: string;
  paperHref: string;
  leftPaper: {
    session: string;
    label: string;
    segments: RepeatSegment[];
  };
  rightPaper: {
    session: string;
    label: string;
    segments: RepeatSegment[];
  };
}

const ITE_403_PATH = '/unn/industrial-technical-education/ite-403-past-questions';

const REPEAT_GROUPS: RepeatGroup[] = [
  {
    id: 'maintenance',
    kind: 'near',
    badge: 'NEAR REPEAT',
    shortTitle: 'What is maintenance in the workshop?',
    appearances: 2,
    question: 'What is maintenance in the workshop? State and explain types of maintenance.',
    paperHref: ITE_403_PATH,
    leftPaper: {
      session: '2024/2025 · First semester · Q7',
      label: 'Open paper',
      segments: [
        { text: '(i) What is ' },
        { text: 'maintenance in the workshop', kind: 'exact' },
        { text: '? (ii) State and explain FIVE (5) ' },
        { text: 'types of maintenance', kind: 'exact' },
        { text: ' (10 marks)' },
      ],
    },
    rightPaper: {
      session: '2025/2026 · First semester · Q3',
      label: 'Open paper',
      segments: [
        { text: '(i) ' },
        { text: 'Define', kind: 'near' },
        { text: ' ' },
        { text: 'workshop maintenance', kind: 'exact' },
        { text: '. (ii) Explain ' },
        { text: 'three (3)', kind: 'near' },
        { text: ' ' },
        { text: 'types of maintenance', kind: 'exact' },
        { text: ' and ' },
        { text: 'responsibilities', kind: 'near' },
      ],
    },
  },
  {
    id: 'safety-rules',
    kind: 'exact',
    badge: 'EXACT REPEAT',
    shortTitle: 'List five safety precautions in an industrial lab.',
    appearances: 2,
    question: 'List and explain five safety precautions observed in an industrial workshop.',
    paperHref: ITE_403_PATH,
    leftPaper: {
      session: '2023/2024 · First semester · Q2',
      label: 'Open paper',
      segments: [
        { text: '(a) ' },
        { text: 'List and explain five safety precautions', kind: 'exact' },
        { text: ' observed in an ' },
        { text: 'industrial workshop', kind: 'exact' },
        { text: '. (10 marks)' },
      ],
    },
    rightPaper: {
      session: '2025/2026 · First semester · Q1',
      label: 'Open paper',
      segments: [
        { text: '(a) ' },
        { text: 'List and explain five safety precautions', kind: 'exact' },
        { text: ' every student must observe in an ' },
        { text: 'industrial workshop', kind: 'exact' },
        { text: '.' },
      ],
    },
  },
  {
    id: 'inventory-control',
    kind: 'near',
    badge: 'NEAR REPEAT',
    shortTitle: 'Explain tool storekeeping and inventory records.',
    appearances: 2,
    question: 'Explain storekeeping procedures and inventory control in a technical laboratory.',
    paperHref: ITE_403_PATH,
    leftPaper: {
      session: '2024/2025 · First semester · Q5',
      label: 'Open paper',
      segments: [
        { text: 'Discuss the role of ' },
        { text: 'storekeeping and inventory control', kind: 'exact' },
        { text: ' in managing workshop tools and consumables.' },
      ],
    },
    rightPaper: {
      session: '2025/2026 · First semester · Q6',
      label: 'Open paper',
      segments: [
        { text: 'Outline how ' },
        { text: 'proper record keeping', kind: 'near' },
        { text: ' and ' },
        { text: 'inventory control', kind: 'exact' },
        { text: ' prevent loss of ' },
        { text: 'laboratory equipment', kind: 'near' },
        { text: '.' },
      ],
    },
  },
  {
    id: 'accident-causes',
    kind: 'exact',
    badge: 'EXACT REPEAT',
    shortTitle: 'State four major causes of workshop accidents.',
    appearances: 2,
    question: 'State four major causes of workshop accidents and how each can be prevented.',
    paperHref: ITE_403_PATH,
    leftPaper: {
      session: '2023/2024 · First semester · Q4',
      label: 'Open paper',
      segments: [
        { text: '(i) ' },
        { text: 'State four major causes of workshop accidents', kind: 'exact' },
        { text: '. (ii) Describe ' },
        { text: 'how each can be prevented', kind: 'exact' },
        { text: '.' },
      ],
    },
    rightPaper: {
      session: '2024/2025 · First semester · Q4',
      label: 'Open paper',
      segments: [
        { text: '(i) ' },
        { text: 'State four major causes of workshop accidents', kind: 'exact' },
        { text: ' and ' },
        { text: 'how each can be prevented', kind: 'exact' },
        { text: ' in the lab.' },
      ],
    },
  },
];

function RenderSegments({ segments }: { segments: RepeatSegment[] }) {
  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.kind === 'exact') {
          return (
            <span
              key={idx}
              className="rounded-sm bg-[#EEF0FF] px-1 py-0.5 text-[#4338CA] border-b border-[#6366F1]/50"
            >
              {seg.text}
            </span>
          );
        }
        if (seg.kind === 'near') {
          return (
            <span
              key={idx}
              className="border-b-2 border-dashed border-amber-500 pb-0.5 text-[#0A2540]"
            >
              {seg.text}
            </span>
          );
        }
        return <span key={idx}>{seg.text}</span>;
      })}
    </>
  );
}

export function LandingRepeatedShowcase() {
  const [filter, setFilter] = useState<RepeatFilter>('near');
  const [showAllGroups, setShowAllGroups] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('maintenance');

  const filteredGroups = REPEAT_GROUPS.filter((g) => filter === 'all' || g.kind === filter);
  const activeGroup =
    filteredGroups.find((g) => g.id === selectedId) || filteredGroups[0] || REPEAT_GROUPS[0];
  const sidebarGroups = showAllGroups ? filteredGroups : filteredGroups.slice(0, 1);

  return (
    <section
      id="repeats"
      className="py-16 sm:py-24 px-4 sm:px-6 lg:px-10 xl:px-14 bg-[#F8FAFC] border-b border-slate-200/80"
    >
      <div className="max-w-[1400px] mx-auto">
        {/* Top split heading & explanation */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-start mb-10 sm:mb-12">
          <div className="lg:col-span-6">
            <p className="font-['JetBrains_Mono',monospace] text-[11px] font-bold uppercase tracking-[0.18em] text-[#4F46E5] mb-3">
              A REPEATED QUESTION
            </p>
            <h2 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-3xl sm:text-[2.65rem] font-extrabold text-[#0A2540] tracking-[-0.03em] leading-[1.08]">
              Asked in 2024/2025.{' '}
              <span className="font-['Fraunces',Merriweather,serif] font-semibold text-[#4F46E5]">
                Asked again in 2025/2026.
              </span>
            </h2>
          </div>

          <div className="lg:col-span-6 lg:pt-6 space-y-3.5">
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              ITE 403, Management of Industrial Laboratory. Same topic, new wording. PaperStack puts both side by side, and each one links to its paper.
            </p>
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
              <span className="mt-0.5 rounded bg-[#EEF0FF] px-1.5 py-0.5 font-['JetBrains_Mono',monospace] text-[10px] font-bold uppercase tracking-wider text-[#4F46E5] shrink-0">
                HOW
              </span>
              <span>
                Our system checks every paper uploaded for your course and counts how many years each question came back.
              </span>
            </div>
          </div>
        </div>

        {/* Main interactive comparison card */}
        <div className="rounded-[1.75rem] border border-slate-200/90 bg-white shadow-[0_22px_54px_-28px_rgba(10,37,64,0.18)] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Course Sidebar & Filter Tabs — Visible on Mobile, iPad, AND Desktop */}
          <div className="flex lg:col-span-4 flex-col border-b lg:border-b-0 lg:border-r border-slate-200/80 bg-[#FAFBFD] p-5 sm:p-6">
            <div className="flex items-start gap-3 mb-5">
              <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-['JetBrains_Mono',monospace] text-xs font-bold text-[#0A2540] shrink-0">
                ITE 403
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#0A2540] leading-snug">
                  Management of Industrial Laboratory
                </div>
                <div className="text-xs text-slate-500 mt-0.5">4 verified groups</div>
              </div>
            </div>

            {/* Interactive filter pills */}
            <div className="flex items-center gap-1.5 mb-5">
              {(
                [
                  { id: 'all', label: 'All', count: 4 },
                  { id: 'exact', label: 'Exact', count: 2 },
                  { id: 'near', label: 'Near', count: 2 },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setFilter(tab.id);
                      const nextList = REPEAT_GROUPS.filter(
                        (g) => tab.id === 'all' || g.kind === tab.id
                      );
                      if (nextList[0]) setSelectedId(nextList[0].id);
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0A2540] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}{' '}
                    <span className={active ? 'text-white/75' : 'text-slate-400'}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selectable repeated-question list */}
            <div className="space-y-2.5">
              {sidebarGroups.map((group) => {
                const isSelected = group.id === activeGroup.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => setSelectedId(group.id)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                      isSelected
                        ? 'border-[#6366F1] bg-white shadow-xs'
                        : 'border-slate-200 bg-white/70 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`rounded-full px-2 py-0.5 font-['JetBrains_Mono',monospace] text-[9px] font-extrabold uppercase shrink-0 ${
                          group.kind === 'near'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-indigo-100 text-[#4338CA]'
                        }`}
                      >
                        {group.kind}
                      </span>
                      <span className="text-xs font-bold text-[#0A2540] leading-snug line-clamp-2">
                        {group.shortTitle}
                      </span>
                    </div>
                    <span className="font-['JetBrains_Mono',monospace] text-xs font-bold text-[#4F46E5] shrink-0">
                      {group.appearances}×
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                if (!showAllGroups) {
                  setFilter('all');
                  setShowAllGroups(true);
                } else {
                  setShowAllGroups(false);
                }
              }}
              className="mt-5 inline-flex items-center justify-between gap-2 text-xs font-bold text-[#4F46E5] hover:underline text-left cursor-pointer"
            >
              <span>
                {showAllGroups
                  ? 'Show featured repeat only'
                  : 'See 3 more repeated questions in this course'}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>

          {/* Right (full width on mobile) side-by-side comparison */}
          <div className="lg:col-span-8 p-5 sm:p-8 flex flex-col justify-between">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeGroup.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
              >
                <div className="flex flex-wrap items-center gap-2.5 mb-4">
                  <span
                    className={`rounded-full px-3 py-1 font-['JetBrains_Mono',monospace] text-[10px] font-extrabold uppercase tracking-wider ${
                      activeGroup.kind === 'near'
                        ? 'bg-amber-100 text-amber-800 border border-amber-200/80'
                        : 'bg-indigo-100 text-[#4338CA] border border-indigo-200/80'
                    }`}
                  >
                    {activeGroup.badge}
                  </span>
                  <span className="font-['JetBrains_Mono',monospace] text-xs text-slate-500">
                    {activeGroup.appearances} appearances
                  </span>
                </div>

                <h3 className="font-['Plus_Jakarta_Sans',Inter,sans-serif] text-xl sm:text-[1.45rem] font-extrabold text-[#0A2540] tracking-[-0.02em] leading-snug mb-6">
                  {activeGroup.question}
                </h3>

                {/* Two appearance cards with vertical SAME TOPIC connector on desktop */}
                <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-7 items-stretch">
                  {/* Left paper card */}
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2 mb-3.5">
                      <span className="font-['JetBrains_Mono',monospace] text-[11px] text-slate-500 leading-snug">
                        {activeGroup.leftPaper.session}
                      </span>
                      <a
                        href={activeGroup.paperHref}
                        className="inline-flex items-center gap-1 rounded-full bg-[#EEF0FF] hover:bg-[#4F46E5] hover:text-white px-2.5 py-1 text-[11px] font-bold text-[#4F46E5] transition-colors shrink-0"
                      >
                        <span>{activeGroup.leftPaper.label}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    </div>
                    <p className="font-['Merriweather',Georgia,serif] text-[13.5px] sm:text-sm text-[#0A2540] leading-[1.8]">
                      <RenderSegments segments={activeGroup.leftPaper.segments} />
                    </p>
                  </div>

                  {/* Center SAME TOPIC pill on sm+ */}
                  <div
                    aria-hidden="true"
                    className="hidden sm:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 items-center justify-center rounded-full border border-indigo-200/80 bg-[#F4F5FF] px-1.5 py-3 shadow-2xs"
                  >
                    <span
                      className="font-['JetBrains_Mono',monospace] text-[9px] font-bold tracking-[0.18em] text-[#4F46E5]"
                      style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                    >
                      SAME TOPIC
                    </span>
                  </div>

                  {/* Right paper card */}
                  <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2 mb-3.5">
                      <span className="font-['JetBrains_Mono',monospace] text-[11px] text-slate-500 leading-snug">
                        {activeGroup.rightPaper.session}
                      </span>
                      <a
                        href={activeGroup.paperHref}
                        className="inline-flex items-center gap-1 rounded-full bg-[#EEF0FF] hover:bg-[#4F46E5] hover:text-white px-2.5 py-1 text-[11px] font-bold text-[#4F46E5] transition-colors shrink-0"
                      >
                        <span>{activeGroup.rightPaper.label}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    </div>
                    <p className="font-['Merriweather',Georgia,serif] text-[13.5px] sm:text-sm text-[#0A2540] leading-[1.8]">
                      <RenderSegments segments={activeGroup.rightPaper.segments} />
                    </p>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Legend footer */}
            <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="rounded bg-[#EEF0FF] border-b border-[#6366F1]/50 px-1.5 py-0.5 font-semibold text-[#4338CA]">
                    Exact
                  </span>
                  <span>same words</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="border-b-2 border-dashed border-amber-500 font-semibold text-[#0A2540]">
                    Near
                  </span>
                  <span>new words</span>
                </span>
              </div>
              <span className="text-[11px] text-slate-500">
                Exact repeats match word for word. Near repeats cover the same topic in new words.
              </span>
            </div>
          </div>
        </div>

        {/* Honest credibility note */}
        <p className="mt-6 border-l-2 border-[#4F46E5] pl-3.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
          Repeats are not a promise of what comes. They show what has come before, so you know where to start.
        </p>
      </div>
    </section>
  );
}
