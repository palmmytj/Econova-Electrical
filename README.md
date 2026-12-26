# ECO NOVA Electrical
เว็บจำลองระบบไฟฟ้า 3 มิติ ที่ electrical.econovaengineer.com สถานะ: เตรียมโครงสร้าง ยังไม่ได้สร้างตัวจำลอง

เป็นเว็บ static ไม่มีขั้นตอน build โครงเดียวกับ Airflow และ Build

| ส่วน | หน้าที่ |
|---|---|
| index.html, js/main.js, js/session.js | หน้าเข้าสู่ระบบและตรวจสิทธิ์ |
| js/electrical.js | แกนคำนวณไฟฟ้า |
| data/rules.json | ข้อกำหนดพร้อมแหล่งที่มาและระดับความเชื่อมั่น |
| tests/ | ทดสอบด้วย `npm test` |
| supabase/migrations/ | โครงฐานข้อมูล |
| .claude/skills/thai-electrical-expert/ | ผู้เชี่ยวชาญไฟฟ้าและแผนเว็บ 3 มิติ |

- **โฮสต์:** GitHub Pages จาก branch `main`
- **โดเมน:** Cloudflare DNS, CNAME `electrical` ไปที่ `palmmytj.github.io` แบบ DNS only
- **ข้อมูล:** Supabase โปรเจกต์เดียวกับระบบเดิม ตาราง `electrical_projects`, `electrical_access`, `electrical_library` (เปิด RLS)
- ห้ามใส่ secret หรือ service role key ใน repo นี้ เพราะเป็น public คีย์ใน `js/session.js` เป็น publishable key ที่ใช้ฝั่งเบราว์เซอร์ได้

ผลคำนวณเป็นค่าเบื้องต้น ต้องให้วิศวกรผู้มีใบอนุญาตตรวจก่อนใช้งานจริง
