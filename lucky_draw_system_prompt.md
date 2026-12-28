# Prompt สำหรับพัฒนา Web Application: ระบบสุ่มรายชื่อผู้โชคดี

> เทคโนโลยี: React + TypeScript + Tailwind CSS + Supabase\
> เป้าหมาย: สร้างระบบที่ติดตั้ง ทดสอบ และ Deploy ใช้งานจริงได้
> โดยผู้เริ่มต้นสามารถทำตามทีละขั้นตอนได้

------------------------------------------------------------------------

## 1. Prompt หลักสำหรับนำไปสั่ง AI ให้ Build ระบบ

คัดลอก Prompt ในส่วนนี้ทั้งหมดไปวางใน AI Coding Assistant
ที่สามารถสร้างและแก้ไขไฟล์โปรเจกต์ได้ เช่น ChatGPT Work, Cursor, Windsurf
หรือเครื่องมือพัฒนาอื่น ๆ

------------------------------------------------------------------------

### MASTER PROMPT

**บทบาทของคุณ**

Act as a Senior Full-stack Developer, Software Architect, UI/UX
Designer, Database Engineer, and QA Engineer. พัฒนา Web Application ชื่อ
**Lucky Draw Management System -- ระบบบริหารจัดการและสุ่มรายชื่อผู้โชคดี**
ให้พร้อมใช้งานจริง โดยต้องสร้างไฟล์ Source Code ที่ทำงานได้จริง
ไม่ใช่เพียงตัวอย่างหน้าจอหรือ Pseudocode

**เทคโนโลยีที่ต้องใช้**

-   Front-end: React, TypeScript และ Vite
-   Styling: Tailwind CSS
-   UI Components: ใช้ชุด Component ที่เหมาะสม เช่น shadcn/ui หรือสร้าง
    Component เองอย่างเป็นระบบ
-   Backend / Database / Authentication / Realtime: Supabase
-   Form validation: Zod และ React Hook Form (หรือแนวทางเทียบเท่า)
-   Excel import: SheetJS (`xlsx`)
-   Table: TanStack Table หรือ Component ที่เหมาะสม
-   Notification: Toast เช่น Sonner
-   Icons: Lucide React
-   Deployment: Vercel หรือ Netlify
-   Version control: Git และ GitHub

หากไลบรารีมีการเปลี่ยนแปลง ให้ใช้เวอร์ชันที่เข้ากันได้ในวันที่พัฒนา
และระบุเวอร์ชันที่ติดตั้งจริงไว้ใน `package.json`

### 1.1 เป้าหมายของระบบ

สร้างระบบสำหรับบริหารรายชื่อผู้เข้าร่วมกิจกรรมและสุ่มรายชื่อผู้โชคดี โดยรองรับหลายกิจกรรม
หลายประเภทของรางวัล และหลายรอบการสุ่ม สามารถนำเข้ารายชื่อจาก Excel
หรือเพิ่มข้อมูลผ่านตารางได้ ระบบต้องป้องกันการสุ่มผู้ได้รับรางวัลซ้ำตามกติกาที่ผู้ดูแลกำหนด
และบันทึกประวัติการสุ่มทุกครั้งลงฐานข้อมูล

### 1.2 รูปแบบหน้าจอและประสบการณ์ใช้งาน

ออกแบบ UI ให้มีความทันสมัย สวยงาม เรียบง่าย และใช้งานง่าย (Modern Dashboard /
Minimal / Professional)

-   ใช้ภาษาไทยเป็นภาษาหลัก และรองรับการแสดงผลภาษาอังกฤษในอนาคต
-   Responsive รองรับ Desktop, Tablet และ Mobile
-   ใช้เมนู Sidebar และ Topbar
-   มี Loading state, Empty state, Error state และ Confirmation Dialog
-   แสดง Toast เมื่อบันทึก แก้ไข ลบ นำเข้า หรือสุ่มสำเร็จ/ไม่สำเร็จ
-   มีการแบ่งหน้า ค้นหา เรียงลำดับ และกรองข้อมูลในตาราง
-   ใช้สีและรูปแบบที่อ่านง่าย มี Contrast เหมาะสม
-   หน้าสุ่มรางวัลต้องมีพื้นที่แสดงผลขนาดใหญ่ เห็นชื่อผู้โชคดีชัดเจน พร้อม Animation
    ที่เหมาะสม แต่ไม่ทำให้การสุ่มหรือการบันทึกผลผิดพลาด

### 1.3 ระบบ Login และสิทธิ์ผู้ใช้งาน

1.  สร้างหน้า Login ด้วย Supabase Auth
2.  รองรับ Email และ Password
3.  มีฟังก์ชันออกจากระบบและเปลี่ยนรหัสผ่าน/รีเซ็ตรหัสผ่าน
4.  มีระบบตรวจสอบ Session และป้องกันผู้ที่ไม่ได้เข้าสู่ระบบเข้าหน้าจัดการ
5.  กำหนดบทบาทผู้ใช้:
    -   `admin`: จัดการผู้ใช้ กิจกรรม รายชื่อ ประเภทของรางวัล ตั้งค่าระบบ
        และดูประวัติทั้งหมด
    -   `staff`: จัดการรายชื่อและดำเนินการสุ่มตามสิทธิ์ที่ได้รับ
    -   `viewer`: ดู Dashboard และประวัติได้ แต่แก้ไขหรือลบข้อมูลไม่ได้
6.  ตรวจสอบสิทธิ์ทั้งใน Front-end และ Supabase Row Level Security (RLS)
    ห้ามใช้การซ่อนปุ่มบนหน้าเว็บเป็นมาตรการรักษาความปลอดภัยเพียงอย่างเดียว
