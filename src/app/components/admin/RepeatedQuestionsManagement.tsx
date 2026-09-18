import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Trash2, HelpCircle, Save, Loader2, AlertCircle, CheckCircle, BookOpen, Pencil, X } from 'lucide-react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useDepartments, RepeatedQuestionsData, RepeatedQuestion } from '@/hooks/useData';

const EMPTY_ITEM: RepeatedQuestion = {
    courseCode: '',
    questions: '',
    updatedAt: null,
};

function serializeItem(item: RepeatedQuestion) {
    const payload: Record<string, unknown> = {
        courseCode: (item.courseCode || '').trim(),
        questions: (item.questions || '').trim(),
        updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : (item.updatedAt || new Date().toISOString()),
    };
    if (item.courseId) payload.courseId = item.courseId;
    return payload;
}

export function RepeatedQuestionsManagement() {
    const { departments } = useDepartments();
    const [selectedDeptId, setSelectedDeptId] = useState<string>('');
    const [data, setData] = useState<RepeatedQuestionsData | null>(null);
    const [loading, setLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
    const [newItem, setNewItem] = useState<RepeatedQuestion>(EMPTY_ITEM);
    const [editingIndex, setEditingIndex] = useState<number | null>(null);

    useEffect(() => {
        if (!selectedDeptId) {
            setData(null);
            setEditingIndex(null);
            setNewItem(EMPTY_ITEM);
            return;
        }

        setLoading(true);
        const unsub = onSnapshot(doc(db, 'repeated_questions', selectedDeptId), (snap) => {
            if (snap.exists()) {
                setData(snap.data() as RepeatedQuestionsData);
            } else {
                setData({ departmentId: selectedDeptId, items: [] });
            }
            setLoading(false);
        }, (err) => {
            console.error('Error fetching repeated questions:', err);
            setLoading(false);
        });

        return () => unsub();
    }, [selectedDeptId]);

    const canSubmit = Boolean(newItem.courseCode.trim() && newItem.questions.trim());

    const resetForm = () => {
        setNewItem(EMPTY_ITEM);
        setEditingIndex(null);
    };

    const handleSubmitItem = () => {
        if (!canSubmit || !data) return;

        const item: RepeatedQuestion = {
            courseCode: newItem.courseCode.trim().toUpperCase(),
            questions: newItem.questions.trim(),
            updatedAt: new Date(),
            ...(newItem.courseId ? { courseId: newItem.courseId } : {}),
        };

        const items = [...data.items];
        if (editingIndex !== null) {
            items[editingIndex] = item;
        } else {
            items.unshift(item);
        }

        setData({ ...data, items });
        setMessage({
            type: 'success',
            text: editingIndex !== null
                ? `${item.courseCode} updated. Publish to save.`
                : `${item.courseCode} added. Publish to save.`,
        });
        resetForm();
        setTimeout(() => setMessage(null), 4000);
    };

    const handleEditItem = (index: number) => {
        const item = data?.items[index];
        if (!item) return;
        setNewItem({
            courseCode: item.courseCode || '',
            questions: item.questions || '',
            updatedAt: item.updatedAt || null,
            ...(item.courseId ? { courseId: item.courseId } : {}),
        });
        setEditingIndex(index);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleRemoveItem = (index: number) => {
        if (!data) return;
        if (editingIndex === index) resetForm();
        else if (editingIndex !== null && editingIndex > index) setEditingIndex(editingIndex - 1);
        setData({ ...data, items: data.items.filter((_, i) => i !== index) });
    };

    const handleSave = async () => {
        if (!selectedDeptId || !data) return;
        setIsSaving(true);
        setMessage(null);
        try {
            await setDoc(doc(db, 'repeated_questions', selectedDeptId), {
                departmentId: selectedDeptId,
                items: data.items.map(serializeItem),
            });
            setMessage({ type: 'success', text: 'Questions published successfully!' });
            setTimeout(() => setMessage(null), 3000);
        } catch (error: any) {
            console.error('Error saving questions:', error);
            setMessage({
                type: 'error',
                text: error?.code === 'permission-denied'
                    ? 'Could not publish. Sign in again as admin and retry.'
                    : 'Could not publish questions. Check the fields and try again.',
            });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="p-4 lg:p-8 max-w-7xl mx-auto space-y-8 pb-32">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-card border border-border p-8 rounded-[2.5rem] shadow-sm relative overflow-hidden">
                <div className="relative z-10">
                    <h1 className="text-3xl font-black text-foreground tracking-tight mb-1">Question Curator</h1>
                    <p className="text-secondary text-xs font-bold uppercase tracking-widest opacity-60">Questions that keep coming back, by department</p>
                </div>
                {data && (
                    <button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="h-14 px-8 bg-primary text-primary-foreground rounded-2xl font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-primary/90 transition-all disabled:opacity-50 shadow-lg shadow-primary/10"
                    >
                        {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                        Publish Changes
                    </button>
                )}
            </div>

            <div className="bg-card border border-border rounded-[2rem] p-8 shadow-sm">
                <div className="flex items-center gap-3 mb-6">
                    <BookOpen className="w-5 h-5 text-secondary opacity-60" />
                    <label className="text-[11px] font-bold text-secondary uppercase tracking-widest">Select Department</label>
                </div>
                <select
                    value={selectedDeptId}
                    onChange={(e) => setSelectedDeptId(e.target.value)}
                    className="w-full h-14 px-6 bg-muted/40 border-2 border-transparent focus:border-primary/40 rounded-xl text-foreground font-bold outline-none transition-all appearance-none cursor-pointer text-sm"
                >
                    <option value="">-- Choose a Department --</option>
                    {departments.map((dept) => (
                        <option key={dept.id} value={dept.id}>{dept.name}</option>
                    ))}
                </select>
            </div>

            <AnimatePresence mode="wait">
                {!selectedDeptId ? (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="py-32 text-center bg-muted/5 rounded-[3rem] border-2 border-dashed border-border/30"
                    >
                        <HelpCircle className="w-16 h-16 text-secondary/10 mx-auto mb-6" />
                        <h2 className="text-xl font-bold text-secondary/40 uppercase tracking-widest">Pick a department</h2>
                        <p className="text-secondary/30 text-[11px] font-bold uppercase tracking-widest mt-2">Then add the questions that keep repeating</p>
                    </motion.div>
                ) : loading ? (
                    <div className="flex flex-col items-center justify-center py-40 space-y-4">
                        <Loader2 className="w-10 h-10 text-primary animate-spin" />
                        <span className="text-[11px] font-bold text-secondary uppercase tracking-widest opacity-60">Loading...</span>
                    </div>
                ) : (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="space-y-8"
                    >
                        {message && (
                            <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                className={`p-4 rounded-2xl border flex items-center gap-3 ${message.type === 'success' ? 'bg-green-500/5 border-green-500/10 text-green-600' : 'bg-red-500/5 border-red-500/10 text-red-600'}`}
                            >
                                {message.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                                <span className="font-bold text-xs uppercase tracking-tight">{message.text}</span>
                            </motion.div>
                        )}

                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-10">
                            <div className="xl:col-span-4 bg-card border border-border rounded-[2.5rem] p-8 shadow-sm">
                                <h3 className="text-xs font-black text-foreground uppercase tracking-widest mb-8 flex items-center gap-2">
                                    {editingIndex !== null ? <Pencil className="w-4 h-4 text-primary" /> : <Plus className="w-4 h-4 text-primary" />}
                                    {editingIndex !== null ? 'Edit questions' : 'Add questions'}
                                </h3>
                                <div className="space-y-6">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-secondary uppercase tracking-widest ml-1">Course Code</label>
                                        <input
                                            placeholder="GNS 101"
                                            value={newItem.courseCode}
                                            onChange={(e) => setNewItem({ ...newItem, courseCode: e.target.value.toUpperCase() })}
                                            className="w-full h-12 px-5 bg-muted/30 border border-border focus:border-primary/40 rounded-xl text-sm font-bold outline-none transition-all"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-bold text-secondary uppercase tracking-widest ml-1">Questions that keep coming back</label>
                                        <textarea
                                            placeholder="List the questions or topics that show up year after year..."
                                            rows={5}
                                            value={newItem.questions}
                                            onChange={(e) => setNewItem({ ...newItem, questions: e.target.value })}
                                            className="w-full p-5 bg-muted/30 border border-border focus:border-primary/40 rounded-xl text-sm font-medium outline-none transition-all resize-none"
                                        />
                                    </div>
                                    <button
                                        onClick={handleSubmitItem}
                                        disabled={!canSubmit}
                                        className={`w-full h-14 rounded-xl font-bold text-[11px] uppercase tracking-widest flex items-center justify-center gap-2 transition-all ${
                                            canSubmit
                                                ? 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/15'
                                                : 'bg-muted text-secondary/50 cursor-not-allowed'
                                        }`}
                                    >
                                        {editingIndex !== null ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                                        {editingIndex !== null ? 'Save changes' : 'Add to list'}
                                    </button>
                                    {editingIndex !== null && (
                                        <button
                                            type="button"
                                            onClick={resetForm}
                                            className="w-full h-11 rounded-xl border border-border text-secondary font-bold text-[11px] uppercase tracking-widest flex items-center justify-center gap-2 hover:text-foreground"
                                        >
                                            <X className="w-4 h-4" />
                                            Cancel edit
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="xl:col-span-8 space-y-6">
                                <div className="flex items-center justify-between px-4">
                                    <h3 className="text-[11px] font-bold text-secondary uppercase tracking-widest opacity-60">Saved for this department</h3>
                                    <div className="text-[10px] font-bold text-primary bg-primary/5 border border-primary/10 px-4 py-1 rounded-full uppercase tracking-widest">
                                        {data?.items.length || 0} Total
                                    </div>
                                </div>

                                <div className="space-y-4 max-h-[800px] overflow-y-auto pr-2 custom-scrollbar">
                                    {data?.items.length === 0 ? (
                                        <div className="py-20 text-center bg-muted/5 rounded-[2.5rem] border border-dashed border-border">
                                            <p className="text-secondary/40 font-bold uppercase tracking-widest text-xs">Nothing added yet</p>
                                        </div>
                                    ) : (
                                        data?.items.map((item, idx) => (
                                            <motion.div
                                                layout
                                                key={`${item.courseCode}-${idx}`}
                                                className={`bg-card border rounded-2xl p-6 group transition-all ${
                                                    editingIndex === idx ? 'border-primary ring-1 ring-primary/20' : 'border-border hover:border-primary/20'
                                                }`}
                                            >
                                                <div className="flex items-start justify-between mb-4 gap-3">
                                                    <div className="flex items-center gap-4 min-w-0">
                                                        <div className="w-12 h-12 rounded-xl bg-primary/5 flex items-center justify-center flex-shrink-0">
                                                            <HelpCircle className="w-6 h-6 text-primary" />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="font-black text-foreground text-xl tracking-tight uppercase leading-tight">{item.courseCode}</div>
                                                            <div className="text-[10px] font-bold text-secondary uppercase tracking-widest">Repeats often</div>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2 flex-shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleEditItem(idx)}
                                                            className="h-10 px-3 flex items-center gap-2 text-foreground bg-muted hover:bg-primary/10 hover:text-primary rounded-xl transition-all text-[11px] font-bold uppercase tracking-widest"
                                                        >
                                                            <Pencil className="w-4 h-4" />
                                                            Edit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleRemoveItem(idx)}
                                                            className="h-10 px-3 flex items-center gap-2 text-red-600 bg-red-500/10 hover:bg-red-500/20 rounded-xl transition-all text-[11px] font-bold uppercase tracking-widest"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                            Delete
                                                        </button>
                                                    </div>
                                                </div>
                                                <div className="bg-muted/30 p-5 rounded-xl">
                                                    <p className="text-sm font-medium text-secondary whitespace-pre-wrap leading-relaxed">{item.questions}</p>
                                                </div>
                                            </motion.div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
