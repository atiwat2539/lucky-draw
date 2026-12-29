// Supabase Edge Function: admin-create-user
// Allows ONLY verified Admin users to create a new user account directly
// from the Back-Office UI without exposing SUPABASE_SERVICE_ROLE_KEY to the browser.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface CreateUserBody {
  email?: string
  password?: string
  full_name?: string
  role?: 'admin' | 'staff' | 'viewer'
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'UNAUTHORIZED: กรุณาเข้าสู่ระบบก่อนดำเนินการ' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
      return new Response(
        JSON.stringify({ error: 'SERVER_CONFIG_ERROR' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 1. Verify caller identity & Admin role using caller's JWT
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const {
      data: { user: callerUser },
      error: authError,
    } = await callerClient.auth.getUser()

    if (authError || !callerUser) {
      return new Response(
        JSON.stringify({ error: 'UNAUTHORIZED: เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Server-side admin client (SERVICE_ROLE_KEY stays strictly on server)
    const adminClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', callerUser.id)
      .maybeSingle()

    if (!callerProfile || !callerProfile.is_active || callerProfile.role !== 'admin') {
      return new Response(
        JSON.stringify({ error: 'FORBIDDEN: เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่เพิ่มผู้ใช้งานได้' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 2. Validate request body
    const body = (await req.json()) as CreateUserBody
    const email = (body.email ?? '').trim().toLowerCase()
    const password = body.password ?? ''
    const fullName = (body.full_name ?? '').trim()
    const role = body.role ?? 'viewer'

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return new Response(
        JSON.stringify({ error: 'กรุณากรอกอีเมลให้ถูกต้อง' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    if (password.length < 8) {
      return new Response(
        JSON.stringify({ error: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    if (!fullName) {
      return new Response(
        JSON.stringify({ error: 'กรุณากรอกชื่อ-นามสกุลผู้ใช้งาน' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    if (!['admin', 'staff', 'viewer'].includes(role)) {
      return new Response(
        JSON.stringify({ error: 'บทบาทต้องเป็น admin, staff หรือ viewer เท่านั้น' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 3. Create Auth user (auto-confirmed so they can sign in right away)
    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    })

    if (createError || !created.user) {
      const msg = createError?.message?.toLowerCase().includes('already')
        ? 'อีเมลนี้มีอยู่ในระบบแล้ว'
        : createError?.message || 'ไม่สามารถสร้างบัญชีผู้ใช้งานได้'
      return new Response(
        JSON.stringify({ error: msg }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 4. Upsert profile with selected role
    const { error: profileError } = await adminClient.from('profiles').upsert({
      id: created.user.id,
      email,
      full_name: fullName,
      role,
      is_active: true,
    })

    if (profileError) {
      return new Response(
        JSON.stringify({ error: 'สร้างบัญชีแล้ว แต่ไม่สามารถบันทึกข้อมูลสิทธิ์ได้' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 5. Audit log
    await adminClient.from('audit_logs').insert({
      actor_id: callerUser.id,
      action: 'ADMIN_USER_CREATED',
      entity_type: 'profile',
      entity_id: created.user.id,
      details: { email, full_name: fullName, role },
    })

    return new Response(
      JSON.stringify({
        user: {
          id: created.user.id,
          email,
          full_name: fullName,
          role,
        },
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch {
    return new Response(
      JSON.stringify({ error: 'INTERNAL_ERROR: ไม่สามารถสร้างผู้ใช้งานได้ในขณะนี้' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
