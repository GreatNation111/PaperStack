import { Capacitor } from '@capacitor/core';
import { PRODUCT_CATEGORY, type PurchasesStoreProduct } from '@revenuecat/purchases-capacitor';
import { isNativeApp, nativePlatform } from './platform';
import { STORE_PLAN_IDS, planIdFromStoreProduct, type StorePlanId } from '@/lib/storeCatalog';

let configured = false;
let configuredFor = '';

export function storeBillingEnabled(): boolean {
    return import.meta.env.VITE_REVENUECAT_ENABLED === 'true' && Boolean(revenueCatApiKey());
}

export function revenueCatApiKey(): string {
    if (nativePlatform() === 'ios') return (import.meta.env.VITE_REVENUECAT_IOS_KEY || '').trim();
    if (nativePlatform() === 'android') return (import.meta.env.VITE_REVENUECAT_ANDROID_KEY || '').trim();
    return '';
}

export async function configureStoreBilling(userId: string): Promise<boolean> {
    if (!isNativeApp() || !storeBillingEnabled()) return false;
    if (configuredFor === userId) return true;
    const { Purchases } = await import('@revenuecat/purchases-capacitor');
    const apiKey = revenueCatApiKey();
    if (!configured) {
        await Purchases.configure({ apiKey, appUserID: userId });
        configured = true;
    } else {
        await Purchases.logIn({ appUserID: userId });
    }
    configuredFor = userId;
    return true;
}

export async function logOutStoreBilling(): Promise<void> {
    if (!configuredFor) return;
    try {
        const { Purchases } = await import('@revenuecat/purchases-capacitor');
        await Purchases.logOut();
    } catch {
        // An anonymous RevenueCat user is fine after sign-out.
    }
    configuredFor = '';
    // The SDK stays configured for this process. The next sign-in calls logIn.
}

export async function loadStoreProducts(): Promise<Partial<Record<StorePlanId, PurchasesStoreProduct>>> {
    if (!storeBillingEnabled()) return {};
    const { Purchases } = await import('@revenuecat/purchases-capacitor');
    const { products } = await Purchases.getProducts({
        productIdentifiers: [...STORE_PLAN_IDS],
        type: PRODUCT_CATEGORY.NON_SUBSCRIPTION,
    });
    const mapped: Partial<Record<StorePlanId, PurchasesStoreProduct>> = {};
    for (const product of products) {
        const planId = planIdFromStoreProduct(product.identifier);
        if (planId) mapped[planId] = product;
    }
    return mapped;
}

export async function purchaseStorePlan(product: PurchasesStoreProduct): Promise<'purchased' | 'cancelled'> {
    const { Purchases } = await import('@revenuecat/purchases-capacitor');
    try {
        await Purchases.purchaseStoreProduct({ product });
        return 'purchased';
    } catch (error) {
        const cancelled = Boolean((error as { userCancelled?: boolean })?.userCancelled);
        if (cancelled) return 'cancelled';
        throw error;
    }
}

export function storeName(): string {
    return Capacitor.getPlatform() === 'ios' ? 'the App Store' : 'Google Play';
}
