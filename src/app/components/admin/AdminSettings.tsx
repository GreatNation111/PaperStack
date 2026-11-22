import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Settings, Loader2, Save, Calendar, Crown } from 'lucide-react';
import { db } from '@/lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { DEFAULT_PRICING_CONFIG, GlobalConfig, PricingConfig, formatNaira, useGlobalConfig, usePricingConfig } from '@/hooks/useData';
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
      const configRef = doc(db, 'config', 'global');
      const newConfig = { ...localConfig, ...updates };
      await setDoc(configRef, newConfig, { merge: true });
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

  const handleSavePrice = async () => {
    const amount = Number(localPricingConfig.amount) || 0;
    if (amount < 100) {
      toast.error('Enter a Pro price of at least ₦100.');
      return;
    }

    const nextConfig: PricingConfig = {
      amount,
      label: localPricingConfig.label.trim() || `${formatNaira(amount)} for 3 months`,
      title: localPricingConfig.title.trim() || 'PaperStack Pro',
      description: localPricingConfig.description.trim() || DEFAULT_PRICING_CONFIG.description,
    };

    setIsSaving(true);
    setPricingSaveSuccess(false);
    try {
      await setDoc(doc(db, 'config', 'pricing'), nextConfig, { merge: true });
      setLocalPricingConfig(nextConfig);
      setPricingSaveSuccess(true);
      setTimeout(() => setPricingSaveSuccess(false), 3000);
    } catch (error) {
      console.error('Error updating pricing config:', error);
      toast.error('Could not save the Pro price.');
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
            <h2 className="text-[11px] font-black uppercase tracking-widest">PaperStack Pro Price</h2>
          </div>

          <div className="bg-card border border-border rounded-[2rem] p-6 md:p-8 shadow-sm space-y-6">
            <p className="text-sm text-secondary font-medium leading-relaxed">
              Students pay this amount for 3 months of Pro. Change it here anytime. Voting is closed.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] font-bold text-secondary uppercase tracking-widest block mb-2">Price (NGN)</label>
                <input
                  type="number"
                  min="100"
                  value={localPricingConfig.amount || ''}
                  onChange={(e) => setLocalPricingConfig({
                    ...localPricingConfig,
                    amount: Number(e.target.value) || 0,
                    label: `${formatNaira(Number(e.target.value) || 0)} for 3 months`,
                  })}
                  className="w-full bg-muted/40 border border-border rounded-xl h-12 px-4 font-black text-foreground focus:border-primary/40 outline-none text-sm"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-secondary uppercase tracking-widest block mb-2">What students see</label>
                <input
                  value={localPricingConfig.label}
                  onChange={(e) => setLocalPricingConfig({ ...localPricingConfig, label: e.target.value })}
                  className="w-full bg-muted/40 border border-border rounded-xl h-12 px-4 font-bold text-foreground focus:border-primary/40 outline-none text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-[10px] font-bold text-secondary uppercase tracking-widest block mb-2">Checkout note</label>
                <textarea
                  value={localPricingConfig.description}
                  onChange={(e) => setLocalPricingConfig({ ...localPricingConfig, description: e.target.value })}
                  className="w-full bg-muted/40 border border-border rounded-xl min-h-20 px-4 py-3 font-medium text-foreground focus:border-primary/40 outline-none text-sm resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 bg-primary/5 border border-primary/10 rounded-2xl p-5">
              <div>
                <div className="text-3xl font-black text-foreground">{formatNaira(localPricingConfig.amount)}</div>
                <div className="text-[11px] font-bold text-secondary uppercase tracking-widest mt-1">for 3 months</div>
              </div>
              <div className="flex flex-col items-end gap-2 relative">
                <button
                  type="button"
                  onClick={handleSavePrice}
                  disabled={isSaving}
                  className="h-12 px-6 rounded-xl bg-primary text-primary-foreground text-xs font-black uppercase tracking-widest disabled:opacity-50"
                >
                  Save Price
                </button>
                {pricingSaveSuccess && (
                  <motion.div
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="absolute top-[100%] right-0 mt-2 px-3 py-1.5 bg-[#10B981]/10 border border-[#10B981]/20 rounded-lg flex items-center gap-1.5 text-[#10B981] text-[10px] font-bold uppercase tracking-widest whitespace-nowrap"
                  >
                    <Save className="w-3 h-3 shrink-0" />
                    Price Saved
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
