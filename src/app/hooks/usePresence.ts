import { useEffect } from 'react';
import { onDisconnect, onValue, push, ref, remove, serverTimestamp, set } from 'firebase/database';
import { realtimeDb } from '@/lib/firebase';

export function usePresence(userId?: string) {
  useEffect(() => {
    if (!userId || !realtimeDb) return;

    let active = true;
    let connected = false;
    const connectionRef = push(ref(realtimeDb, `presence/${userId}/connections`));
    if (!connectionRef.key) {
      console.error('Could not create a Realtime Database presence connection key.');
      return;
    }

    const unsubscribe = onValue(ref(realtimeDb, '.info/connected'), snapshot => {
      connected = snapshot.val() === true;
      if (!connected) return;

      void (async () => {
        try {
          await onDisconnect(connectionRef).remove();
          if (!active) return;
          await set(connectionRef, {
            state: 'online',
            lastChanged: serverTimestamp(),
          });
        } catch (error) {
          console.error('Could not update live presence:', error);
        }
      })();
    }, error => {
      console.error('Could not monitor Realtime Database connection status:', error);
    });

    return () => {
      active = false;
      unsubscribe();
      if (connected) {
        void remove(connectionRef).catch(error => {
          console.error('Could not mark the presence connection offline:', error);
        });
      }
    };
  }, [userId]);
}