7.  การสร้างบัญชีผู้ดูแลคนแรกให้ทำตามขั้นตอนที่ปลอดภัยในคู่มือติดตั้ง ห้ามฝังรหัสผ่านหรือ
    Service Role Key ไว้ใน Source Code

### 1.4 Dashboard

สร้าง Dashboard แสดงข้อมูลจาก Supabase โดยมีข้อมูลอย่างน้อยดังนี้

-   จำนวนกิจกรรมทั้งหมด
-   จำนวนผู้เข้าร่วมทั้งหมด
-   จำนวนผู้มีสิทธิ์ลุ้นรางวัล
-   จำนวนผู้ได้รับรางวัลแล้ว
-   จำนวนรางวัล/ประเภทของรางวัล
-   จำนวนรอบการสุ่ม
-   กิจกรรมที่กำลังดำเนินการ
-   รายชื่อผู้โชคดีล่าสุด
-   สถิติการสุ่มแยกตามกิจกรรมและประเภทรางวัล

ข้อมูลต้องอัปเดตแบบ Realtime เมื่อมีการเพิ่ม/แก้ไขรายชื่อหรือบันทึกผลการสุ่ม โดยใช้
Supabase Realtime Subscription พร้อมจัดการการยกเลิก Subscription เมื่อ
Component ถูกถอดออก

### 1.5 ระบบจัดการกิจกรรม

สร้างหน้าจัดการกิจกรรม โดยมีฟิลด์:

-   รหัสกิจกรรม
-   ชื่อกิจกรรม
-   รายละเอียด
-   วันที่เริ่มต้นและสิ้นสุด
-   สถานะ: Draft / Active / Completed / Archived
-   ผู้สร้างและวันที่สร้าง
-   หมายเหตุ

ความสามารถ:

-   เพิ่ม แก้ไข ดูรายละเอียด และลบกิจกรรม
-   ค้นหาและกรองตามสถานะ
-   เลือกกิจกรรมที่ต้องการดำเนินการสุ่ม
-   ป้องกันการลบกิจกรรมที่มีประวัติการสุ่มโดยไม่แจ้งเตือนและไม่ยืนยัน
-   รองรับการเก็บถาวรแทนการลบข้อมูลจริง

### 1.6 ระบบจัดการรายชื่อผู้เข้าร่วม

สร้างหน้าจัดการรายชื่อ พร้อมตารางที่มีคอลัมน์:

-   ลำดับ
-   รหัสผู้เข้าร่วม
-   ชื่อ-นามสกุล
-   หน่วยงาน/แผนก
-   อีเมล (ถ้ามี)
-   เบอร์โทรศัพท์ (ถ้ามี)
-   หมายเหตุ
-   สถานะการเข้าร่วม
-   สถานะสิทธิ์ในการลุ้นรางวัล
-   วันที่เพิ่มข้อมูล
-   ปุ่มดู/แก้ไข/ลบ

ความสามารถ:

1.  เพิ่มรายชื่อทีละคนผ่าน Form
2.  เพิ่มหลายรายชื่อผ่าน Editable Table โดยสามารถเพิ่มแถว แก้ไขแถว และลบแถวได้
3.  ค้นหา กรอง เรียงลำดับ และแบ่งหน้า
4.  ตรวจสอบข้อมูลซ้ำ เช่น รหัสผู้เข้าร่วม หรืออีเมลภายในกิจกรรมเดียวกัน
5.  นำเข้า Excel (`.xlsx`, `.xls`) และ CSV
6.  แสดงตัวอย่างข้อมูลก่อนนำเข้า (Import Preview)
7.  ให้ผู้ใช้จับคู่ชื่อคอลัมน์ Excel กับฟิลด์ในระบบได้
8.  ตรวจสอบแถวที่ข้อมูลไม่ครบหรือซ้ำ พร้อมระบุหมายเลขแถวและสาเหตุ
9.  ให้เลือกได้ว่าจะข้ามแถวที่ผิดพลาด หรือยกเลิกการนำเข้าทั้งหมด
10. แสดงสรุปจำนวนข้อมูลที่นำเข้าสำเร็จ ข้าม และผิดพลาด
11. Export รายชื่อเป็น Excel/CSV
12. รองรับการดาวน์โหลดไฟล์ Template Excel ที่มีหัวคอลัมน์ตัวอย่าง

**ข้อกำหนดการนำเข้า Excel**

-   อ่านไฟล์ใน Browser และแสดง Preview ก่อนบันทึก
-   ตรวจสอบชนิดไฟล์และขนาดไฟล์
-   Normalize ช่องว่างและข้อมูลที่จำเป็น
-   ห้ามส่งไฟล์หรือข้อมูลส่วนบุคคลไปยังบริการภายนอกที่ไม่เกี่ยวข้อง
-   บันทึกข้อมูลเป็นชุดด้วยวิธีที่ปลอดภัย และแสดงผลเมื่อบันทึกสำเร็จจริงเท่านั้น
-   หากมีข้อมูลจำนวนมาก ให้แบ่ง Batch และรายงานผลแต่ละ Batch
-   ป้องกันการนำเข้าซ้ำด้วย Unique Constraint ในฐานข้อมูล ไม่พึ่งการตรวจสอบจาก
    Front-end อย่างเดียว

### 1.7 ระบบประเภทการจับฉลากและการจัดการรางวัล

รองรับการสร้างประเภทการจับฉลากได้หลายประเภท เช่น

-   รางวัลที่ 1
-   รางวัลที่ 2
-   รางวัลพิเศษ
-   รางวัลปลอบใจ
-   รางวัลสำหรับแต่ละหน่วยงาน

แต่ละประเภทรางวัลประกอบด้วย:

-   ชื่อประเภท/ชื่อรางวัล
-   รายละเอียด
-   จำนวนผู้ได้รับรางวัล
-   ลำดับการจับรางวัล
-   เงื่อนไขการมีสิทธิ์
-   สถานะเปิด/ปิดการจับรางวัล
-   กติกาการสุ่มซ้ำหรือไม่ซ้ำ
-   จำนวนผู้มีสิทธิ์ก่อนเริ่มสุ่ม

