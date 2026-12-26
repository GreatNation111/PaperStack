import {useSchoolDirectory} from '@/hooks/useSchoolDirectory';
import {schoolPath} from '@/lib/campus';
import { adminSchool } from '@/lib/currentSchool';
import { schoolOfProfile } from '@/lib/campus';
import { campusPath } from '@/lib/currentSchool';
import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Send, Edit3, Trash2, Eye, Calendar, X, Loader2 } from 'lucide-react';
import {
  collection,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  serverTimestamp,
  updateDoc,
  getDocs,
  where,
  Timestamp,
  writeBatch
} from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { toast } from '@/lib/toast';
import { useDepartments } from '@/hooks/useData';
import { userFacingError } from '@/utils/userFacingError';
import { normalizePaperSemester } from '@/utils/academicYear';

interface Notification {
  id: string;
  title: string;
  body: string;
  type: 'info' | 'warning' | 'success' | 'alert';
  target: 'global' | 'department' | 'course';
  targetId?: string; // departmentId or courseCode/Id
  targetName?: string;
  status: 'draft' | 'scheduled' | 'sent';
  scheduledDate?: any; // Timestamp
  createdAt?: any;
  views?: number; // derived from receipts, but for now just placeholder or we calculate it
  sourceRecordIds?: string[];
}

interface RecentAddition {
  id: string;
  title?: string;
  code?: string;
  departmentId?: string;
  departmentIds?: string[];
  year?: string;
  academicYear?: string;
  semester?: string;
  type?: string;
  status?: string;
  isPublished?: boolean;
  createdAt?: any;
}

