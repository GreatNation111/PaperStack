import {SchoolOverrides} from './SchoolOverrides';
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Settings, Loader2, Save, Calendar, Crown } from 'lucide-react';
import { postAdminAct } from '@/lib/adminApi';
import { AdminAccessPanel } from './AdminAccessPanel';
import { DEFAULT_PRICING_CONFIG, GlobalConfig, PricingConfig, useGlobalConfig, usePricingConfig, validatePricingDraft } from '@/hooks/useData';
import { NairaAmount, NairaSymbol } from '@/app/components/NairaSymbol';
import { PAYSTACK_FLAT_FEE_FROM, type PlanId, type ProPlan } from '@/lib/pricingPlans';
import { getAcademicYearOptions } from '@/utils/academicYear';
import { toast } from '@/lib/toast';

function semesterKey(value?: string): '1st' | '2nd' | '' {
  if (value === '1st' || value === 'First') return '1st';
  if (value === '2nd' || value === 'Second') return '2nd';
  return '';
}

export function AdminSettings() {
  const { config, loading } = useGlobalConfig();
  const [isSaving, setIsSaving] = useState(false);
  const [configSaveSuccess, setConfigSaveSuccess] = useState(false);
  const [pricingSaveSuccess, setPricingSaveSuccess] = useState(false);
  const { pricingConfig, loading: pricingLoading } = usePricingConfig();
  const [localPricingConfig, setLocalPricingConfig] = useState<PricingConfig>(DEFAULT_PRICING_CONFIG);
  const [localConfig, setLocalConfig] = useState<GlobalConfig | null>(null);

  useEffect(() => {
    if (config && !loading) {
      setLocalConfig(config);
    }
  }, [config, loading]);

  useEffect(() => {
    if (!pricingLoading && pricingConfig) {
      setLocalPricingConfig(pricingConfig);
    }
  }, [pricingConfig, pricingLoading]);

  const handleUpdateConfig = async (updates: Partial<GlobalConfig>) => {
    if (!localConfig) return;

    setIsSaving(true);
    setConfigSaveSuccess(false);
    try {
      const newConfig = { ...localConfig, ...updates };
      await postAdminAct('settings', {
        scope: 'global',
        patch: {
          maintenanceMode: newConfig.maintenanceMode,
          platformName: newConfig.platformName,
          currentSession: newConfig.currentSession,
          currentSemester: newConfig.currentSemester,
        },
      });
      setLocalConfig(newConfig);
      setConfigSaveSuccess(true);
      setTimeout(() => setConfigSaveSuccess(false), 3000);
    } catch (error) {
      console.error("Error updating config:", error);
      toast.error('Could not save settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const updatePlan = (planId: PlanId, patch: Partial<ProPlan>) => {
    setLocalPricingConfig((current) => ({
      ...current,
      plans: current.plans.map((plan) => plan.id === planId ? { ...plan, ...patch } : plan),
    }));
  };

  const handleSavePrice = async () => {
    const problem = validatePricingDraft(localPricingConfig);
    if (problem) {
      toast.error(problem);
      return;
    }

    setIsSaving(true);
    setPricingSaveSuccess(false);
    try {
      await postAdminAct('settings', {
        scope: 'pricing',
        pricing: {
          ...localPricingConfig,
          title: localPricingConfig.title.trim() || DEFAULT_PRICING_CONFIG.title,
          description: localPricingConfig.description.trim() || DEFAULT_PRICING_CONFIG.description,
        },
      });
      setPricingSaveSuccess(true);
      setTimeout(() => setPricingSaveSuccess(false), 3000);
    } catch (error) {
      console.error('Error updating pricing config:', error);
      toast.error('Could not save the Pro plans.');
    } finally {
      setIsSaving(false);
    }
  };

  if (loading || pricingLoading || !localConfig) {
    return (
      <div className="p-8 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-12 space-y-12 w-full max-w-7xl mx-auto">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8 pb-8 border-b border-border">
        <div>
          <div className="flex items-center gap-4 mb-2">
            <Settings className="w-8 h-8 text-primary" strokeWidth={2} />
            <h1 className="text-3xl font-black text-foreground tracking-tight">System Settings</h1>
          </div>
          <p className="text-secondary text-[11px] font-bold uppercase tracking-widest opacity-60">Global Application Configuration</p>
        </div>

        <div className="flex items-center gap-4">
          {configSaveSuccess && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="px-4 py-2 bg-green-500/10 border border-green-500/20 rounded-xl flex items-center gap-2 text-green-500 text-xs font-bold"
            >
              <Save className="w-3.5 h-3.5" />
              Settings Saved
            </motion.div>
          )}
          <div className="px-4 py-2 bg-muted/30 border border-border rounded-xl text-[11px] font-bold text-secondary uppercase tracking-widest">
            Admin Access Verified
          </div>
        </div>
      </div>

      <AdminAccessPanel />

      <SchoolOverrides pricing={pricingConfig || DEFAULT_PRICING_CONFIG} global={config}/>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        <div className="lg:col-span-1 space-y-8">
          <div className="flex items-center gap-2 text-secondary opacity-60">
            <h2 className="text-[11px] font-black uppercase tracking-widest">Platform Controls</h2>
          </div>

          <div className="bg-card border border-border rounded-[2rem] p-8 space-y-8 shadow-sm">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-foreground uppercase tracking-wider">Maintenance Mode</h3>
                <div className={`w-2.5 h-2.5 rounded-full ${localConfig.maintenanceMode ? 'bg-amber-500' : 'bg-green-500'}`} />
              </div>
              <p className="text-xs text-secondary font-medium leading-relaxed opacity-80">
                Turn on to block public access while performing updates.
              </p>
              <button
                onClick={() => handleUpdateConfig({ maintenanceMode: !localConfig.maintenanceMode })}
                disabled={isSaving}
                className={`w-full h-12 rounded-xl font-bold text-xs transition-all ${localConfig.maintenanceMode
                  ? 'bg-amber-500 text-black hover:bg-amber-400'
                  : 'bg-muted text-secondary hover:bg-border'
                  } disabled:opacity-50`}
              >
                {localConfig.maintenanceMode ? 'Disable Maintenance' : 'Enable Maintenance'}
              </button>
            </div>

            <div className="h-px bg-border" />

            <div className="space-y-4">
              <label className="text-[11px] font-bold text-secondary uppercase tracking-widest block">App Name</label>
              <input
                type="text"
                value={localConfig.platformName}
                onChange={(e) => setLocalConfig({ ...localConfig, platformName: e.target.value })}
                onBlur={() => handleUpdateConfig({ platformName: localConfig.platformName })}
                className="w-full bg-muted/40 border border-border rounded-xl h-12 px-5 font-bold text-foreground outline-none focus:border-primary/40 transition-all text-sm"
                placeholder="PaperStack"
              />
            </div>
          </div>

          <div className="bg-card border border-border rounded-[2rem] p-8 space-y-6 shadow-sm">
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-indigo-500" />
              <h3 className="text-sm font-black text-foreground uppercase tracking-wider">Academic Logic</h3>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-bold text-secondary uppercase tracking-widest block mb-2">Current Session</label>
                <select
                  value={localConfig.currentSession}
                  onChange={(e) => {
                    const newSession = e.target.value;
                    setLocalConfig({ ...localConfig, currentSession: newSession });
                    handleUpdateConfig({ currentSession: newSession });
                  }}
                  className="w-full bg-muted/40 border border-border rounded-xl h-11 px-4 font-bold text-foreground focus:border-indigo-500/40 outline-none text-sm appearance-none"
                >
                  {getAcademicYearOptions().map(option => (
                    <option key={option.key} value={option.label}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-secondary uppercase tracking-widest block mb-2">Current Semester</label>
                <div className="flex bg-muted/40 border border-border p-1 rounded-xl">
                  {(['1st', '2nd'] as const).map(sem => {
                    const selected = semesterKey(localConfig.currentSemester) === sem;
                    return (
                    <button
                      key={sem}
                      onClick={() => handleUpdateConfig({ currentSemester: sem })}
                      className={`flex-1 h-9 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${selected ? 'bg-indigo-500 text-white shadow-sm' : 'text-secondary hover:text-foreground'}`}
                    >
                      {sem} Sem
                    </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-8">
          <div className="flex items-center gap-2 text-secondary opacity-60">
            <Crown className="w-4 h-4" />
            <h2 className="text-[11px] font-black uppercase tracking-widest">PaperStack Pro Plans</h2>
          </div>

          <div className="bg-card border border-border rounded-[2rem] p-6 md:p-8 shadow-sm space-y-6">
            <p className="text-sm text-secondary font-medium leading-relaxed">
              Past questions stay free. These three prices are what students pay. Exam Week and Semester should stay under <NairaAmount amount={PAYSTACK_FLAT_FEE_FROM} /> so Paystack&apos;s <NairaSymbol />100 flat fee does not apply. Full Session can sit above that.
            </p>
            {!pricingConfig?.plansPersisted && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-800">
                These plans are not saved yet. Checkout is already using the numbers below. Press Save plans to store them. Students who already have Pro keep their current expiry.
              </div>
            )}

            <div className="space-y-4">
              {localPricingConfig.plans.map((plan) => {
                const feeRisk = plan.id !== 'full_session' && plan.amount >= PAYSTACK_FLAT_FEE_FROM;
                const dayLabel = plan.id === 'exam_week' ? 'Days' : 'Days if exam dates are missing';
                return (
                  <div key={plan.id} className="rounded-2xl border border-border p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-sm font-black text-foreground uppercase tracking-wider">{plan.name}</h3>
                      <label className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-secondary">
                        <input
                          type="radio"
                          name="highlighted-plan"
                          checked={localPricingConfig.defaultPlanId === plan.id}
                          onChange={() => setLocalPricingConfig({ ...localPricingConfig, defaultPlanId: plan.id })}
                        />
                        Highlighted
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] font-bold text-secondary uppercase tracking-widest block mb-2">Price (NGN)</label>
                        <input
                          type="number"
                          min="100"
                          value={plan.amount || ''}
                          onChange={(event) => updatePlan(plan.id, { amount: Math.round(Number(event.target.value) || 0) })}
                          className="w-full bg-muted/40 border border-border rounded-xl h-12 px-4 font-black text-foreground focus:border-primary/40 outline-none text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-secondary uppercase tracking-widest block mb-2">{dayLabel}</label>
                        <input
                          type="number"
                          min="1"
                          max="400"
                          value={plan.durationDays || ''}
                          onChange={(event) => updatePlan(plan.id, { durationDays: Math.round(Number(event.target.value) || 0) })}
                          className="w-full bg-muted/40 border border-border rounded-xl h-12 px-4 font-black text-foreground focus:border-primary/40 outline-none text-sm"
                        />
                      </div>
                    </div>
                    <p className="text-xs text-secondary font-medium leading-relaxed">
                      {plan.id === 'exam_week' && `Fixed ${plan.durationDays}-day pass for a single test week or final-week cramming.`}
                      {plan.id === 'semester' && `Covers the full semester through that student's last exam (or ${plan.durationDays} days when their exam timetable isn't posted yet).`}
                      {plan.id === 'full_session' && `Covers both 1st and 2nd semester through that student's last exam of the session (or ${plan.durationDays} days when exam dates aren't posted yet).`}
                    </p>
                    {feeRisk && (
                      <p className="text-xs font-bold text-red-600">Keep this under <NairaAmount amount={PAYSTACK_FLAT_FEE_FROM} />. Paystack adds <NairaSymbol />100 from that amount up.</p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl border border-border p-4 space-y-3">
              <h3 className="text-sm font-black text-foreground uppercase tracking-wider">Stacky explanations</h3>
              <p className="text-xs text-secondary font-medium leading-relaxed">
                Free explanations refill every morning, West Africa time. Pro gets the higher daily cap.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-secondary uppercase tracking-widest block mb-2">Free per day</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={localPricingConfig.stacky.freeDailyLimit}
                    onChange={(event) => setLocalPricingConfig({
                      ...localPricingConfig,
                      stacky: { ...localPricingConfig.stacky, freeDailyLimit: Math.round(Number(event.target.value) || 0) },
                    })}
                    className="w-full bg-muted/40 border border-border rounded-xl h-12 px-4 font-black text-foreground focus:border-primary/40 outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-secondary uppercase tracking-widest block mb-2">Pro per day</label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={localPricingConfig.stacky.proDailyLimit}
                    onChange={(event) => setLocalPricingConfig({
                      ...localPricingConfig,
                      stacky: { ...localPricingConfig.stacky, proDailyLimit: Math.round(Number(event.target.value) || 0) },
                    })}
                    className="w-full bg-muted/40 border border-border rounded-xl h-12 px-4 font-black text-foreground focus:border-primary/40 outline-none text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-primary/5 border border-primary/10 rounded-2xl p-5">
              <div className="text-sm font-bold text-foreground leading-relaxed">
                {localPricingConfig.plans.map((plan) => (
                  <div key={plan.id}>{plan.name} · <NairaAmount amount={plan.amount} /></div>
                ))}
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={handleSavePrice}
                  disabled={isSaving}
                  className="h-12 px-6 rounded-xl bg-primary text-primary-foreground text-xs font-black uppercase tracking-widest disabled:opacity-50"
                >
                  Save plans
                </button>
                {pricingSaveSuccess && (
                  <motion.div
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="absolute top-[100%] right-0 mt-2 px-3 py-1.5 bg-[#10B981]/10 border border-[#10B981]/20 rounded-lg flex items-center gap-1.5 text-[#10B981] text-[10px] font-bold uppercase tracking-widest whitespace-nowrap"
                  >
                    <Save className="w-3 h-3 shrink-0" />
                    Plans saved
                  </motion.div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