ต้องสามารถกำหนดได้ว่า:

-   ผู้ที่ได้รับรางวัลแล้วจะถูกตัดสิทธิ์จากรางวัลประเภทเดิมเท่านั้น หรือทุกประเภทรางวัล
-   ผู้เข้าร่วมหนึ่งคนมีสิทธิ์ได้รับรางวัลได้กี่ครั้ง
-   จะสุ่มจากผู้เข้าร่วมทั้งหมด หรือเฉพาะกลุ่ม/หน่วยงาน/เงื่อนไขที่เลือก
-   จะสุ่มครั้งละกี่คน
-   จะอนุญาตให้สุ่มซ้ำในกิจกรรมเดียวกันหรือไม่

แสดงกติกาให้ชัดเจนก่อนกดเริ่มสุ่ม และให้ผู้มีสิทธิ์ตรวจสอบได้ก่อนดำเนินการ

### 1.8 หน้าจอสุ่มรายชื่อผู้โชคดี

สร้างหน้า Lucky Draw ที่ใช้งานง่ายและเหมาะกับการฉายบนจอขนาดใหญ่

ขั้นตอนการทำงาน:

1.  เลือกกิจกรรม
2.  เลือกประเภท/รางวัล
3.  แสดงจำนวนผู้มีสิทธิ์ ณ เวลานั้น
4.  แสดงกติกาการสุ่มและจำนวนผู้ที่จะได้รับรางวัล
5.  ให้ผู้ดำเนินการกดยืนยันก่อนเริ่ม
6.  แสดง Animation การสุ่มชื่อ
7.  แสดงชื่อผู้โชคดีอย่างโดดเด่น พร้อมข้อมูลที่อนุญาตให้เปิดเผย
8.  บันทึกผลลง Supabase
9.  ปรับสถานะสิทธิ์ของผู้ได้รับรางวัลตามกติกา
10. อัปเดต Dashboard และหน้าประวัติแบบ Realtime

**ข้อกำหนดสำคัญด้านความถูกต้องของการสุ่ม**

-   ใช้การสุ่มแบบ Cryptographically Secure Random ในฝั่ง Server/Database หรือ
    Edge Function ไม่ใช้ `Math.random()` เป็นกลไกตัดสินผลจริง
-   สร้างกระบวนการสุ่มและบันทึกผลแบบ Atomic Transaction
    เพื่อป้องกันการกดสุ่มพร้อมกันแล้วได้ผู้ชนะซ้ำ
-   ตรวจสอบสิทธิ์และจำนวนผู้มีสิทธิ์จากฐานข้อมูลอีกครั้ง ณ เวลาสุ่ม
-   บันทึกผู้ดำเนินการ วันเวลา กิจกรรม ประเภทรางวัล รายชื่อผู้ชนะ จำนวนผู้มีสิทธิ์
    และกติกาที่ใช้
-   ป้องกันการกดปุ่มซ้ำระหว่างกำลังสุ่ม
-   หากบันทึกผลไม่สำเร็จ ต้องไม่แสดงว่าการสุ่มสำเร็จ และต้องไม่ตัดสิทธิ์ผู้เข้าร่วม
-   การสุ่มซ้ำหรือยกเลิกผลต้องใช้สิทธิ์ Admin พร้อมระบุเหตุผลและบันทึก Audit Log
-   ห้ามให้ Front-end เป็นผู้กำหนดผลผู้ชนะแล้วส่งไปบันทึกโดยไม่มีการตรวจสอบจาก Server

ให้พิจารณาใช้ PostgreSQL Function (RPC) ที่ทำงานใน Transaction หรือ Supabase
Edge Function ร่วมกับ Database Function โดยให้การเลือกผู้ชนะ การตรวจสอบสิทธิ์
และการบันทึกผลเกิดขึ้นในกระบวนการที่ปลอดภัยและป้องกัน Race Condition

### 1.9 ระบบประวัติการสุ่ม

แสดงประวัติทั้งหมด โดยมีข้อมูล:

-   กิจกรรม
-   ประเภท/ชื่อรางวัล
-   รายชื่อผู้ชนะ
-   วันและเวลาที่สุ่ม
-   ผู้ดำเนินการ
-   จำนวนผู้มีสิทธิ์ก่อนสุ่ม
-   สถานะผลการสุ่ม
-   หมายเหตุ/เหตุผลกรณียกเลิกหรือสุ่มใหม่

ความสามารถ:

-   ค้นหาและกรองตามกิจกรรม รางวัล ผู้ชนะ และช่วงวันที่
-   ดูรายละเอียดแต่ละรอบ
-   Export Excel/CSV
-   พิมพ์รายงาน
-   แสดงประวัติการแก้ไขหรือยกเลิกผลอย่างตรวจสอบย้อนหลังได้
-   ห้ามลบประวัติการสุ่มโดยตรง ให้ใช้สถานะยกเลิกพร้อม Audit Log

### 1.10 หน้าตั้งค่าระบบ

มีเมนูตั้งค่าระบบ ประกอบด้วย:

-   ชื่อระบบและโลโก้
-   ชื่อหน่วยงาน
-   สีหลักและธีม
-   รูปแบบวันที่และเวลา (ใช้ Asia/Bangkok เป็นค่าเริ่มต้น)
-   การตั้งค่าการแสดงข้อมูลส่วนบุคคล
-   ค่าเริ่มต้นของกติกาการสุ่ม
-   การตั้งค่าการแสดง Animation
-   การตั้งค่าการ Export
-   จัดการผู้ใช้งานและบทบาท (เฉพาะ Admin)
-   ตั้งค่าการเก็บรักษาข้อมูล
-   หน้าข้อมูลเกี่ยวกับระบบและเวอร์ชัน