const formatDepartmentNames = (names: string[]) => {
  if (names.length <= 3) {
    if (names.length < 2) return names[0] || '';
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names[0]}, ${names[1]}, and ${names[2]}`;
  }
  return `${names.slice(0, 3).join(', ')}, and ${names.length - 3} more`;
};

export function NotificationsManager() {
  const [activeTab, setActiveTab] = useState<'live' | 'queue'>('live');
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Data State
  const [liveNotifications, setLiveNotifications] = useState<Notification[]>([]);
  const [queueNotifications, setQueueNotifications] = useState<Notification[]>([]);


  // Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    body: '',
    type: 'info' as 'info' | 'warning' | 'success' | 'alert',
    target: 'global' as 'global' | 'department' | 'course',
    targetId: '',
    targetName: '',
    scheduledDate: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [recentFilter, setRecentFilter] = useState<'today' | 'yesterday' | 'week' | 'month' | 'custom'>('week');
  const [recentStartDate, setRecentStartDate] = useState('');
  const [recentEndDate, setRecentEndDate] = useState('');
  const [recentAdditions, setRecentAdditions] = useState<RecentAddition[]>([]);
  const [recentDepartments, setRecentDepartments] = useState<{ id: string; name: string }[]>([]);
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [generatorLoading, setGeneratorLoading] = useState(false);
  const [recentAdditionsLoaded, setRecentAdditionsLoaded] = useState(false);
  const [generatorError, setGeneratorError] = useState('');
  const selectAllPapersRef = useRef<HTMLInputElement>(null);
  const [generatedSourceIds, setGeneratedSourceIds] = useState<string[]>([]);
  const [deliveryNotice, setDeliveryNotice] = useState('');
  const [notificationError, setNotificationError] = useState('');
  const [previewConfirmed, setPreviewConfirmed] = useState(false);
  const [retryPushData, setRetryPushData] = useState<{ title: string; body: string; tokens: string[]; data: { target: string; targetId: string } } | null>(null);
  const [isRetryingPush, setIsRetryingPush] = useState(false);

  // Options Data
  const { departments } = useDepartments();
  const [courses, setCourses] = useState<{ id: string, code: string }[]>([]);
  const reservedSourceIds = new Set([
    ...liveNotifications.flatMap(notification => notification.sourceRecordIds || []),
    ...queueNotifications.filter(notification => notification.id !== editingId)
      .flatMap(notification => notification.sourceRecordIds || []),
  ]);
  const eligibleSourceIds = [
    ...recentAdditions
      .filter(paper =>
        paper.isPublished !== false
        && !['draft', 'unpublished', 'pending'].includes((paper.status || '').toLowerCase())
        && !reservedSourceIds.has(paper.id)
      )
      .map(paper => paper.id),
    ...recentDepartments
      .filter(department => !reservedSourceIds.has(department.id))
      .map(department => department.id),
  ];
  const areAllEligibleSelected = eligibleSourceIds.length > 0
    && eligibleSourceIds.every(id => selectedSourceIds.includes(id));
  const selectedEligibleCount = eligibleSourceIds.filter(id => selectedSourceIds.includes(id)).length;

  useEffect(() => {
    if (selectAllPapersRef.current) {
      selectAllPapersRef.current.indeterminate = selectedEligibleCount > 0 && !areAllEligibleSelected;
    }
  }, [selectedEligibleCount, areAllEligibleSelected]);

  // Fetch Live Notifications
  useEffect(() => {
    const q = query(collection(db, campusPath('notifications')), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setLiveNotifications(snap.docs.map(d => ({ id: d.id, ...d.data(), status: 'sent' } as Notification)));
      setNotificationError('');
    }, error => {
      console.error('Failed to load published notifications:', error);
      setNotificationError('Could not load published notifications. Check your connection and refresh.');
    });
    return () => unsub();
  }, []);

  // Fetch Queue (Drafts/Scheduled)
  useEffect(() => {
    const q = query(collection(db, campusPath('admin_notifications_queue')), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setQueueNotifications(snap.docs.map(d => ({ id: d.id, ...d.data() } as Notification)));
      setNotificationError('');
    }, error => {
      console.error('Failed to load queued notifications:', error);
      setNotificationError('Could not load queued notifications. Check your connection and refresh.');
    });
    return () => unsub();
  }, []);

  // Fetch Courses for Dropdown (Simplified list)
  useEffect(() => {
    if (formData.target === 'course') {
      const q = query(collection(db, campusPath('courses')), orderBy('code', 'asc'));
      const unsub = onSnapshot(q, (snap) => {
        setCourses(snap.docs.map(d => ({ id: d.id, code: d.data().code })));
      });
      return () => unsub();
    }
  }, [formData.target]);

  const getRecentDateRange = () => {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    if (recentFilter === 'yesterday') {
      start.setDate(start.getDate() - 1);
      end.setDate(end.getDate() - 1);
    } else if (recentFilter === 'week') {
      start.setDate(start.getDate() - start.getDay());
    } else if (recentFilter === 'month') {
      start.setDate(1);
    } else if (recentFilter === 'custom') {
      if (!recentStartDate && !recentEndDate) throw new Error('Choose at least one date for the custom range.');
      if (recentStartDate) {
        const [year, month, day] = recentStartDate.split('-').map(Number);
        start.setFullYear(year, month - 1, day);
      } else {
        start.setTime(new Date(0).getTime());
      }
      if (recentEndDate) {
        const [year, month, day] = recentEndDate.split('-').map(Number);
        end.setFullYear(year, month - 1, day + 1);
      } else {
        end.setTime(Date.now() + 86400000);
      }
      if (end <= start) throw new Error('The end date must be the same as or later than the start date.');
    }
    return { start, end };
  };

  const loadRecentAdditions = async () => {
    setGeneratorError('');
    setGeneratorLoading(true);
    try {
      const { start, end } = getRecentDateRange();
      const timeFilters = [
        where('createdAt', '>=', Timestamp.fromDate(start)),
        where('createdAt', '<', Timestamp.fromDate(end)),
      ];
      const [paperSnapshot, departmentSnapshot] = await Promise.all([
        getDocs(query(collection(db, campusPath('papers')), ...timeFilters)),
        getDocs(query(collection(db, campusPath('departments')), ...timeFilters)),
      ]);
      setRecentAdditions(paperSnapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<RecentAddition, 'id'>),
      })));
      setRecentDepartments(departmentSnapshot.docs.map(docSnap => ({
        id: `department:${docSnap.id}`,
        name: String(docSnap.data().name || docSnap.id),
      })));
      setSelectedSourceIds([]);
      setRecentAdditionsLoaded(true);
    } catch (error) {
      console.error('Could not load recent additions for notifications:', error);
      setGeneratorError(userFacingError(error, 'Could not load recent additions.'));
    } finally {
      setGeneratorLoading(false);
    }
  };

  const generateRecentDraft = () => {
    const selectedPapers = recentAdditions.filter(paper =>
      selectedSourceIds.includes(paper.id)
      && paper.isPublished !== false
      && !['draft', 'unpublished', 'pending'].includes((paper.status || '').toLowerCase())
      && !reservedSourceIds.has(paper.id)
    );
    const selectedDepartments = recentDepartments.filter(department =>
      selectedSourceIds.includes(department.id) && !reservedSourceIds.has(department.id)
    );
    if (selectedPapers.length === 0 && selectedDepartments.length === 0) {
      setGeneratorError('Select at least one available paper or newly added department that has not already been announced.');
      return;
    }

    const grouped = new Map<string, { paperIds: Set<string>; courseCodes: Set<string> }>();
    for (const paper of selectedPapers) {
      const departmentIds = paper.departmentIds?.length
        ? paper.departmentIds
        : paper.departmentId ? [paper.departmentId] : [];
      const departmentNames = departmentIds.map(id => {
        const rawName = departments.find(department => department.id === id)?.name || id.replace(/[_-]+/g, ' ');
        return rawName.replace(/\b[\w&]+(?:['’][\w]+)?\b/g, word =>
          word.length > 1 && word === word.toUpperCase()
            ? word
            : word.charAt(0).toLocaleUpperCase() + word.slice(1).toLocaleLowerCase()
        );
      });
      if (departmentNames.length === 0) departmentNames.push('Other departments');
      for (const label of departmentNames) {
        const items = grouped.get(label) || { paperIds: new Set<string>(), courseCodes: new Set<string>() };
        items.paperIds.add(paper.id);
        if (paper.code?.trim()) items.courseCodes.add(paper.code.trim().toUpperCase());
        grouped.set(label, items);
      }
    }
    const departmentGroups = [...grouped.entries()]
      .sort((a, b) => b[1].paperIds.size - a[1].paperIds.size || a[0].localeCompare(b[0]));
    const topGroups = departmentGroups.slice(0, 2).map(([name, group]) => {
      const sampleCodes = [...group.courseCodes].slice(0, 2);
      const courseContext = sampleCodes.length ? `, including ${sampleCodes.join(' and ')}` : '';
      return `${name} (${group.paperIds.size} ${group.paperIds.size === 1 ? 'paper' : 'papers'}${courseContext})`;
    });
    const remainingDepartmentCount = Math.max(0, departmentGroups.length - topGroups.length);
    const departmentContext = topGroups.length
      ? `New papers include ${topGroups.join(' and ')}${remainingDepartmentCount ? ` and ${remainingDepartmentCount} more ${remainingDepartmentCount === 1 ? 'department' : 'departments'}` : ''}.`
      : '';
    const semesterValues = [...new Set(selectedPapers
      .map(paper => normalizePaperSemester(paper.semester))
      .filter(semester => semester !== 'Unknown'))];
    const semesterContext = selectedPapers.every(paper => normalizePaperSemester(paper.semester) !== 'Unknown')
      && semesterValues.length === 1
      ? `${semesterValues[0].toLowerCase()}-semester `
      : '';
    const departmentNames = [...new Map(selectedDepartments.map(item => [
      item.name.trim().toLocaleLowerCase(),
      item.name.replace(/\b[\w&]+(?:['’][\w]+)?\b/g, word =>
        word.length > 1 && word === word.toUpperCase()
          ? word
          : word.charAt(0).toLocaleUpperCase() + word.slice(1).toLocaleLowerCase()
      ),
    ])).values()];
    const departmentSummary = formatDepartmentNames(departmentNames);
    const paperSentence = selectedPapers.length
      ? `${selectedPapers.length} new ${semesterContext}past ${selectedPapers.length === 1 ? 'paper is' : 'papers are'} now available on PaperStack.`
      : '';
    const departmentSentence = departmentNames.length === 1
      ? `${departmentSummary} is now available to students.`
      : departmentNames.length > 1
        ? `New departments are now available to students: ${departmentSummary}.`
      : '';
    const title = selectedPapers.length && departmentNames.length
      ? `${selectedPapers.length} new past paper${selectedPapers.length === 1 ? '' : 's'} and ${departmentNames.length} new department${departmentNames.length === 1 ? '' : 's'}: ${departmentSummary}`
      : selectedPapers.length
        ? `${selectedPapers.length} new past paper${selectedPapers.length === 1 ? '' : 's'} available`
        : departmentNames.length === 1
          ? `New department: ${departmentSummary}`
          : `${departmentNames.length} new departments available`;

    setFormData(prev => ({
      ...prev,
      title,
      body: [paperSentence, departmentContext, departmentSentence].filter(Boolean).join(' '),
      type: 'info',
    }));
    setGeneratedSourceIds([
      ...selectedPapers.map(paper => paper.id),
      ...selectedDepartments.map(department => department.id),
    ]);
    setExtras([]);
    setPreviewConfirmed(false);
    setGeneratorError('');
  };

  const resetForm = () => {
    setFormData({
      title: '',
      body: '',
      type: 'info',
      target: 'global',
      targetId: '',
      targetName: '',
      scheduledDate: ''
    });
    setEditingId(null);
    setShowCreateForm(false);
    setSelectedSourceIds([]);
    setGeneratedSourceIds([]);
    setExtras([]);
    setPreviewConfirmed(false);
  };

  const handleEdit = (n: Notification) => {
    setEditingId(n.id);
    setActiveTab('queue'); // Can only edit queue items usually, or we assume logic
    setFormData({
      title: n.title,
      body: n.body,
      type: n.type,
      target: n.target,
      targetId: n.targetId || '',
      targetName: n.targetName || '',
      scheduledDate: n.scheduledDate ? new Date(n.scheduledDate.seconds * 1000).toISOString().slice(0, 16) : ''
    });
    setShowCreateForm(true);
    setGeneratedSourceIds(n.sourceRecordIds || []);
    setExtras([]);
    setPreviewConfirmed(false);
  };

  const handleDelete = async (id: string, collectionName: 'notifications' | 'admin_notifications_queue') => {
    if (!confirm('Are you sure?')) return;
    try {
      await deleteDoc(doc(db, campusPath(collectionName), id));
    } catch (e) {
      console.error(e);
      toast.error('Could not delete that notification.');
    }
  };

  const retryPushDelivery = async () => {
    if (!retryPushData || isRetryingPush) return;
    setIsRetryingPush(true);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Sign in as an administrator before retrying push delivery.');
      const response = await fetch('/api/send-push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await currentUser.getIdToken()}`,
        },
        body: JSON.stringify(retryPushData),
      });
      if (!response.ok) throw new Error(`Push service returned ${response.status}.`);
      setRetryPushData(null);
      setDeliveryNotice('Push delivery retry was accepted by the service.');
    } catch (error) {
      console.error('Push delivery retry failed:', error);
      setDeliveryNotice('Push delivery retry failed. The in-app notification remains published.');
    } finally {
      setIsRetryingPush(false);
    }
  };

  const {schools}=useSchoolDirectory(true)
  const [extras,setExtras]=useState<string[]>([])
  const additional=schools.filter(s=>s.published&&s.id!==adminSchool)
  const multiple=formData.target==='global'&&!generatedSourceIds.length
  const audience=[adminSchool,...(multiple?additional.filter(s=>extras.includes(s.id)).map(s=>s.id):[])]
  const audienceLabel=audience.map(id=>schools.find(s=>s.id===id)?.name||id).join(', ')
  const handleSubmit = async (action: 'send' | 'draft' | 'schedule') => {
    if(action!=='send'&&audience.length>1){
      toast.error('Send now for multiple schools. Drafts and schedules are for one school at a time.')
      return
    }
    if (!formData.title || !formData.body) {
      toast.error('Title and body are required.');
      return;
    }
    if (formData.target !== 'global' && !formData.targetId) {
      toast.error('Choose who should receive this notification.');
      return;
    }
    if (action === 'send' && !previewConfirmed) {
      setPreviewConfirmed(true);
      return;
    }
    const alreadyReserved = generatedSourceIds.filter(id => reservedSourceIds.has(id));
    if (alreadyReserved.length > 0) {
      setGeneratorError('Some selected additions are already included in another draft or announcement. Reload recent additions and choose a different batch.');
      return;
    }

    setIsSubmitting(true);

    // Resolve Target Name if ID selected
    let targetName = formData.targetName;
    if (formData.target === 'department') {
      targetName = departments.find(d => d.id === formData.targetId)?.name || '';
    } else if (formData.target === 'course') {
      targetName = courses.find(c => c.id === formData.targetId)?.code || '';
    }

    const payload = {
      title: formData.title,
      body: formData.body,
      type: formData.type,
      target: formData.target,
      targetId: formData.targetId,
      targetName,
      sourceRecordIds: generatedSourceIds,
      createdAt: serverTimestamp(),
      status: action === 'send' ? 'sent' : (action === 'schedule' ? 'scheduled' : 'draft'),
      scheduledDate: action === 'schedule' && formData.scheduledDate ? new Date(formData.scheduledDate) : null
    };

    try {
      if (action === 'send') {
        const liveRef = doc(collection(db, campusPath('notifications')));
        const batch = writeBatch(db);
        batch.set(liveRef, payload);
        for(const id of audience.slice(1))batch.set(doc(db,schoolPath(id,'notifications'),liveRef.id),payload);
        if (editingId) {
          batch.delete(doc(db, campusPath('admin_notifications_queue'), editingId));
        }
        await batch.commit();

        // --- PUSH NOTIFICATION DISPATCH ---
        try {
          let usersQuery: any = collection(db, 'users');
          if (formData.target === 'department' && formData.targetId) {
            usersQuery = query(collection(db, 'users'), where('departmentId', '==', formData.targetId));
          }

          const snap = await getDocs(usersQuery);
          const tokens: string[] = [];

          snap.forEach(docSnap => {
              if (!audience.includes(schoolOfProfile(docSnap.data()))) return;
            const data = docSnap.data() as { fcmTokens?: string[]; notificationSettings?: { pushEnabled?: boolean } };
            if (data.notificationSettings?.pushEnabled === false) return;

            const userTokens = data.fcmTokens;
            if (Array.isArray(userTokens)) {
              tokens.push(...userTokens);
            }
          });

          if (tokens.length > 0) {
            const uniqueTokens = [...new Set(tokens)];
            const pushData = {
              title: formData.title,
              body: formData.body,
              tokens: uniqueTokens,
              data: { target: formData.target, targetId: formData.targetId },
            };
            setRetryPushData(pushData);
            const currentUser = auth.currentUser;
            if (!currentUser) throw new Error('Sign in as an administrator before sending push notifications.');
            const response = await fetch('/api/send-push', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${await currentUser.getIdToken()}`,
              },
              body: JSON.stringify(pushData)
            });
            if (!response.ok) throw new Error(`Push service returned ${response.status}.`);
            setRetryPushData(null);
            setDeliveryNotice(`Notification published and push delivery requested for ${uniqueTokens.length} device${uniqueTokens.length === 1 ? '' : 's'}.`);
          } else {
            setDeliveryNotice('Notification published. No eligible push devices were found; it remains available in the in-app notification feed.');
          }
        } catch (pushErr) {
          console.error('Error orchestrating push notification batch:', pushErr);
          setDeliveryNotice('Notification was published in-app, but push delivery failed. You can retry delivery without republishing.');
        }
        // --- END PUSH NOTIFICATION DISPATCH ---

      } else {
        // Write to queue
        if (editingId) {
          await updateDoc(doc(db, campusPath('admin_notifications_queue'), editingId), payload);
        } else {
          await addDoc(collection(db, campusPath('admin_notifications_queue')), payload);
        }
      }
      if (action !== 'send') setDeliveryNotice('');
      resetForm();
    } catch (e) {
      console.error(e);
      toast.error('Could not save that notification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen p-4 lg:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-semibold text-[#E5E5E5] mb-2">Notifications Manager</h1>
          <p className="text-sm text-[#AAA]">Broadcast updates to your students</p>
        </div>
        <button
          onClick={() => { resetForm(); setShowCreateForm(true); }}
          className="h-11 px-6 bg-[#4F46E5] text-white rounded-xl font-medium hover:bg-[#4338CA] transition-colors flex items-center gap-2 shadow-lg shadow-indigo-500/20"
        >
          <Plus className="w-5 h-5" strokeWidth={2} />
          <span>New Notification</span>
        </button>
      </div>

      {deliveryNotice && (
        <div className="mb-5 rounded-xl border border-sky-500/20 bg-sky-500/10 px-4 py-3 text-sm text-sky-100">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{deliveryNotice}</span>
            {retryPushData && (
              <button type="button" onClick={() => void retryPushDelivery()} disabled={isRetryingPush} className="rounded-lg border border-sky-300/30 px-3 py-1.5 text-xs font-semibold hover:bg-sky-300/10 disabled:opacity-50">
                {isRetryingPush ? 'Retrying…' : 'Retry push delivery'}
              </button>
            )}
            {notificationError && (
              <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {notificationError}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-[#1A1A1F] p-1 rounded-xl w-fit mb-6 border border-[#2A2A2F]">
        <button
          onClick={() => setActiveTab('live')}
          className={`px-6 py-2.5 rounded-lg text-sm font-medium transition-all ${activeTab === 'live'
            ? 'bg-[#2A2A2F] text-white shadow-sm'
            : 'text-[#AAA] hover:text-[#E5E5E5]'
            }`}
        >
          Active ({liveNotifications.length})
        </button>
        <button
          onClick={() => setActiveTab('queue')}
          className={`px-6 py-2.5 rounded-lg text-sm font-medium transition-all ${activeTab === 'queue'
            ? 'bg-[#2A2A2F] text-white shadow-sm'
            : 'text-[#AAA] hover:text-[#E5E5E5]'
            }`}
        >
          Queue ({queueNotifications.length})
        </button>
      </div>

      {/* Content List */}
      <div className="space-y-3">
        {(activeTab === 'live' ? liveNotifications : queueNotifications).map((n) => (
          <motion.div
            key={n.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-[#1A1A1F] border border-[#2A2A2F] p-5 rounded-xl hover:border-[#3A3A3F] transition-colors group"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <span className={`px-2.5 py-1 rounded-md text-xs font-medium uppercase tracking-wide
                    ${n.type === 'alert' ? 'bg-red-500/10 text-red-500' :
                      n.type === 'success' ? 'bg-green-500/10 text-green-500' :
                        n.type === 'warning' ? 'bg-amber-500/10 text-amber-500' :
                          'bg-blue-500/10 text-blue-500'
                    }`}
                  >
                    {n.type}
                  </span>
                  <span className="text-[#666] text-xs px-2 border-l border-[#333]">
                    {n.target === 'global' ? 'All students in this school' : (n.targetName || (n.target === 'department' ? n.targetId : (n.target === 'user' ? 'Exam Reminder' : 'Direct')))}
                  </span>
                  {n.status === 'scheduled' && (
                    <span className="text-amber-500 text-xs flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {n.scheduledDate?.toDate().toLocaleString()}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-medium text-[#E5E5E5] mb-1">{n.title}</h3>
                <p className="text-[#AAA] text-sm leading-relaxed">{n.body}</p>
              </div>

              <div className="flex items-center gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
                {activeTab === 'queue' && (
                  <button
                    onClick={() => handleEdit(n)}
                    className="p-2 text-[#AAA] hover:text-white hover:bg-[#333] rounded-lg transition-colors"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => handleDelete(n.id, activeTab === 'live' ? 'notifications' : 'admin_notifications_queue')}
                  className="p-2 text-[#AAA] hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        ))}

        {(activeTab === 'live' ? liveNotifications : queueNotifications).length === 0 && (
          <div className="text-center py-12 text-[#666]">
            No {activeTab} notifications found.
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      <AnimatePresence>
        {showCreateForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowCreateForm(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-2xl bg-[#1A1A1F] border border-[#2A2A2F] rounded-2xl shadow-2xl flex flex-col max-h-[90vh]"
            >
              <div className="px-6 py-4 border-b border-[#2A2A2F] flex items-center justify-between flex-shrink-0">
                <h2 className="text-lg font-semibold text-[#E5E5E5]">{editingId ? 'Edit Notification' : 'New Notification'}</h2>
                <button onClick={() => setShowCreateForm(false)} className="text-[#666] hover:text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-6 overflow-y-auto flex-1">
                <div>
                  <label className="block text-sm font-medium text-[#AAA] mb-2">Title</label>
                  <input
                    value={formData.title}
                    onChange={e => { setFormData({ ...formData, title: e.target.value }); setPreviewConfirmed(false); }}
                    placeholder="Brief headline..."
                    className="w-full bg-[#0F1115] border border-[#333] rounded-xl px-4 py-3 text-[#E5E5E5] focus:border-[#4F46E5] outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#AAA] mb-2">Message</label>
                  <textarea
                    value={formData.body}
                    onChange={e => { setFormData({ ...formData, body: e.target.value }); setPreviewConfirmed(false); }}
                    placeholder="Detailed update..."
                    rows={4}
                    className="w-full bg-[#0F1115] border border-[#333] rounded-xl px-4 py-3 text-[#E5E5E5] focus:border-[#4F46E5] outline-none transition-colors resize-none"
                  />
                </div>

                <section className="rounded-xl border border-[#333] bg-[#111116] p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-[#E5E5E5]">Draft from recent additions</h3>
                      <p className="mt-1 text-xs text-[#888]">Only published papers and departments already visible to students can be included.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void loadRecentAdditions()}
                      disabled={generatorLoading}
                      className="rounded-lg border border-[#444] px-3 py-2 text-xs font-medium text-[#DDD] hover:border-[#4F46E5] disabled:opacity-50"
                    >
                      {generatorLoading ? 'Loading…' : 'Load additions'}
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <select
                      value={recentFilter}
                      onChange={e => {
                        setRecentFilter(e.target.value as typeof recentFilter);
                        setRecentAdditionsLoaded(false);
                        setRecentAdditions([]);
                        setRecentDepartments([]);
                        setSelectedSourceIds([]);
                      }}
                      className="rounded-lg border border-[#333] bg-[#0F1115] px-3 py-2 text-xs text-[#DDD]"
                    >
                      <option value="today">Today</option>
                      <option value="yesterday">Yesterday</option>
                      <option value="week">This week</option>
                      <option value="month">This month</option>
                      <option value="custom">Custom range</option>
                    </select>
                    {recentFilter === 'custom' && (
                      <>
                        <label className="text-xs text-[#888]">From <input type="date" value={recentStartDate} onChange={e => { setRecentStartDate(e.target.value); setRecentAdditionsLoaded(false); setRecentAdditions([]); setRecentDepartments([]); setSelectedSourceIds([]); }} className="ml-1 rounded-lg border border-[#333] bg-[#0F1115] px-2 py-1.5 text-[#DDD] [color-scheme:dark]" /></label>
                        <label className="text-xs text-[#888]">To <input type="date" value={recentEndDate} onChange={e => { setRecentEndDate(e.target.value); setRecentAdditionsLoaded(false); setRecentAdditions([]); setRecentDepartments([]); setSelectedSourceIds([]); }} className="ml-1 rounded-lg border border-[#333] bg-[#0F1115] px-2 py-1.5 text-[#DDD] [color-scheme:dark]" /></label>
                      </>
                    )}
                  </div>
                  {generatorError && <p className="mt-3 text-xs text-red-300">{generatorError}</p>}
                  {(recentAdditionsLoaded || recentAdditions.length > 0 || recentDepartments.length > 0) && (
                    <div className="mt-3 max-h-52 space-y-1 overflow-y-auto rounded-lg border border-[#29292F] p-2">
                      {eligibleSourceIds.length > 0 && (
                        <label className="sticky top-0 flex cursor-pointer items-center gap-2 rounded-md border-b border-[#333] bg-[#111116] px-2 py-2 text-xs font-semibold text-[#E5E5E5]">
                          <input
                            ref={selectAllPapersRef}
                            type="checkbox"
                            checked={areAllEligibleSelected}
                            aria-label="Select all available papers and departments"
                            onChange={e => setSelectedSourceIds(prev => {
                              const eligible = new Set(eligibleSourceIds);
                              return e.target.checked
                                ? [...new Set([...prev, ...eligibleSourceIds])]
                                : prev.filter(id => !eligible.has(id));
                            })}
                          />
                          Select all available ({eligibleSourceIds.length}) · {selectedEligibleCount} selected
                        </label>
                      )}
                      {recentAdditions.map(paper => {
                        const available = paper.isPublished !== false && !['draft', 'unpublished', 'pending'].includes((paper.status || '').toLowerCase());
                        const unavailable = !available || reservedSourceIds.has(paper.id);
                        const departmentIds = paper.departmentIds?.length ? paper.departmentIds : paper.departmentId ? [paper.departmentId] : [];
                        const departmentNames = departmentIds.map(id => departments.find(item => item.id === id)?.name || id).join(', ');
                        return (
                          <label key={paper.id} className={`flex gap-2 rounded-md px-2 py-1.5 text-xs ${unavailable ? 'text-[#666]' : 'text-[#CCC] hover:bg-[#202027]'}`}>
                            <input
                              type="checkbox"
                              checked={selectedSourceIds.includes(paper.id)}
                              disabled={unavailable}
                              onChange={e => setSelectedSourceIds(prev => e.target.checked ? [...prev, paper.id] : prev.filter(id => id !== paper.id))}
                            />
                            <span>{paper.code || 'Course'} — {paper.title || 'Past paper'} · {departmentNames || 'Department not recorded'} · {available ? 'Available' : 'Unpublished'}{reservedSourceIds.has(paper.id) ? ' · Already announced' : ''}</span>
                          </label>
                        );
                      })}
                      {recentDepartments.map(department => (
                        <label key={department.id} className={`flex gap-2 rounded-md px-2 py-1.5 text-xs ${reservedSourceIds.has(department.id) ? 'text-[#666]' : 'text-[#CCC] hover:bg-[#202027]'}`}>
                          <input
                            type="checkbox"
                            checked={selectedSourceIds.includes(department.id)}
                            disabled={reservedSourceIds.has(department.id)}
                            onChange={e => setSelectedSourceIds(prev => e.target.checked ? [...prev, department.id] : prev.filter(id => id !== department.id))}
                          />
                          <span>{department.name} · Department available to students{reservedSourceIds.has(department.id) ? ' · Already announced' : ''}</span>
                        </label>
                      ))}
                      {recentAdditionsLoaded && recentAdditions.length === 0 && recentDepartments.length === 0 && <p className="p-2 text-xs text-[#777]">No records found for this date range.</p>}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={generateRecentDraft}
                    className="mt-3 rounded-lg bg-[#2A2A2F] px-3 py-2 text-xs font-semibold text-[#DDD] hover:bg-[#333]"
                  >
                    Generate editable draft
                  </button>
                </section>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-[#AAA] mb-2">Type</label>
                    <div className="flex gap-2">
                      {['info', 'warning', 'alert'].map((t) => (
                        <button
                          key={t}
                          onClick={() => { setFormData({ ...formData, type: t as any }); setPreviewConfirmed(false); }}
                          className={`flex-1 py-2 rounded-lg text-xs font-medium uppercase border ${formData.type === t
                            ? 'border-[#4F46E5] bg-[#4F46E5]/10 text-[#4F46E5]'
                            : 'border-[#333] text-[#666] hover:border-[#666]'
                            }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#AAA] mb-2">Target</label>
                    <select
                      value={formData.target}
                      onChange={e => { setFormData({ ...formData, target: e.target.value as any, targetId: '' }); setExtras([]); setPreviewConfirmed(false); }}
                      className="w-full bg-[#0F1115] border border-[#333] rounded-xl px-4 py-2.5 text-[#E5E5E5] focus:border-[#4F46E5] outline-none"
                    >
                      <option value="global">All students in this school</option>
                      <option value="department">Specific Department</option>
                    </select>
                  </div>
                </div>

                {multiple && additional.length>0 && <fieldset className="space-y-2 text-sm">
                  <legend>Also send to other published schools</legend>
                  <p>Send now only. The current school is included.</p>
                  <button type="button" className="underline" onClick={()=>{setExtras(extras.length?[]:additional.map(s=>s.id));setPreviewConfirmed(false)}}>{extras.length?'Clear additional schools':'Include all published schools'}</button>
                  {additional.map(s=><label key={s.id} className="flex gap-2"><input type="checkbox" checked={extras.includes(s.id)} onChange={e=>{setExtras(e.target.checked?[...extras,s.id]:extras.filter(id=>id!==s.id));setPreviewConfirmed(false)}}/>{s.name}</label>)}
                </fieldset>}
                {/* Dynamic Target ID Selection */}
                {formData.target === 'department' && (
                  <div>
                    <label className="block text-sm font-medium text-[#AAA] mb-2">Select Department</label>
                    <select
                      value={formData.targetId}
                      onChange={e => { setFormData({ ...formData, targetId: e.target.value }); setPreviewConfirmed(false); }}
                      className="w-full bg-[#0F1115] border border-[#333] rounded-xl px-4 py-3 text-[#E5E5E5] focus:border-[#4F46E5] outline-none"
                    >
                      <option value="">Choose...</option>
                      {departments.map(d => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                <section className="rounded-xl border border-[#333] bg-[#111116] p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#888]">
                    <Eye className="h-4 w-4" /> Preview
                  </div>
                  <h3 className="text-base font-semibold text-[#E5E5E5]">{formData.title || 'Notification title preview'}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-[#AAA]">{formData.body || 'Notification message preview'}</p>
                  <p className="mt-3 text-xs text-[#777]">
                    Audience: {formData.target === 'global' ? audienceLabel : departments.find(d => d.id === formData.targetId)?.name || 'Select a department'}
                  </p>
                  {previewConfirmed && <p className="mt-2 text-xs font-semibold text-amber-300">Preview reviewed. Click “Confirm Send Now” to broadcast.</p>}
                </section>

                {/* Schedule Integration */}
                <div>
                  <label className="block text-sm font-medium text-[#AAA] mb-2">Schedule (Optional)</label>
                  <input
                    type="datetime-local"
                    value={formData.scheduledDate}
                    onChange={e => { setFormData({ ...formData, scheduledDate: e.target.value }); setPreviewConfirmed(false); }}
                    className="w-full bg-[#0F1115] border border-[#333] rounded-xl px-4 py-3 text-[#E5E5E5] focus:border-[#4F46E5] outline-none [color-scheme:dark]"
                  />
                  <p className="text-xs text-[#666] mt-2">Leave blank to send immediately or save as draft.</p>
                </div>
              </div>

              <div className="bg-[#15151A] px-6 py-4 flex gap-3 justify-end border-t border-[#2A2A2F] flex-shrink-0">
                {/* Logic: 
                    If scheduledDate set -> "Schedule"
                    Else -> "Send Now" or "Save Draft"
                */}
                <button
                  onClick={() => handleSubmit('draft')}
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl border border-[#333] text-[#AAA] font-medium hover:text-white hover:border-[#666] transition-colors"
                >
                  Save Draft
                </button>

                {formData.scheduledDate ? (
                  <button
                    onClick={() => handleSubmit('schedule')}
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-[#F59E0B] text-black font-semibold hover:bg-[#D97706] transition-colors flex items-center gap-2"
                  >
                    {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
                    Schedule
                  </button>
                ) : (
                  <button
                    onClick={() => handleSubmit('send')}
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-[#4F46E5] text-white font-semibold hover:bg-[#4338CA] transition-colors flex items-center gap-2"
                  >
                    {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    {previewConfirmed ? 'Confirm Send Now' : 'Review Preview'}
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
