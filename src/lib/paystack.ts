type PaystackCallbacks = {
    onSuccess?: (transaction: { reference: string }) => void;
    onCancel?: () => void;
    onError?: (error: { message?: string }) => void;
};

type PaystackPopup = {
    resumeTransaction?: (accessCode: string, callbacks?: PaystackCallbacks) => void;
    checkout?: (options: { accessCode: string } & PaystackCallbacks) => void;
};

type PaystackPopConstructor = new () => PaystackPopup;

declare global {
    interface Window {
        PaystackPop?: PaystackPopConstructor;
    }
}

let loading: Promise<PaystackPopConstructor> | null = null;

export async function loadPaystack(): Promise<PaystackPopConstructor> {
    if (typeof window !== 'undefined' && window.PaystackPop) {
        return window.PaystackPop;
    }

    if (!loading) {
        loading = new Promise((resolve, reject) => {
            const existing = document.querySelector<HTMLScriptElement>('script[data-paystack="inline"]');
            if (existing) {
                existing.addEventListener('load', () => {
                    if (window.PaystackPop) resolve(window.PaystackPop);
                    else reject(new Error('Paystack failed to load.'));
                });
                existing.addEventListener('error', () => reject(new Error('Paystack failed to load.')));
                return;
            }

            const script = document.createElement('script');
            script.src = 'https://js.paystack.co/v2/inline.js';
            script.async = true;
            script.dataset.paystack = 'inline';
            script.onload = () => {
                if (window.PaystackPop) resolve(window.PaystackPop);
                else reject(new Error('Paystack failed to load.'));
            };
            script.onerror = () => reject(new Error('Paystack failed to load.'));
            document.body.appendChild(script);
        });
    }

    return loading;
}

export async function resumePaystackTransaction(
    accessCode: string,
    callbacks?: PaystackCallbacks
) {
    const PaystackPop = await loadPaystack();
    const popup = new PaystackPop();
    if (typeof popup.resumeTransaction === 'function') {
        popup.resumeTransaction(accessCode, callbacks);
        return;
    }
    if (typeof popup.checkout === 'function') {
        popup.checkout({ accessCode, ...callbacks });
        return;
    }
    throw new Error('Paystack checkout is unavailable.');
}
