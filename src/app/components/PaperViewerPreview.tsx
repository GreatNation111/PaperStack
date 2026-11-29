import { useState } from 'react';
import { PaperToolButtons, QuestionCrop, ScanReasonChips } from '@/app/components/PaperViewerTools';
import type { ScanReason } from '@/lib/paperShare';

/** Dev-only stand-in for the paper viewer controls. */
export function PaperViewerPreview() {
    const [reportOpen, setReportOpen] = useState(false);
    const [cropping, setCropping] = useState(false);
    const [sent, setSent] = useState('');

    return (
        <div className="min-h-screen bg-background text-foreground">
            <div className="h-14 bg-card border-b border-border flex items-center justify-between px-3">
                <div className="font-medium truncate">GSP 101 - 2023 (Second)</div>
                <div className="flex items-center">
                    <PaperToolButtons
                        onWhatsApp={() => setSent('WhatsApp')}
                        onShare={() => setSent('Share')}
                        onReport={() => setReportOpen((open) => !open)}
                        onCrop={() => setCropping((open) => !open)}
                        cropping={cropping}
                    />
                </div>
            </div>
            {reportOpen && (
                <ScanReasonChips onPick={(reason: ScanReason) => setSent(reason)} />
            )}
            <div className="p-4">
                <div className="relative mx-auto max-w-[800px] rounded bg-[#fffdf8] shadow-md px-5 py-8 min-h-[420px]">
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#0A2540]/50">GSP 101 · Question 1</p>
                    <p className="mt-4 font-serif text-lg leading-relaxed text-[#0A2540]">
                        With one example each, distinguish between denotation and connotation.
                    </p>
                    {cropping && (
                        <QuestionCrop onConfirm={() => setSent('Ask Stacky')} />
                    )}
                </div>
                {sent && <p className="mt-3 text-center text-xs font-semibold text-secondary">{sent}</p>}
            </div>
        </div>
    );
}