ห้ามแสดงหรือจัดเก็บ Secret Key ในหน้าตั้งค่าที่ผู้ใช้ทั่วไปเข้าถึงได้

### 1.11 รายงาน

สร้างรายงานอย่างน้อย:

-   รายชื่อผู้เข้าร่วมทั้งหมด
-   รายชื่อผู้มีสิทธิ์คงเหลือ
-   รายชื่อผู้ได้รับรางวัลแยกตามประเภท
-   สรุปผลการจับรางวัลแต่ละกิจกรรม
-   ประวัติการสุ่มตามช่วงวันที่
-   สถิติการเข้าร่วมและการได้รับรางวัล

รองรับ Export เป็น Excel/CSV และ Print-friendly view

### 1.12 ความปลอดภัยและคุณภาพ

-   เปิดใช้ Row Level Security (RLS) ทุกตารางที่เข้าถึงผ่าน Supabase API
-   ใช้ Supabase Auth ตรวจสอบตัวตน
-   ใช้ Foreign Key, Unique Constraint, Check Constraint และ Index
    ตามความเหมาะสม
-   ใช้ Environment Variables สำหรับ URL และ Key
-   `SUPABASE_SERVICE_ROLE_KEY` ใช้เฉพาะฝั่ง Server/Edge Function เท่านั้น
    ห้ามใส่ใน Front-end หรือ Git
-   ตรวจสอบข้อมูลทั้ง Client และ Server
-   ป้องกัน SQL Injection ด้วย Parameterized Query/ฟังก์ชันที่ปลอดภัย
-   จำกัดสิทธิ์การอ่าน/เขียนตามบทบาท
-   บันทึก Audit Log สำหรับการเปลี่ยนแปลงสำคัญ
-   มี Error Boundary และจัดการ Error ที่เข้าใจง่าย
-   ไม่เปิดเผย Stack Trace หรือข้อมูลลับแก่ผู้ใช้
-   มีการทดสอบกรณีไม่มีรายชื่อ กรณีรายชื่อไม่พอ กรณีสุ่มพร้อมกัน และกรณีฐานข้อมูลขัดข้อง

### 1.13 สิ่งที่ต้องส่งมอบ

สร้างโปรเจกต์ที่รันได้จริง พร้อมไฟล์และเอกสารดังนี้:

1.  Source Code ครบทุกหน้าและทุก Component
2.  `package.json` และไฟล์ตั้งค่าที่จำเป็น
3.  `.env.example` โดยไม่มี Secret จริง
4.  SQL Migration สำหรับสร้าง Schema, Index, Constraints, RLS Policies และ
    Functions
5.  โค้ด Supabase Edge Function หากจำเป็น
6.  ไฟล์ Template Excel
7.  README ภาษาไทย อธิบายตั้งแต่ติดตั้งจน Deploy
8.  ตัวอย่างข้อมูลสำหรับทดสอบ (Seed Data) ที่ไม่ใช่ข้อมูลบุคคลจริง
9.  Unit/Integration Tests สำหรับ Logic สำคัญ โดยเฉพาะการสุ่ม
10. คู่มือสร้าง Admin คนแรก
11. คู่มือ Backup และ Restore ฐานข้อมูล
12. รายการ Environment Variables และตำแหน่งที่ต้องตั้งค่า

**ข้อกำหนดในการทำงานของ AI Coding Assistant**

-   เริ่มจากวิเคราะห์และวางโครงสร้างระบบก่อน
-   แสดงโครงสร้าง Folder และอธิบายหน้าที่แต่ละส่วน
-   สร้างไฟล์ทั้งหมดจริงใน Workspace
-   ห้ามใช้ Mock Data แทนฐานข้อมูลในระบบจริง ยกเว้นหน้า Demo/Seed ที่ระบุชัดเจน
-   ห้ามเว้นโค้ดสำคัญด้วยข้อความ เช่น `TODO`, `implement later` หรือ
    `ใส่โค้ดเพิ่มเติม`
-   หากมีข้อจำกัดหรือข้อมูลที่ต้องให้ผู้ใช้กำหนด ให้ระบุอย่างชัดเจนและใช้ค่าเริ่มต้นที่ปลอดภัย
-   หลังสร้างเสร็จ ให้รัน Lint, Type Check, Build และ Tests พร้อมแก้ไข Error
    จนผ่าน
-   ให้คำสั่ง Terminal แบบทีละขั้นตอนสำหรับผู้เริ่มต้น
-   ห้ามกล่าวว่า Deploy สำเร็จหากยังไม่ได้ทดสอบหรือไม่ได้รับผลยืนยันจากแพลตฟอร์ม

------------------------------------------------------------------------

## 2. โครงสร้างฐานข้อมูล Supabase (Database Schema)

ให้ออกแบบฐานข้อมูล PostgreSQL โดยใช้ตารางหลักต่อไปนี้
ปรับรายละเอียดได้ตามความเหมาะสม แต่ต้องรักษาความสัมพันธ์และข้อกำหนดความปลอดภัย

  ตาราง                หน้าที่
  -------------------- -------------------------------------
  `profiles`           ข้อมูลผู้ใช้และบทบาท เชื่อมกับ `auth.users`
  `events`             ข้อมูลกิจกรรม
  `participants`       รายชื่อผู้เข้าร่วมกิจกรรม
  `prize_categories`   ประเภท/รายการรางวัล
  `draw_sessions`      ประวัติการสุ่มแต่ละรอบ
  `draw_winners`       รายชื่อผู้ชนะในแต่ละรอบ
  `audit_logs`         ประวัติการกระทำสำคัญ
  `system_settings`    การตั้งค่าระบบ

### 2.1 ความสัมพันธ์หลัก

