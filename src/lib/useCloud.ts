// เชื่อมบัญชีเข้ากับ state ของแอป — จังหวะซิงก์ทั้งหมดอยู่ที่นี่ที่เดียว
// (ตัวตัดสินใจว่าจะดึง/ส่ง/รวม อยู่ใน sync.ts ซึ่งเทสต์ได้โดยไม่ต้องมี React)

import { useCallback, useEffect, useRef, useState } from "react";
import type { Data } from "./store";
import { CloudError, deleteAccount, getSession, myProfile, signOut } from "./cloud";
import { cloudReady } from "./cloudConfig";
import { belongsToOther, forgetOwner, readMeta, syncOnce } from "./sync";

export type SyncState = "idle" | "syncing" | "ok" | "offline" | "error";

export interface Cloud {
  /** id บัญชีที่ login อยู่ · null = ยังไม่ login */
  uid: string | null;
  profile: { username: string; display_name: string } | null;
  state: SyncState;
  lastAt: number | null;
  /** ข้อมูลในเครื่องเป็นของบัญชีอื่น รอผู้ใช้เลือกว่าจะเอายังไง */
  conflict: boolean;
  /** true = ใช้ข้อมูลของบัญชีนี้แทนของในเครื่อง · false = รวมของในเครื่องเข้าบัญชีนี้ */
  resolve: (useAccount: boolean) => void;
  signedIn: () => void;
  syncNow: () => void;
  leave: () => Promise<void>;
  destroy: () => Promise<void>;
}

const WAIT = 6000; // รวบการติ๊กเซตติดๆ กันเป็นรอบเดียว

export function useCloud(data: Data, setData: (d: Data) => void): Cloud {
  const [uid, setUid] = useState<string | null>(() => (cloudReady ? (getSession()?.uid ?? null) : null));
  const [profile, setProfile] = useState<Cloud["profile"]>(null);
  const [state, setState] = useState<SyncState>("idle");
  const [lastAt, setLastAt] = useState<number | null>(() => readMeta()?.at ?? null);
  const [conflict, setConflict] = useState(false);
  const live = useRef(data);
  live.current = data;
  const busy = useRef(false);
  const again = useRef(false);

  const run = useCallback(
    async (replaceLocal = false): Promise<void> => {
      const s = cloudReady ? getSession() : null;
      if (!s) return;
      if (busy.current) {
        again.current = true;
        return;
      }
      if (!replaceLocal && belongsToOther(s.uid, live.current)) {
        setConflict(true);
        return;
      }
      busy.current = true;
      setState("syncing");
      let seen = live.current;
      try {
        await syncOnce(
          s.uid,
          seen,
          (next) => {
            // ผู้ใช้ติ๊กเซตระหว่างรอเน็ต หรือออกจากระบบไปแล้ว — ห้ามเอาของเก่ามาทับ
            if (live.current !== seen || getSession()?.uid !== s.uid) {
              again.current = true;
              return false;
            }
            seen = next;
            live.current = next;
            setData(next);
            return true;
          },
          replaceLocal,
        );
        setState("ok");
        setLastAt(readMeta()?.at ?? null);
      } catch (e) {
        const code = e instanceof CloudError ? e.code : "server";
        if (code === "signed_out") setUid(null);
        setState(code === "offline" ? "offline" : "error");
      } finally {
        busy.current = false;
        if (again.current) {
          again.current = false;
          window.setTimeout(() => void run(), 500);
        }
      }
    },
    [setData],
  );

  // เปิดแอป / login / ข้อมูลเปลี่ยน
  const first = useRef(true);
  useEffect(() => {
    if (!uid) return;
    const id = window.setTimeout(() => void run(), first.current ? 200 : WAIT);
    first.current = false;
    return () => window.clearTimeout(id);
  }, [uid, data, run]);

  // สลับแอปแล้วกลับมา หรือเน็ตกลับมา — ตอนซ่อนก็ส่งด้วย เพราะ iOS หยุด JS แทบจะทันที
  useEffect(() => {
    if (!uid) return;
    const go = () => void run();
    document.addEventListener("visibilitychange", go);
    window.addEventListener("online", go);
    return () => {
      document.removeEventListener("visibilitychange", go);
      window.removeEventListener("online", go);
    };
  }, [uid, run]);

  useEffect(() => {
    setProfile(null);
    if (!uid) return;
    let on = true;
    myProfile().then((p) => on && setProfile(p), () => {});
    return () => {
      on = false;
    };
  }, [uid, state === "ok"]);

  const reset = () => {
    setUid(null);
    setConflict(false);
    setState("idle");
    first.current = true;
  };

  return {
    uid,
    profile,
    state,
    lastAt,
    conflict,
    resolve: (useAccount) => {
      setConflict(false);
      if (!useAccount) forgetOwner();
      void run(useAccount);
    },
    signedIn: () => {
      first.current = true;
      setUid(getSession()?.uid ?? null);
    },
    syncNow: () => void run(),
    leave: async () => {
      if (!conflict) await run(); // ส่งของล่าสุดขึ้นก่อน ข้อมูลในเครื่องยังอยู่เหมือนเดิม
      await signOut();
      reset();
    },
    destroy: async () => {
      await deleteAccount();
      forgetOwner();
      setLastAt(null);
      reset();
    },
  };
}
