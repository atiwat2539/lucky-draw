// Supabase Edge Function: execute-draw
// Optional server-side gateway for invoking the atomic execute_lucky_draw RPC
// with caller JWT validation and structured error responses.
// Deploy via: supabase functions deploy execute-draw

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface DrawRequestBody {
  event_id?: string
  prize_category_id?: string
  draw_count?: number
  note?: string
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
        JSON.stringify({ error: 'UNAUTHORIZED: Missing Authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')

    if (!supabaseUrl || !supabaseAnonKey) {
      return new Response(
        JSON.stringify({ error: 'SERVER_CONFIG_ERROR' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const body = (await req.json()) as DrawRequestBody
    if (!body.event_id || !body.prize_category_id) {
      return new Response(
        JSON.stringify({ error: 'INVALID_INPUT: กรุณาระบุ event_id และ prize_category_id' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Create client bound to caller JWT so RLS and auth.uid() are enforced
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data, error } = await supabase.rpc('execute_lucky_draw', {
      p_event_id: body.event_id,
      p_prize_category_id: body.prize_category_id,
      p_draw_count: body.draw_count ?? null,
      p_note: body.note ?? '',
    })

    if (error) {
      const status = error.message.includes('FORBIDDEN')
        ? 403
        : error.message.includes('UNAUTHORIZED')
          ? 401
          : 400
      return new Response(
        JSON.stringify({ error: error.message }),
        { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch {
    return new Response(
      JSON.stringify({ error: 'INTERNAL_ERROR: ไม่สามารถดำเนินการสุ่มได้ในขณะนี้' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