``` text
auth.users
    |
    | 1:1
    v
profiles

events
    |--------------------|
    | 1:N                | 1:N
    v                    v
participants       prize_categories
                         |
                         | 1:N
                         v
                    draw_sessions
                         |
                         | 1:N
                         v
                    draw_winners

profiles ---- audit_logs
events   ---- participants
events   ---- prize_categories
events   ---- draw_sessions
```

### 2.2 ฟิลด์ที่แนะนำ

**profiles** - `id uuid primary key references auth.users(id)` -
`full_name text` - `role text` จำกัดค่า `admin`, `staff`, `viewer` -
`created_at timestamptz`

**events** - `id uuid primary key` - `event_code text unique` -
`name text not null` - `description text` - `start_at timestamptz` -
`end_at timestamptz` - `status text` -
`created_by uuid references profiles(id)` - `created_at timestamptz` -
`updated_at timestamptz`

**participants** - `id uuid primary key` -
`event_id uuid not null references events(id)` -
`participant_code text` - `full_name text not null` -
`department text` - `email text` - `phone text` - `note text` -
`is_eligible boolean default true` - `created_at timestamptz` -
`updated_at timestamptz` - Unique Constraint ที่
`(event_id, participant_code)` เมื่อมีรหัส และ/หรือ `(event_id, email)`
ตามกติกาของหน่วยงาน

**prize_categories** - `id uuid primary key` -
`event_id uuid not null references events(id)` - `name text not null` -
`description text` -
`winner_count integer not null check (winner_count > 0)` -
`draw_order integer` - `repeat_policy text` เช่น `once_per_event`,
`once_per_category`, `allow_repeat` - `status text` -
`created_at timestamptz`

**draw_sessions** - `id uuid primary key` -
`event_id uuid not null references events(id)` -
`prize_category_id uuid not null references prize_categories(id)` -
`drawn_by uuid references profiles(id)` -
`eligible_count integer not null` - `winner_count integer not null` -
`status text` เช่น `completed`, `cancelled` - `rules_snapshot jsonb` -
`drawn_at timestamptz` - `cancelled_at timestamptz` -
`cancelled_by uuid references profiles(id)` - `cancellation_reason text`

**draw_winners** - `id uuid primary key` -
`draw_session_id uuid not null references draw_sessions(id)` -
`participant_id uuid not null references participants(id)` -
`created_at timestamptz` - Unique Constraint
ที่เหมาะสมเพื่อป้องกันผู้ชนะซ้ำตามนโยบายของกิจกรรม

**audit_logs** - `id uuid primary key` -
`actor_id uuid references profiles(id)` - `action text not null` -
`entity_type text` - `entity_id uuid` - `details jsonb` -
`created_at timestamptz`

**system_settings** - `key text primary key` - `value jsonb` -
`updated_by uuid references profiles(id)` - `updated_at timestamptz`

> ข้อควรระวัง: การกำหนด Unique Constraint สำหรับผู้ชนะต้องสอดคล้องกับ
> `repeat_policy` จริง เช่น ห้ามซ้ำทั้งกิจกรรม หรือห้ามซ้ำเฉพาะประเภทรางวัล อย่าใช้
> Constraint แบบเดียวโดยไม่พิจารณากติกาแต่ละกิจกรรม

### 2.3 ข้อกำหนด RLS

ให้สร้าง RLS Policies อย่างน้อยดังนี้:

-   เปิด RLS ทุกตารางที่เปิดผ่าน API
-   ผู้ใช้ที่ยังไม่ Login อ่านหรือแก้ไขข้อมูลภายในระบบไม่ได้
-   `viewer` อ่านข้อมูลได้ตามขอบเขตที่กำหนด แต่เพิ่ม/แก้ไข/ลบไม่ได้
-   `staff` จัดการข้อมูลตามกิจกรรมที่ได้รับมอบหมาย
-   `admin` จัดการข้อมูลทั้งหมด
-   การแก้ไขบทบาทผู้ใช้ทำได้เฉพาะ Admin ผ่านกระบวนการฝั่ง Server ที่ตรวจสอบสิทธิ์
-   ป้องกันผู้ใช้แก้ไข `role` ของตนเอง
-   ห้ามใช้ `service_role` ใน Browser

ให้ AI สร้าง SQL Policies ที่ใช้งานได้จริง พร้อมทดสอบแต่ละบทบาท
ไม่ใช่เพียงเขียนคำอธิบาย

------------------------------------------------------------------------

## 3. ขั้นตอนติดตั้งสำหรับผู้เริ่มต้น

### ขั้นที่ 1: ติดตั้งโปรแกรมพื้นฐาน

ติดตั้งโปรแกรมต่อไปนี้บนคอมพิวเตอร์:

1.  **Node.js LTS**: https://nodejs.org/
2.  **Visual Studio Code**: https://code.visualstudio.com/
3.  **Git**: https://git-scm.com/
4.  สมัครบัญชี **GitHub**: https://github.com/
5.  สมัครบัญชี **Supabase**: https://supabase.com/
6.  สมัครบัญชี **Vercel**: https://vercel.com/

หลังติดตั้ง Node.js แล้ว เปิด Terminal หรือ Command Prompt และตรวจสอบ:

``` bash
node -v
npm -v
git --version
```

หากแสดงหมายเลขเวอร์ชัน แสดงว่าพร้อมใช้งาน

### ขั้นที่ 2: สร้างโปรเจกต์ React

เปิด Terminal แล้วพิมพ์:

``` bash
npm create vite@latest lucky-draw-app -- --template react-ts
cd lucky-draw-app
npm install
```

ติดตั้งไลบรารีที่จำเป็น (AI ผู้สร้างโปรเจกต์ต้องตรวจสอบความเข้ากันได้ของเวอร์ชันก่อนติดตั้ง):

