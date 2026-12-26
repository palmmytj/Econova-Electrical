# ECO NOVA Electrical
เว็บออกแบบ Single Line Diagram และจำลองระบบไฟฟ้า 3 มิติ ที่ electrical.econovaengineer.com

เป็นเว็บ static ไม่มีขั้นตอน build โครงเดียวกับ Airflow และ Build

| ส่วน | หน้าที่ |
|---|---|
| js/electrical.js | สูตรพื้นฐานและตารางสาย |
| js/model.js | แก้วงจรทั้งระบบ ตรวจข้อกำหนด เลือกขนาด และจำลองเหตุ (ไม่มี DOM) |
| js/agent.js | Agent ภาษาไทย ทำงานด้วยกฎในเครื่อง ไม่มีค่า API |
| js/devices.js, models/ | คลังอุปกรณ์และโมเดล 3 มิติ คัดลอกจาก Econova-Build v15 |
| js/layout.js, js/sld.js | จัดผังและเขียน Diagram |
| js/panel.js | หน้าตู้ไฟ ลากย้ายช่องเบรกเกอร์ |
| js/scene.js | ฉาก 3 มิติ (three.js) สร้างจาก Diagram เดียวกัน |
| js/main.js, js/session.js | หน้าจอ บันทึก แชร์ ส่งออก และสิทธิ์ |
| data/rules.json | ข้อกำหนดพร้อมแหล่งที่มา ใช้อ้างอิง ยังไม่ได้โหลดในเว็บ |
| tests/ | ทดสอบด้วย `npm test` |

เมื่อแก้ไฟล์ JS หรือ CSS ให้เพิ่มเลข `?v=` ใน index.html ทุกจุดพร้อมกัน

- **โฮสต์:** GitHub Pages จาก branch `main`
- **โดเมน:** Cloudflare DNS, CNAME `electrical` ไปที่ `palmmytj.github.io` แบบ DNS only
- **ข้อมูล:** Supabase โปรเจกต์เดียวกับระบบเดิม ตาราง `electrical_projects`, `electrical_access`, `electrical_library` (เปิด RLS)
- ห้ามใส่ secret หรือ service role key ใน repo นี้ เพราะเป็น public คีย์ใน `js/session.js` เป็น publishable key ที่ใช้ฝั่งเบราว์เซอร์ได้

ผลคำนวณเป็นค่าเบื้องต้น ต้องให้วิศวกรผู้มีใบอนุญาตตรวจก่อนใช้งานจริง
