# Lucky Draw Management System — ระบบบริหารจัดการและสุ่มรายชื่อผู้โชคดี

Web Application สำหรับบริหารจัดการกิจกรรม รายชื่อผู้เข้าร่วม ประเภทรางวัล และการสุ่มรายชื่อผู้โชคดีแบบโปร่งใส ตรวจสอบย้อนหลังได้ และอัปเดตแบบ Realtime

พัฒนาด้วย **React 19 + TypeScript + Vite + Tailwind CSS v4 + Supabase (PostgreSQL, Auth, RLS, Realtime, RPC, Edge Functions)**

---

## 1. โครงสร้างโปรเจกต์ (Folder Structure)

```text
.
├── public/
│   ├── logo.svg                        # โลโก้ระบบ
│   └── excel-template.xlsx             # ไฟล์ตัวอย่างสำหรับนำเข้ารายชื่อ Excel
├── src/
│   ├── components/
│   │   ├── feedback/                   # ErrorBoundary, LoadingSpinner, EmptyState
│   │   ├── layout/                     # AppLayout (Sidebar + Topbar + Responsive Drawer)
│   │   ├── tables/                     # DataTable (TanStack Table: ค้นหา เรียงลำดับ แบ่งหน้า)
│   │   └── ui/                         # Button, FormControls, Modal, ConfirmDialog, Card, Badge
│   ├── features/
│   │   ├── auth/                       # AuthContext, ProtectedRoute, LoginPage, ResetPasswordPage
│   │   ├── dashboard/                  # DashboardPage (Realtime KPIs & สถิติการสุ่ม)
│   │   ├── events/                     # EventsPage (CRUD กิจกรรม, Archive, มอบหมาย Staff)
│   │   ├── participants/               # ParticipantsPage, ImportExcelModal, EditableTableModal
│   │   ├── prizes/                     # PrizesPage (ประเภทรางวัล, กติกาซ้ำ/ไม่ซ้ำ, เงื่อนไขสิทธิ์)
│   │   ├── lucky-draw/                 # LuckyDrawPage (หน้าจอสุ่มขนาดใหญ่ + โหมดฉายขึ้นจอ)
│   │   ├── draw-history/               # DrawHistoryPage (ประวัติการสุ่ม, ยกเลิกผลพร้อมเหตุผล, Audit Logs)
│   │   ├── reports/                    # ReportsPage (รายงาน 6 ประเภท + Export Excel/CSV + พิมพ์)
│   │   └── settings/                   # SettingsPage (ตั้งค่าระบบ, PDPA, จัดการผู้ใช้/บทบาท)
│   ├── hooks/
│   │   └── useSystemSettings.ts        # โหลดและ Subscribe การตั้งค่าระบบแบบ Realtime
│   ├── lib/
│   │   └── supabase.ts                 # เชื่อมต่อ Supabase Client
│   ├── types/
│   │   └── database.ts                 # TypeScript Interfaces ของตารางและ RPC
│   ├── utils/
│   │   ├── cn.ts                       # Tailwind class helper
│   │   ├── drawRules.ts                # กติกาการคัดกรองสิทธิ์และตรวจสอบความพร้อมก่อนสุ่ม
│   │   ├── excel.ts                    # อ่าน/ตรวจสอบ/จับคู่คอลัมน์/Export Excel & CSV (SheetJS)
│   │   └── format.ts                   # ฟอร์แมตวันที่ Asia/Bangkok, ปิดบังข้อมูล PDPA, แปล Error
│   ├── App.tsx                         # Router หลักของระบบ
│   ├── index.css                       # Tailwind CSS v4 + Animation + Print styles
│   └── main.tsx                        # Entry point
├── supabase/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql      # สร้างตาราง, Constraints, Indexes, Realtime Publication
│   │   └── 002_rls_and_functions.sql   # RLS Policies ทุกตาราง, Auth Trigger, Atomic CSPRNG RPCs
│   ├── functions/
│   │   └── execute-draw/index.ts       # Companion Supabase Edge Function สำหรับเรียกสุ่มฝั่ง Server
│   └── seed.sql                        # ข้อมูลจำลองสำหรับทดสอบ (ไม่ใช่ข้อมูลบุคคลจริง)
├── tests/                              # Unit & Integration Tests (Vitest)
├── .env.example                        # ตัวอย่าง Environment Variables (ไม่มี Secret)
├── vercel.json                         # SPA Rewrite สำหรับ Vercel
└── package.json
```