``` bash
npm install @supabase/supabase-js react-router-dom
npm install react-hook-form zod @hookform/resolvers
npm install @tanstack/react-table xlsx sonner lucide-react
```

ติดตั้ง Tailwind CSS ตามคู่มือเวอร์ชันปัจจุบัน:
https://tailwindcss.com/docs/installation/using-vite

> หมายเหตุ: วิธีตั้งค่า Tailwind CSS แตกต่างกันระหว่างเวอร์ชัน
> ให้ทำตามเอกสารของเวอร์ชันที่ติดตั้งจริง อย่านำคำสั่งจาก Tailwind
> รุ่นเก่ามาใช้โดยไม่ตรวจสอบ

### ขั้นที่ 3: สร้าง Supabase Project

1.  เข้า https://supabase.com/ แล้ว Login
2.  กด **New project**
3.  เลือก Organization
4.  ตั้งชื่อ Project เช่น `lucky-draw-system`
5.  ตั้งรหัสผ่าน Database ที่คาดเดายากและเก็บไว้ในที่ปลอดภัย
6.  เลือก Region ที่เหมาะสม โดยพิจารณาความหน่วงจากประเทศไทยและข้อกำหนดด้านข้อมูล
7.  กด Create new project และรอให้ระบบสร้างเสร็จ

### ขั้นที่ 4: สร้างตารางฐานข้อมูล

1.  เปิด Supabase Project
2.  เข้าเมนู **SQL Editor**
3.  ให้ AI สร้างไฟล์ Migration เช่น
    `supabase/migrations/001_initial_schema.sql`
4.  ตรวจสอบ SQL และกด Run
5.  เปิด **Table Editor** เพื่อตรวจสอบว่าตารางถูกสร้างครบ
6.  ตรวจสอบว่าเปิด RLS และมี Policies ครบทุกตาราง

**อย่านำ SQL ที่ยังไม่ตรวจสอบไปรันบนฐานข้อมูลจริง** ควรทดลองใน Project สำหรับ
Development ก่อนเสมอ

### ขั้นที่ 5: ตั้งค่า Authentication

1.  ใน Supabase ไปที่ **Authentication → Providers**
2.  เปิด Email Provider
3.  ตั้งค่า Site URL และ Redirect URLs ให้ตรงกับ URL ที่ใช้ทดสอบและ Deploy
4.  กำหนดนโยบายรหัสผ่านและการยืนยันอีเมลตามความเหมาะสม
5.  สร้างผู้ใช้ Admin คนแรกผ่าน Supabase Auth
6.  เพิ่มแถวใน `profiles` ให้ `id` ตรงกับ User ID ที่สร้าง และกำหนด
    `role = 'admin'` ผ่าน SQL Editor หรือกระบวนการ Admin ที่ปลอดภัย
7.  ทดสอบ Login และสิทธิ์ของ Admin

อย่าเปิดให้ผู้สมัครทั่วไปกำหนดบทบาทเป็น Admin ได้เอง

### ขั้นที่ 6: เชื่อมต่อ React กับ Supabase

ใน Supabase ไปที่ **Project Settings → API** (ชื่อเมนูอาจเปลี่ยนตามหน้าตาของ
Dashboard) แล้วคัดลอก:

-   Project URL
-   Publishable key หรือ anon key ตามรูปแบบที่ Supabase แสดง

สร้างไฟล์ `.env.local` ที่ Root ของโปรเจกต์:

``` env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

สร้างไฟล์ `.env.example` สำหรับส่งขึ้น GitHub โดยใช้ค่าตัวอย่างเท่านั้น:

``` env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

ตัวอย่างไฟล์เชื่อมต่อ `src/lib/supabase.ts`:

``` ts
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseKey) {
  throw new Error('กรุณากำหนด VITE_SUPABASE_URL และ VITE_SUPABASE_ANON_KEY')
}

export const supabase = createClient(supabaseUrl, supabaseKey)
```

> Publishable/anon key ใช้ใน Front-end ได้เมื่อเปิด RLS และเขียน Policies
> อย่างถูกต้อง ส่วน Secret key และ Service Role Key ห้ามใส่ในตัวแปรที่ขึ้นต้นด้วย
> `VITE_` หรือส่งไป Browser เด็ดขาด

### ขั้นที่ 7: รันระบบในเครื่อง

เปิด Terminal ในโฟลเดอร์โปรเจกต์:

``` bash
npm run dev
```

เปิด URL ที่ Terminal แสดง โดยทั่วไปคือ:

``` text
http://localhost:5173
```

ทดสอบอย่างน้อย:

-   Login / Logout
-   เพิ่ม แก้ไข และลบกิจกรรม
-   เพิ่มรายชื่อผ่าน Form
-   นำเข้า Excel และตรวจสอบ Preview
-   เพิ่ม/แก้ไขข้อมูลผ่านตาราง
-   สร้างประเภทของรางวัล
-   สุ่มรายชื่อและตรวจสอบผลในฐานข้อมูล
-   ตรวจสอบการตัดสิทธิ์ตามกติกา
-   ตรวจสอบประวัติการสุ่ม
-   ทดลอง Login ด้วยบัญชี Viewer และ Staff
-   เปิดสอง Browser เพื่อตรวจสอบ Realtime
-   ทดลองกรณีไม่มีรายชื่อหรือจำนวนผู้มีสิทธิ์ไม่เพียงพอ

### ขั้นที่ 8: ตรวจสอบก่อน Deploy

``` bash
npm run lint
npm run build
```

ถ้ามีคำสั่ง Type Check และ Test ให้รันด้วย เช่น:

``` bash
npx tsc --noEmit
npm run test
```

แก้ไข Error ให้หมดก่อนนำขึ้นใช้งานจริง

### ขั้นที่ 9: นำ Source Code ขึ้น GitHub

