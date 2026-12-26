// บัญชีและสิทธิ์: ใช้ชุดเดียวกับ Trip, Airflow และ Build (ตัวกันสิทธิ์จริงคือ RLS ในฐานข้อมูล)
const URL_ = 'https://qpbagdjxcerrgbgcdovd.supabase.co', KEY = 'sb_publishable_vlPefCe_DP4Xo8UEbniq-w_pXa33aIP';
const DOMAIN = 'trip.econovaengineer.com';
export const sb = window.supabase?.createClient(URL_, KEY) ?? null;
export const toEmail = (u) => { u = u.trim().toLowerCase(); return u.includes('@') ? u : `${u}@${DOMAIN}`; };
export async function getMember(user) {
  const { data: p, error } = await sb.from('profiles').select('full_name,email,role,perms,active').eq('id', user.id).maybeSingle();
  if (error) throw new Error('อ่านข้อมูลผู้ใช้ไม่ได้ ลองใหม่อีกครั้ง');
  if (!p || p.active === false) throw new Error('บัญชีนี้ใช้งานไม่ได้ กรุณาติดต่อผู้ดูแลระบบ');
  const { data: ok, error: e2 } = await sb.rpc('electrical_ok');
  if (e2) throw new Error('ตรวจสิทธิ์ไม่ได้ ลองใหม่อีกครั้ง');
  if (!ok) throw new Error('บัญชีนี้ยังไม่ได้รับสิทธิ์ใช้ Electrical กรุณาติดต่อผู้ดูแลระบบ');
  return { id: user.id, name: p.full_name || p.email, manager: p.role === 'admin' || (p.perms || []).includes('users') };
}