---

## 2. ขั้นตอนการติดตั้งและรันในเครื่อง (ทีละขั้นตอนสำหรับผู้เริ่มต้น)

### ขั้นที่ 1: ตรวจสอบโปรแกรมพื้นฐาน
เปิด Terminal / PowerShell และตรวจสอบว่าติดตั้ง Node.js LTS (แนะนำ v20+) และ Git แล้ว:
```bash
node -v
npm -v
git --version
```

### ขั้นที่ 2: ติดตั้ง Dependencies
```bash
npm install
```
*(หมายเหตุสำหรับ Windows PowerShell หากติด Execution Policy ให้ใช้ `npm.cmd install`)*

### ขั้นที่ 3: สร้าง Supabase Project และรัน SQL Migrations
1. เข้า [https://supabase.com/](https://supabase.com/) และสร้าง Project ใหม่ (แนะนำสร้าง Development Project ก่อนทดสอบ Production)
2. เลือก Region ที่ใกล้ประเทศไทย (เช่น Singapore)
3. ไปที่เมนู **SQL Editor** แล้วรันไฟล์ตามลำดับ:
   1. คัดลอกเนื้อหาจาก `supabase/migrations/001_initial_schema.sql` → กด **Run**
   2. คัดลอกเนื้อหาจาก `supabase/migrations/002_rls_and_functions.sql` → กด **Run**
   3. *(ทางเลือกสำหรับทดสอบ)* คัดลอกเนื้อหาจาก `supabase/seed.sql` → กด **Run** เพื่อสร้างกิจกรรมและรายชื่อจำลอง 20 รายการ
4. เปิด **Table Editor** เพื่อตรวจสอบว่าตารางทั้ง 9 ตารางถูกสร้างครบและเปิด RLS (สัญลักษณ์แม่กุญแจ) แล้วทุกตาราง

### ขั้นที่ 4: คู่มือสร้างผู้ดูแลระบบ (Admin) คนแรกอย่างปลอดภัย
> **ข้อควรระวัง:** ห้ามฝังรหัสผ่านหรือ `SUPABASE_SERVICE_ROLE_KEY` ไว้ใน Source Code และระบบจะตั้งค่าบทบาทเริ่มต้นของผู้ใช้ใหม่ทุกคนเป็น `viewer` โดยอัตโนมัติ

1. ใน Supabase Dashboard ไปที่ **Authentication → Users → Add user → Create new user**
2. กรอกอีเมลและรหัสผ่านที่คาดเดายากของ Admin คนแรก (ติ๊ก Auto Confirm User)
3. คัดลอก **User UID** ของบัญชีที่เพิ่งสร้าง
4. ไปที่ **SQL Editor** แล้วรันคำสั่งด้านล่างเพื่อเลื่อนสิทธิ์เป็น `admin`:
   ```sql
   UPDATE public.profiles
   SET role = 'admin', full_name = 'ผู้ดูแลระบบหลัก', is_active = true
   WHERE id = 'วาง-USER-UID-ที่นี่';
   ```
5. หลังจากนี้สามารถสร้างผู้ใช้ `staff` หรือ `viewer` ใน Supabase Authentication แล้วกำหนดบทบาทผ่านเมนู **ตั้งค่าระบบ → จัดการผู้ใช้งานและบทบาท** ในหน้าเว็บได้ทันที

### ขั้นที่ 5: ตั้งค่า Environment Variables
คัดลอกไฟล์ `.env.example` เป็น `.env.local` ที่ Root ของโปรเจกต์:
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

#### รายการ Environment Variables และตำแหน่งที่ต้องตั้งค่า

| ตัวแปร | ใช้ที่ไหน | ระดับความลับ | ตำแหน่งที่ตั้งค่า |
| :--- | :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | Front-end (Browser) | Public | `.env.local` (เครื่อง), Vercel Project Settings |
| `VITE_SUPABASE_ANON_KEY` | Front-end (Browser) | Public (ปลอดภัยเมื่อเปิด RLS) | `.env.local` (เครื่อง), Vercel Project Settings |
| `SUPABASE_URL` | Edge Function | Server-only | Supabase Inject ให้อัตโนมัติ |
| `SUPABASE_ANON_KEY` | Edge Function | Server-only | Supabase Inject ให้อัตโนมัติ |
| `SUPABASE_SERVICE_ROLE_KEY` | Server/CLI เท่านั้น | **ความลับสูงสุด (ห้ามใส่ `VITE_`)** | ห้ามใส่ใน Front-end หรือ Git เด็ดขาด |

### ขั้นที่ 6: รันระบบในเครื่อง
```bash
npm run dev
```
เปิดเบราว์เซอร์ไปที่ `http://localhost:5173` และเข้าสู่ระบบด้วยบัญชี Admin ที่สร้างไว้

---

## 3. การตรวจสอบคุณภาพก่อน Deploy

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

---

## 4. ขั้นตอนการ Deploy ขึ้น Vercel

1. Push โค้ดขึ้น GitHub (ตรวจสอบว่า `.env.local` อยู่ใน `.gitignore` และไม่ถูก Commit)
2. เข้า [https://vercel.com/](https://vercel.com/) → **Add New → Project** → เลือก Repository
3. ตรวจสอบค่า Build:
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. เพิ่ม Environment Variables ใน Vercel:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. กด **Deploy**
6. นำ URL เว็บไซต์จริงจาก Vercel กลับไปตั้งค่าใน Supabase:
   - **Authentication → URL Configuration**
   - **Site URL**: `https://your-domain.vercel.app`
   - **Redirect URLs**: เพิ่ม `https://your-domain.vercel.app/**` และ `http://localhost:5173/**` (สำหรับ Dev)
7. *(ทางเลือก)* หากต้องการ Deploy Edge Function:
   ```bash
   supabase functions deploy execute-draw
   ```

---

## 5. กลไกความปลอดภัยและความน่าเชื่อถือของการสุ่ม

- **Server-Side CSPRNG**: ฟังก์ชัน `public.execute_lucky_draw` ใช้ `extensions.gen_random_bytes(16)` จาก `pgcrypto` ของ PostgreSQL ไม่ใช้ `Math.random()` บนเบราว์เซอร์
- **Atomic Transaction & Race-Condition Protection**: ใช้ `pg_advisory_xact_lock` ต่อกิจกรรม เพื่อเรียงคิวคำขอสุ่มที่ส่งเข้ามาพร้อมกัน หากเกิด Error ใด ๆ ระหว่างบันทึก ฐานข้อมูลจะ Rollback ทั้งหมดและไม่ตัดสิทธิ์ผู้เข้าร่วม
- **Commitment Hash & Audit Logs**: สร้าง SHA-256 Commitment Hash และบันทึก `rules_snapshot` พร้อมประวัติใน `audit_logs`
- **Immutable History**: ปิดสิทธิ์ `INSERT`/`UPDATE`/`DELETE` โดยตรงบน `draw_sessions` และ `draw_winners` ผ่าน RLS การยกเลิกผลทำได้เฉพาะ Admin ผ่าน `cancel_draw_session` พร้อมเหตุผลเท่านั้น
- **PDPA Controls**: รองรับการปิดแสดงอีเมล/เบอร์โทรบนหน้าจอสุ่มสาธารณะ และปิดบังข้อมูลบางส่วนเมื่อ Export

---

## 6. คู่มือ Backup และ Restore ฐานข้อมูล Supabase

### วิธี Backup (สำรองข้อมูลก่อนกิจกรรมสำคัญ)
1. **ผ่าน Supabase Dashboard (Pro Plan)**: ไปที่ **Database → Backups** เพื่อดู Daily Backup หรือ Point-in-Time Recovery (PITR)
2. **ผ่าน CLI (`pg_dump` — ใช้ได้ทุก Plan)**:
   ```bash
   pg_dump "postgresql://postgres:[DB_PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres" \
     --schema=public \
     --format=custom \
     --file="backup_lucky_draw_$(date +%Y%m%d_%H%M).dump"
   ```
   *(เก็บไฟล์ Backup ไว้ในพื้นที่เข้ารหัสที่มีการจำกัดสิทธิ์เข้าถึง เนื่องจากมีข้อมูลส่วนบุคคล)*

### วิธี Restore (กู้คืนข้อมูล)
> ทดสอบ Restore บน Development Project ก่อนเสมอ อย่ารันทับ Production โดยไม่สำรองข้อมูลปัจจุบันก่อน

```bash
pg_restore \
  --dbname="postgresql://postgres:[DB_PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres" \
  --clean \
  --if-exists \
  --no-owner \
  backup_lucky_draw_YYYYMMDD_HHMM.dump
```
