import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAdminHostname } from '@/lib/adminHost';

export function Forbidden() {
    const navigate = useNavigate();

    useEffect(() => {
        localStorage.removeItem('paperstack_admin_mode');
        localStorage.removeItem('paperstack_is_admin');
    }, []);

    return (
        <div className="min-h-screen bg-[#0F1115] flex items-center justify-center p-6">
            <div className="w-full max-w-md rounded-2xl border border-[#2A2A2F] bg-[#1A1A1F] p-8 text-center">
                <p className="text-lg font-semibold text-[#E5E5E5]">You don't have access.</p>
                <button
                    type="button"
                    onClick={() => navigate(isAdminHostname() ? '/admin' : '/', { replace: true })}
                    className="pressable mt-8 h-12 w-full rounded-xl bg-[#333] text-sm font-semibold text-white"
                >
                    Back
                </button>
            </div>
        </div>
    );
}
