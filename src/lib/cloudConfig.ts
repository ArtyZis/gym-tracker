// ค่าจาก Supabase -> Project Settings -> API · ทั้งสองค่าเป็นของสาธารณะ ใส่ในโค้ดได้
// (publishable/anon key เท่านั้น **ห้ามใส่ service_role / secret key เด็ดขาด** ตัวนั้นข้ามสิทธิ์ทุกอย่าง)
// ว่างไว้ = ซ่อนระบบออนไลน์ทั้งหมด แอปทำงานในเครื่องเหมือนเดิม
export const SUPABASE_URL: string = import.meta.env?.VITE_SUPABASE_URL ?? "https://dbtpbaniacscuoefrtof.supabase.co";
export const SUPABASE_KEY: string = import.meta.env?.VITE_SUPABASE_KEY ?? "sb_publishable_Njfy5YfanCrG6pLGgP2EHw_effMR3zD";
export const cloudReady = Boolean(SUPABASE_URL && SUPABASE_KEY);
