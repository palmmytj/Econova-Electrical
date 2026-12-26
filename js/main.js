import { sb, toEmail, getMember } from './session.js';
const $ = (id) => document.getElementById(id);
let run = 0;
async function show(user) {
  const mine = ++run;
  let member = null, msg = '';
  if (user) try { member = await getMember(user); } catch (e) { msg = e.message; }
  if (mine !== run) return;
  $('wait').hidden = true; $('login').hidden = !!member; $('home').hidden = !member;
  $('out').hidden = !user; $('who').textContent = member ? member.name : ''; $('err').textContent = msg; $('go').disabled = false;
}
$('login').addEventListener('submit', async (e) => {
  e.preventDefault(); $('go').disabled = true; $('err').textContent = '';
  try {
    const { error } = await sb.auth.signInWithPassword({ email: toEmail($('user').value), password: $('pass').value });
    if (error) throw error;
  } catch (x) {
    $('err').textContent = /invalid login/i.test(x.message) ? 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' : 'เชื่อมต่อไม่ได้ ลองใหม่อีกครั้ง';
    $('go').disabled = false;
  }
  $('pass').value = '';
});
$('out').onclick = async () => { await sb.auth.signOut({ scope: 'local' }); show(null); };
if (sb) sb.auth.onAuthStateChange((_, s) => setTimeout(() => show(s?.user ?? null), 0));
else { $('wait').textContent = 'เชื่อมต่อฐานข้อมูลไม่ได้ ตรวจอินเทอร์เน็ตแล้วรีเฟรชหน้า'; }