สร้าง Repository ใหม่บน GitHub จากนั้นรัน:

``` bash
git init
git add .
git commit -m "Initial lucky draw application"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/lucky-draw-app.git
git push -u origin main
```

ตรวจสอบว่า `.env.local` อยู่ใน `.gitignore` และไม่ถูก Push ขึ้น GitHub

### ขั้นที่ 10: Deploy ด้วย Vercel

1.  เข้า https://vercel.com/
2.  Login ด้วย GitHub
3.  กด **Add New → Project**
4.  เลือก Repository `lucky-draw-app`
5.  Framework Preset เลือก Vite (ระบบมักตรวจจับให้อัตโนมัติ)
6.  Build Command ใช้ `npm run build`
7.  Output Directory ใช้ `dist`
8.  เพิ่ม Environment Variables:
    -   `VITE_SUPABASE_URL`
    -   `VITE_SUPABASE_ANON_KEY`
9.  กด Deploy
10. เมื่อ Deploy สำเร็จ จะได้รับ URL ของเว็บไซต์

### ขั้นที่ 11: ตั้งค่า URL ใน Supabase

กลับไป Supabase:

1.  เข้า Authentication → URL Configuration
2.  ตั้ง Site URL เป็น URL เว็บไซต์จริงจาก Vercel
3.  เพิ่ม Production URL และ URL สำหรับ Preview ที่จำเป็นใน Redirect URLs
4.  บันทึกการตั้งค่า
5.  ทดสอบ Login, Logout และ Reset Password บนเว็บไซต์จริง

หากมี Edge Function ให้ Deploy แยกตามคู่มือ Supabase และตั้ง Secret ผ่าน
Supabase Dashboard หรือ CLI แบบปลอดภัย ห้ามฝัง Secret ใน Front-end

------------------------------------------------------------------------

## 4. โครงสร้าง Folder ที่แนะนำ

``` text
lucky-draw-app/
├── public/
│   ├── logo.svg
│   └── excel-template.xlsx
├── src/
│   ├── components/
│   │   ├── layout/
│   │   ├── ui/
│   │   ├── tables/
│   │   └── feedback/
│   ├── features/
│   │   ├── auth/
│   │   ├── dashboard/
│   │   ├── events/
│   │   ├── participants/
│   │   ├── prizes/
│   │   ├── lucky-draw/
│   │   ├── draw-history/
│   │   ├── reports/
│   │   └── settings/
│   ├── hooks/
│   ├── lib/
│   │   └── supabase.ts
│   ├── pages/
│   ├── types/
│   ├── utils/
│   ├── App.tsx
│   └── main.tsx
├── supabase/
│   ├── migrations/
│   ├── functions/
│   └── seed.sql
├── tests/
├── .env.example
├── .gitignore
├── package.json
├── tailwind.config.*
├── vite.config.ts
└── README.md
```

------------------------------------------------------------------------

## 5. ข้อกำหนดเชิงเทคนิคสำหรับการสุ่มที่เชื่อถือได้

ส่วนนี้สำคัญมาก เพราะผลการสุ่มเป็นข้อมูลที่ต้องตรวจสอบย้อนหลังได้

1.  **สุ่มที่ฝั่ง Server**: Front-end ส่งเพียง `event_id` และ
    `prize_category_id` พร้อมคำขอสุ่ม ไม่ส่งรายชื่อผู้ชนะที่เลือกเอง
2.  **ตรวจสอบสิทธิ์ใหม่**: Server ตรวจสอบผู้ใช้ บทบาท สถานะกิจกรรม กติการางวัล
    และจำนวนผู้มีสิทธิ์จากฐานข้อมูล
3.  **ใช้ Transaction**: การเลือกผู้ชนะ การสร้าง Draw Session การเพิ่ม Draw
    Winners และการตัดสิทธิ์ต้องสำเร็จหรือยกเลิกพร้อมกัน
4.  **ป้องกันการสุ่มพร้อมกัน**: ใช้ Transaction Lock หรือกลไก Serialization
    ที่เหมาะสม เพื่อไม่ให้คำขอสองรายการเลือกผู้มีสิทธิ์ชุดเดียวกันจนเกิดผู้ชนะซ้ำ
5.  **สุ่มด้วยแหล่งสุ่มที่ปลอดภัย**: ใช้ `pgcrypto`/แหล่งสุ่มของ PostgreSQL หรือ
    Cryptographically Secure Random ใน Edge Function และอธิบายวิธีใช้งานจริง
6.  **บันทึกหลักฐาน**: เก็บเวลา ผู้ดำเนินการ จำนวนผู้มีสิทธิ์ กติกาที่ใช้ และผลการสุ่ม
7.  **ยกเลิกผลอย่างตรวจสอบได้**: ไม่ลบประวัติเดิม แต่เปลี่ยนสถานะและบันทึกเหตุผล
8.  **ทดสอบ Edge Cases**: ไม่มีผู้มีสิทธิ์, ผู้มีสิทธิ์น้อยกว่าจำนวนรางวัล, กดสุ่มพร้อมกัน,
    ผู้ใช้ไม่มีสิทธิ์ และ Database Error

หากต้องการความโปร่งใสระดับสูง ให้เพิ่มแนวทางตรวจสอบผล เช่น บันทึก Snapshot
ของรายชื่อผู้มีสิทธิ์และค่า Seed/Commitment ตามแบบที่ออกแบบไว้
โดยต้องระวังข้อมูลส่วนบุคคลและไม่เปิดเผยข้อมูลที่ไม่จำเป็น

------------------------------------------------------------------------

## 6. Checklist ก่อนเปิดใช้งานจริง

