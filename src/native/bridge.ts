import { installNativeShare } from './share';

/**
 * Feature-detect native bridges before the first React render. No-op on the web.
 * Button taps use lightHaptic, which calls the Capacitor engine on a store build.
 */
export function installNativeBridges(): void {
    installNativeShare();
}