-   [ ] Login และการจัดการ Session ทำงานถูกต้อง
-   [ ] สร้าง Admin คนแรกได้อย่างปลอดภัย
-   [ ] RLS เปิดใช้งานครบทุกตาราง
-   [ ] Staff และ Viewer มีสิทธิ์ตามที่กำหนด
-   [ ] นำเข้า Excel ได้ พร้อม Preview และรายงานข้อผิดพลาด
-   [ ] ป้องกันรายชื่อซ้ำในฐานข้อมูล
-   [ ] กติกาการตัดสิทธิ์ทำงานถูกต้อง
-   [ ] การสุ่มทำงานฝั่ง Server/Database
-   [ ] ป้องกันการสุ่มพร้อมกันและการกดซ้ำ
-   [ ] บันทึกประวัติการสุ่มและ Audit Log
-   [ ] Dashboard อัปเดต Realtime
-   [ ] Export รายงานได้
-   [ ] ไม่มี Secret Key ใน GitHub หรือ Browser
-   [ ] ตั้งค่า Production URL และ Redirect URLs แล้ว
-   [ ] ทดสอบบนมือถือและ Desktop
-   [ ] มีแผน Backup และ Restore
-   [ ] ทดสอบกับข้อมูลจำลองก่อนใช้กับกิจกรรมจริง

------------------------------------------------------------------------

## 7. แหล่งเรียนรู้และเอกสารทางการ

-   React: https://react.dev/
-   Vite: https://vite.dev/guide/
-   TypeScript: https://www.typescriptlang.org/docs/
-   Tailwind CSS: https://tailwindcss.com/docs
-   Supabase: https://supabase.com/docs
-   Supabase Auth: https://supabase.com/docs/guides/auth
-   Supabase Database: https://supabase.com/docs/guides/database
-   Supabase Row Level Security:
    https://supabase.com/docs/guides/database/postgres/row-level-security
-   Supabase Realtime: https://supabase.com/docs/guides/realtime
-   Supabase Edge Functions: https://supabase.com/docs/guides/functions
-   Supabase CLI: https://supabase.com/docs/guides/cli
-   Vercel: https://vercel.com/docs
-   SheetJS: https://docs.sheetjs.com/

------------------------------------------------------------------------

## 8. คำสั่งเพิ่มเติมเมื่อ AI สร้างระบบเสร็จ

หลังจากสร้าง Source Code รอบแรกแล้ว ให้ส่งคำสั่งต่อไปนี้ทีละข้อ:

**คำสั่งที่ 1 -- ตรวจสอบความสมบูรณ์**

> ตรวจสอบ Source Code ทั้งโปรเจกต์ว่าแต่ละหน้าเชื่อมต่อ Supabase จริงหรือไม่ มีจุดใดใช้
> Mock Data หรือปุ่มที่ยังไม่ทำงาน ให้แก้ไขให้ครบ พร้อมรัน Lint, Type Check, Tests
> และ Production Build

**คำสั่งที่ 2 -- ตรวจสอบความปลอดภัย**

> ตรวจสอบ RLS Policies, Authentication, Role Permission, Environment
> Variables และการใช้ Service Role Key ทั้งโปรเจกต์ จำลองการเข้าถึงด้วย Admin,
> Staff และ Viewer แล้วรายงานช่องโหว่พร้อมแก้ไข

**คำสั่งที่ 3 -- ตรวจสอบระบบสุ่ม**

> ตรวจสอบกระบวนการสุ่มตั้งแต่ตรวจสอบสิทธิ์จนถึงบันทึกผล ต้องสุ่มที่ฝั่ง Server/Database
> ด้วย Cryptographically Secure Random ใช้ Transaction ป้องกัน Race
> Condition และห้ามตัดสิทธิ์หากการบันทึกไม่สำเร็จ เพิ่ม Tests
> สำหรับการสุ่มพร้อมกันและผู้มีสิทธิ์ไม่เพียงพอ

**คำสั่งที่ 4 -- เตรียม Production**

> เตรียมโปรเจกต์สำหรับ Production ตรวจสอบ Environment Variables, Supabase
> Migration, RLS, Redirect URLs, Build Settings และคู่มือ Deploy ให้ครบ
> ห้ามใส่ Secret ลงใน Source Code หรือ GitHub
> สรุปขั้นตอนที่ผู้ดูแลต้องทำด้วยตนเองก่อนเปิดใช้งาน

------------------------------------------------------------------------

## 9. คำแนะนำสำหรับการใช้งานจริง

-   เริ่มสร้างระบบบน Supabase Development Project ก่อน แล้วค่อยแยก Production
    Project เมื่อทดสอบผ่าน
-   ใช้รายชื่อจำลองในการทดสอบ หลีกเลี่ยงข้อมูลส่วนบุคคลจริงระหว่างพัฒนา
-   กำหนดนโยบายว่าผู้ได้รับรางวัลแล้วจะยังมีสิทธิ์ลุ้นรางวัลประเภทอื่นหรือไม่ก่อนเริ่มกิจกรรม
-   กำหนดผู้มีสิทธิ์กดยืนยันผลและผู้มีสิทธิ์ยกเลิกผลให้ชัดเจน
-   สำรองฐานข้อมูลก่อนกิจกรรมสำคัญ และทดสอบการกู้คืนข้อมูล
-   ตรวจสอบข้อกำหนด PDPA และแจ้งวัตถุประสงค์การใช้ข้อมูลผู้เข้าร่วม
    รวมถึงจำกัดการแสดงอีเมล/เบอร์โทรบนหน้าจอสาธารณะ

**หมายเหตุ:** Prompt นี้เป็นข้อกำหนดสำหรับให้ AI สร้างระบบ ไม่ใช่ Source Code
ที่ติดตั้งแล้วเสร็จในตัว การใช้งานจริงต้องสร้าง Supabase Project ตั้งค่า Environment
Variables ตรวจสอบ SQL/RLS และ Deploy ตามขั้นตอนข้างต้นก่อน
